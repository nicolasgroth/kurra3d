/**
 * @file src/engine/zones/__tests__/zonesCut.perf.test.ts
 * @description Criterios 11 y 12 de «Dividir por zonas» (lote 2) con modelos reales (solo lectura en
 * `.eval-tmp/modelos/`; si falta un modelo, su prueba se omite). Criterio 12: el corte por zonas sin conectores tarda
 * menos de 90 s en `obj_1_Saitama_75mm_base.stl` (1,2 millones de triángulos) y menos de 180 s en
 * `busto_pablo_victor.stl` (2,4 millones), y ninguna pieza trae cuerpos de volumen cero. Criterio 11: registra cuántas
 * fronteras quedan con corte limpio simulado (pureza ≥ 90 % y completitud ≥ 85 %) con el plano afinado, frente a la
 * tabla de la sección 2 del diseño, en los modelos cerrados. Imprime tiempos y conteos. Solo corre con
 * `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { read3MF } from '../../io/threeMfImport';
import { readSTL } from '../../io/stl';
import { initManifoldEngine, meshDataToManifold } from '../../manifoldKernel';
import { resolveZonesForMesh, resolveZonesInWorld } from '../resolveZones';
import { createZonesBaseCache } from '../zoneBaseCache';
import { splitObjectByZones } from '../zoneSplit';
import { BRANCHES } from './zoneCutTestUtils';

interface NodeFs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL): Uint8Array;
}
interface NodeProcess { getBuiltinModule(id: string): NodeFs; stdout: { write(s: string): void } }
const proc = (globalThis as unknown as { process: NodeProcess }).process;
const fs = proc.getBuiltinModule('node:fs');
/** Modelos de prueba (solo lectura), en `.eval-tmp/modelos/` de la raíz del repositorio. */
const DIR = new URL('../../../../.eval-tmp/modelos/', import.meta.url);

/** Malla del modelo (todas sus piezas juntas), o `null` si el archivo no está. */
function load(file: string): MeshData | null {
  const path = new URL(file, DIR);
  if (!fs.existsSync(path)) return null;
  const bytes = fs.readFileSync(path);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const parts = (file.endsWith('.3mf') ? read3MF(buffer, file) : readSTL(buffer, file)).parts;
  if (parts.length === 1) return parts[0].mesh;
  // Varias piezas: una sola malla con todas (como el prototipo de la sección 2).
  let vertices = 0;
  let indices = 0;
  for (const p of parts) {
    vertices += p.mesh.positions.length;
    indices += p.mesh.indices.length;
  }
  const positions = new Float32Array(vertices);
  const out = new Uint32Array(indices);
  let pv = 0;
  let pi = 0;
  for (const p of parts) {
    positions.set(p.mesh.positions, pv);
    for (let i = 0; i < p.mesh.indices.length; i++) out[pi + i] = p.mesh.indices[i] + pv / 3;
    pv += p.mesh.positions.length;
    pi += p.mesh.indices.length;
  }
  return { positions, indices: out };
}

describe.each([
  // 90 s y no 60: es una guarda de regresión con margen, porque `npm run test:perf` corre los archivos en paralelo y
  // Saitama, que solo tarda unos 50 s, pasaba de 60 con la máquina cargada (decisión del autor, 3-dic-2026).
  { file: 'obj_1_Saitama_75mm_base.stl', budgetMs: 90_000 },
  { file: 'busto_pablo_victor.stl', budgetMs: 180_000 },
])('corte por zonas de $file (criterio 12)', ({ file, budgetMs }) => {
  const mesh = load(file);
  it.skipIf(!mesh)(`sin conectores en menos de ${budgetMs} ms y sin cuerpos de volumen cero`, async () => {
    const wasm = await initManifoldEngine();
    const obj = makeObject('modelo', mesh!);
    const t0 = performance.now();
    // Un ciclo no se corta (ZONES_CYCLE): como haría el usuario, se unen las dos zonas del ciclo y se corta el resto.
    // La detección base queda en caché (como en el Worker o el servidor MCP): la receta con la unión no vuelve a detectar.
    const cache = createZonesBaseCache();
    const { result: detected } = await resolveZonesInWorld(obj, BRANCHES, { cache });
    const cycles = detected.boundaries.filter((b) => b.status === 'cycle').map((b) => ({ type: 'merge' as const, zones: [...b.zones] }));
    const recipe = { ...BRANCHES, edits: cycles };
    const planMs = performance.now() - t0;
    const { plan, split } = await splitObjectByZones(obj, recipe, { resolve: { cache }, execute: { connector: null } });
    const ms = performance.now() - t0;
    const volumes: number[] = [];
    for (const part of split.parts) {
      const m = meshDataToManifold(wasm, part.mesh);
      const bodies = m.decompose();
      for (const b of bodies) {
        volumes.push(b.volume());
        b.delete();
      }
      m.delete();
    }
    proc.stdout.write(
      `[zonas-corte] ${file}: ${mesh!.indices.length / 3} triángulos, ${Math.round(ms)} ms, ${plan.zones.length} zonas, ` +
        `${split.parts.length} piezas, ${split.joints.length} uniones, cuerpos ${volumes.length} (menor ${Math.min(...volumes).toFixed(3)} mm³), ` +
        `detección ${Math.round(planMs)} ms, ciclos unidos ${cycles.length}, división ${Math.round(split.elapsedMs)} ms ${JSON.stringify(split.stageMs)}, ` +
        `avisos ${split.warnings.map((w) => w.code).join(' ') || '—'}\n`,
    );
    expect(split.parts.length).toBe(plan.zones.length - split.warnings.filter((w) => w.code === 'ZONES_PIECE_MERGED').length);
    for (const v of volumes) expect(v).toBeGreaterThan(0);
    expect(ms).toBeLessThan(budgetMs);
  }, budgetMs * 2);
});

/** Cortes limpios de la tabla de la sección 2 del diseño (prototipo de ramas, plano de PCA), en los modelos cerrados. */
const TABLE = [
  { file: 'frierenmw.stl', clean: 3, of: 4 },
  { file: 'obj_1_Saitama_75mm_base.stl', clean: 2, of: 3 },
  { file: 'obj_1_tinker.obj.stl', clean: 1, of: 4 },
  { file: 'Sagradocorazon.3mf', clean: 2, of: 3 },
];

describe('fronteras con corte limpio con el plano afinado (criterio 11)', () => {
  const models = TABLE.map((t) => ({ ...t, mesh: load(t.file) })).filter((t) => t.mesh);
  it.skipIf(models.length === 0)('suben respecto de la tabla del diseño en los modelos cerrados', async () => {
    let table = 0;
    let now = 0;
    for (const t of models) {
      const plan = await resolveZonesForMesh(t.mesh!, BRANCHES);
      const clean = plan.boundaries.filter((b) => b.purity >= 0.9 && b.completeness >= 0.85).length;
      const refined = plan.boundaries.filter((b) => b.planeSource === 'refined').length;
      proc.stdout.write(
        `[zonas-limpios] ${t.file}: ${clean} de ${plan.boundaries.length} (tabla ${t.clean} de ${t.of}); ${refined} planos afinados; ` +
          plan.boundaries.map((b) => `${b.zones.join('-')} ${b.planeSource} p${b.purity.toFixed(2)} c${b.completeness.toFixed(2)}`).join(', ') + '\n',
      );
      table += t.clean;
      now += clean;
    }
    proc.stdout.write(`[zonas-limpios] total: ${now} (tabla ${table})\n`);
    expect(now).toBeGreaterThan(table);
  }, 300_000);
});
