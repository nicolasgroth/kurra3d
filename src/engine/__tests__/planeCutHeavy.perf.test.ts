/**
 * @file src/engine/__tests__/planeCutHeavy.perf.test.ts
 * @description Comprobación de conectores del corte por plano con modelos reales pesados (busto de 325 mil triángulos, ya
 * reparado, y fénix de 253 mil; están en la carpeta local de evaluación, que no se versiona: si falta uno, se omite). Por
 * los tres ejes, al centro: con y sin los cortes guardados (`CutSections`) da exactamente lo mismo, y con ellos no pasa
 * del umbral. Medido al diseñarlo: busto 5,0 a 6,7 s y fénix 1,3 a 5,3 s. Solo corre con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import type { SceneObject } from '../../types/kura';
import type * as Layout from '../cutConnectorLayout';
import { checkCutConnectors } from '../cutConnectorSuggest';
import { readSTL } from '../io/stl';
import { initManifoldEngine } from '../manifoldKernel';
import { repairMeshData } from '../repair';
import { makeObject } from './geometryTestUtils';

/** Con `plain`, `layoutForCut` recalcula todo en cada llamada: es la referencia. */
const mode = vi.hoisted(() => ({ plain: false }));
vi.mock('../cutConnectorLayout', async (original) => {
  const real = await original<typeof Layout>();
  return {
    ...real,
    layoutForCut: (...args: Parameters<typeof real.layoutForCut>) =>
      mode.plain ? real.layoutForCut(args[0], args[1], args[2], args[3], args[4]) : real.layoutForCut(...args),
  };
});

interface NodeFs {
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
}
const fs = (globalThis as unknown as { process: { getBuiltinModule: (id: string) => NodeFs } }).process.getBuiltinModule('node:fs');
const FOLDER = 'G:/proyectos/kura3d/.eval-tmp/modelos/';
const MODELS = [
  // El busto viene con la malla abierta: sin reparar, Manifold la rechaza. Tras reparar, el corte se habilita en 10 s o menos.
  { name: 'busto', file: 'busto_anubis_gotico.stl', repair: true, limitMs: 10_000 },
  { name: 'fénix', file: 'Spiral+Phoenix+12cm+STL.stl', repair: false, limitMs: 8_000 },
];

function load(file: string, repair: boolean): SceneObject {
  const bytes = fs.readFileSync(FOLDER + file);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const { mesh } = readSTL(buffer, file).parts[0];
  return makeObject(file, repair ? repairMeshData(mesh).mesh : mesh);
}

async function timed<T>(run: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = performance.now();
  const value = await run();
  return { value, ms: performance.now() - start };
}

describe('comprobación de conectores del corte con modelos pesados', () => {
  for (const { name, file, repair, limitMs } of MODELS) {
    it.skipIf(!fs.existsSync(FOLDER + file))(`${name}: mismo resultado que sin caché y bajo ${limitMs / 1000} s por eje`, async () => {
      await initManifoldEngine();
      const piece = load(file, repair);
      for (const axis of ['y', 'x', 'z'] as const) {
        const check = () => checkCutConnectors({ piece, axis, offset: 0, type: 'dowel', params: { size: 4, depth: 6, tolerance: 0.25, count: 2 }, suggest: true });
        mode.plain = true;
        const reference = await timed(check).finally(() => (mode.plain = false));
        const cached = await timed(check);
        console.info(`${name} ${axis}: ${reference.ms.toFixed(0)} → ${cached.ms.toFixed(0)} ms, ${JSON.stringify(cached.value?.suggestion)}`);
        expect(cached.value).toEqual(reference.value);
        expect(cached.value?.fits).toBe(true);
        expect(cached.ms).toBeLessThan(limitMs);
      }
    }, 300_000);
  }
});
