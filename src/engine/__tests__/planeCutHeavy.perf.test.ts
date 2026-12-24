/**
 * @file src/engine/__tests__/planeCutHeavy.perf.test.ts
 * @description Comprobación de conectores del corte por plano con modelos reales pesados (busto de 325 mil triángulos, ya
 * reparado, y fénix de 253 mil; están en la carpeta local de evaluación, que no se versiona: si falta uno, se omite). Por
 * los tres ejes, al centro: con y sin los cortes guardados (`CutSections`) da exactamente lo mismo, y con ellos no pasa
 * del umbral. Además, al escribir una medida se puede cortar sin esperar a los máximos. Medido al diseñarlo: busto 5,0 a 6,7 s y fénix 1,3 a 5,3 s. Solo corre con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import type { SceneObject } from '../../types/kura';
import type * as Layout from '../cutConnectorLayout';
import { checkCutConnectors, type KnownLimits } from '../cutConnectorSuggest';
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

/** Tubo cuya sección horizontal tiene dos contornos de `segments` puntos. */
function detailedTube(segments: number): SceneObject {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [radius, y] of [[30, 0], [30, 40], [12, 40], [12, 0]]) {
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      positions.push(radius * Math.cos(a), y, radius * Math.sin(a));
    }
  }
  for (let ring = 0; ring < 4; ring++) {
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const [a, b, c, d] = [ring * segments + i, ring * segments + next, ((ring + 1) % 4) * segments + next, ((ring + 1) % 4) * segments + i];
      indices.push(a, c, b, a, d, c);
    }
  }
  return makeObject('tubo', { positions: new Float32Array(positions), indices: new Uint32Array(indices) });
}

describe('escribir una medida del corte: la respuesta para cortar no espera a los máximos', () => {
  const pieces: Array<{ name: string; axis: 'x' | 'y'; answerMs: number; totalMs: number; make: () => SceneObject; skip?: boolean }> = [
    { name: 'tubo de 1024 puntos', axis: 'y', answerMs: 1_500, totalMs: 8_000, make: () => detailedTube(1024) },
    { name: 'busto', axis: 'y', answerMs: 2_500, totalMs: 8_000, make: () => load('busto_anubis_gotico.stl', true), skip: !fs.existsSync(FOLDER + 'busto_anubis_gotico.stl') },
  ];
  for (const { name, axis, answerMs, totalMs, make, skip } of pieces) {
    it.skipIf(skip)(name, async () => {
      await initManifoldEngine();
      const piece = make();
      const base = { size: 4, depth: 6, tolerance: 0.25, count: 2 };
      let known: KnownLimits | undefined;
      for (const [label, patch] of [['llegar', {}], ['tamaño', { size: 5 }], ['profundidad', { size: 5, depth: 8 }], ['cantidad', { size: 5, depth: 8, count: 3 }]] as const) {
        const params = { ...base, ...patch };
        const start = performance.now();
        let answered = Infinity;
        const { value, ms } = await timed(() => checkCutConnectors({ piece, axis, offset: 0, type: 'dowel', params, suggest: false, known }, () => (answered = performance.now() - start)));
        console.info(`${name}, ${label}: se puede cortar a los ${answered.toFixed(0)} ms, máximos a los ${ms.toFixed(0)} ms, ${JSON.stringify(value?.limits)}`);
        expect(answered).toBeLessThan(answerMs);
        expect(ms).toBeLessThan(totalMs);
        known = { values: params, limits: value!.limits! };
      }
    }, 120_000);
  }
});
