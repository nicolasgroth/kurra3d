/**
 * @file src/engine/__tests__/simplifyMeshopt.perf.test.ts
 * @description Medición del motor de Simplificar (meshoptimizer + limpieza y verificación de Manifold) sobre piezas de
 * la app y modelos reales de `.eval-tmp/modelos/` (solo lectura; los que faltan se omiten), incluido uno con dos
 * colores por cara. Por cantidad (50/20/5 %) y por tolerancia (0,05/0,2/1 mm), con lo pedido aplicado (`force`):
 * exige salida cerrada y aceptada por Manifold, «alcanzada» honesto, desviación medida ≤ tolerancia, monotonía y
 * colores conservados; imprime triángulos, desviación, cuerpos y tiempo y escribe
 * `.eval-tmp/medicion-simplificar/motor-<modelo>.json`. Solo corre con `npm run test:perf` (`KURA_MODELS=a,b`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { ManifoldToplevel } from 'manifold-3d';
import { primitiveMesh } from '../../core/operations/creationOperations';
import type { MeshData } from '../../types/kura';
import { readSTL } from '../io/stl';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { repairMeshData } from '../repair';
import { isMeshClosed } from '../repair/meshTopology';
import { destructiveReasons, sampledDeviation, simplifyMeshDetailed, SIMPLIFY_WARN_LIMITS, type SimplifyRequest } from '../simplify';
import { makeObject } from './geometryTestUtils';

interface NodeFs {
  existsSync(path: string): boolean;
  mkdirSync(path: string, options: { recursive: boolean }): void;
  readFileSync(path: string): Uint8Array;
  writeFileSync(path: string, data: string): void;
}
interface NodeProcess { env: Record<string, string | undefined>; getBuiltinModule(id: string): NodeFs }
const proc = (globalThis as unknown as { process: NodeProcess }).process;
const fs = proc.getBuiltinModule('node:fs');
const DIR = 'G:/proyectos/kura3d/.eval-tmp/modelos/';
const OUT = 'G:/proyectos/kura3d/.eval-tmp/medicion-simplificar';

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await initManifoldEngine();
  fs.mkdirSync(OUT, { recursive: true });
});

const bufferOf = (file: string): ArrayBuffer => {
  const bytes = fs.readFileSync(DIR + file);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};

function loadStl(file: string, repair: boolean): MeshData {
  const mesh = readSTL(bufferOf(file), file).parts[0].mesh;
  if (!repair && isMeshClosed(mesh.positions, mesh.indices)) return mesh;
  return repairMeshData(mesh).mesh;
}

/** Modelo real con dos colores por cara (mitades según el centro de la caja en X): prueba las costuras de color. */
function withHalfColors(mesh: MeshData): MeshData {
  const P = mesh.positions, I = mesh.indices;
  let lo = Infinity, hi = -Infinity;
  for (let v = 0; v < P.length; v += 3) { lo = Math.min(lo, P[v]); hi = Math.max(hi, P[v]); }
  const mid = (lo + hi) / 2;
  const faceColors = Array.from({ length: I.length / 3 }, (_, t) =>
    (P[I[t * 3] * 3] + P[I[t * 3 + 1] * 3] + P[I[t * 3 + 2] * 3]) / 3 > mid ? '#ff0000' : '#0000ff');
  return { ...mesh, faceColors };
}

async function plateWithHoles(): Promise<MeshData> {
  const { Manifold } = wasm;
  let plate = Manifold.cube([60, 40, 4]);
  for (const [x, y] of [[12, 10], [48, 10], [12, 30], [48, 30], [30, 20]]) {
    const c = Manifold.cylinder(10, 3, 3, 48).translate([x, y, -3]);
    const next = plate.subtract(c);
    plate.delete(); c.delete(); plate = next;
  }
  const fine = plate.refine(6);
  plate.delete();
  try {
    const m = fine.getMesh();
    return { positions: new Float32Array(m.vertProperties), indices: new Uint32Array(m.triVerts) };
  } finally {
    fine.delete();
  }
}

const MODELS: Array<{ name: string; make: () => Promise<MeshData> | MeshData; file?: string }> = [
  { name: 'app-esfera', make: () => primitiveMesh('sphere', {}) },
  { name: 'app-cubo', make: () => primitiveMesh('box', {}) },
  { name: 'placa-5-agujeros', make: plateWithHoles },
  { name: 'ocarina-color', file: 'obj_1_OcarinaDeluxe.stl', make: () => withHalfColors(loadStl('obj_1_OcarinaDeluxe.stl', false)) },
  { name: 'ocarina', file: 'obj_1_OcarinaDeluxe.stl', make: () => loadStl('obj_1_OcarinaDeluxe.stl', false) },
  { name: 'tinker', file: 'obj_1_tinker.obj.stl', make: () => loadStl('obj_1_tinker.obj.stl', true) },
  // Sin reparar (como lo abre la app): meshoptimizer deja bordes abiertos que la limpieza tiene que coser (QA 28-nov).
  { name: 'tinker-crudo', file: 'obj_1_tinker.obj.stl', make: () => readSTL(bufferOf('obj_1_tinker.obj.stl'), 'tinker.stl').parts[0].mesh },
  { name: 'anubis', file: 'busto_anubis_gotico.stl', make: () => loadStl('busto_anubis_gotico.stl', false) },
  // anubis crudo no es un sólido cerrado: la app lo repara al importar; aquí va reparado (`loadStl`).
  { name: 'fenix', file: 'Spiral+Phoenix+12cm+STL.stl', make: () => loadStl('Spiral+Phoenix+12cm+STL.stl', false) },
  { name: 'frieren', file: 'frierenmw.stl', make: () => loadStl('frierenmw.stl', false) },
];
/** Holgura de la monotonía por tolerancia: con la búsqueda cortada por tiempo, el resultado varía menos de 1 %. */
const MONOTONE_SLACK = 1.01;
const pick = proc.env.KURA_MODELS?.split(',');

interface Row {
  ask: string; applied: boolean; tris: number; reached?: boolean; devMm: number; volPct: number;
  genus: string; bodies: string; colors: number; ms: number; warnings: string;
}

/** Salida cerrada y aceptada por Manifold (estado NoError). */
function expectValid(mesh: MeshData): void {
  expect(isMeshClosed(mesh.positions, mesh.indices)).toBe(true);
  const m = meshDataToManifold(wasm, mesh);
  try {
    expect(m.status()).toBe('NoError');
    expect(m.volume()).toBeGreaterThan(0);
    // Sin cuerpos fantasma (láminas de volumen ~0).
    const parts = m.decompose();
    for (const part of parts) { expect(part.volume()).toBeGreaterThan(1e-6 * m.volume()); part.delete(); }
  } finally {
    m.delete();
  }
}

describe('Simplificar (meshoptimizer + Manifold) en modelos', () => {
  for (const model of MODELS) {
    const present = !model.file || fs.existsSync(DIR + model.file);
    const chosen = !pick || pick.includes(model.name);
    it.skipIf(!present || !chosen)(model.name, async () => {
      const mesh = await model.make();
      const obj = makeObject(model.name, mesh);
      const colorsBefore = new Set(mesh.faceColors ?? []).size;
      const rows: Row[] = [];
      const indeps: string[] = [];
      const run = async (ask: string, request: SimplifyRequest) => {
        const t0 = performance.now();
        const { mesh: out, report: r } = await simplifyMeshDetailed(obj, request);
        const ms = performance.now() - t0;
        // Ningún caso pasa de ~2 min: la búsqueda tiene un presupuesto de 80 s (más la medición densa del elegido).
        expect(ms).toBeLessThan(120_000);
        if (out) {
          expectValid(out);
          // Desviación independiente a 200 mil vértices y centroides por sentido: no pasa de la informada en más de 10 %.
          const indep = sampledDeviation(mesh, out, 200_000).maxMm;
          if (r.mode === 'tolerance') expect(indep).toBeLessThanOrEqual((request as { toleranceMm: number }).toleranceMm + 1e-6);
          expect(r.maxDeviationMm).toBeGreaterThanOrEqual(indep * 0.9);
          indeps.push(`${ask}: informado ${r.maxDeviationMm.toFixed(3)} / 200k ${indep.toFixed(3)}`);
          if (colorsBefore > 1) expect(new Set(out.faceColors ?? []).size).toBe(colorsBefore);
        }
        // Lo aplicado como versión segura nunca es destructivo con los mismos números que se informan (densos).
        if (r.appliedVariant === 'safe') {
          expect(destructiveReasons({
            genusBefore: r.genusBefore, genusAfter: r.genusAfter, volumeChangePct: r.volumeChangePct,
            maxDeviationMm: r.maxDeviationMm, triangles: r.trianglesAfter,
          }, { diagMm: 0, minSideMm: r.limits!.minSideMm })).toEqual([]);
        }
        rows.push({
          ask, applied: r.applied, tris: r.trianglesAfter, reached: r.target?.reached, devMm: r.maxDeviationMm, volPct: r.volumeChangePct,
          genus: `${r.genusBefore}→${r.genusAfter}`, bodies: `${r.bodiesBefore}→${r.bodiesAfter}`,
          colors: new Set(out?.faceColors ?? []).size, ms, warnings: r.warnings.join(','),
        });
        return r;
      };
      // Con la política por defecto (versión segura), como en la app.
      await run('0,3 mm (segura)', { mode: 'tolerance', toleranceMm: 0.3 });
      await run('50 % (segura)', { mode: 'target', targetPercent: 50 });
      await run('10 % (segura)', { mode: 'target', targetPercent: 10 });
      await run('5 % (segura)', { mode: 'target', targetPercent: 5 });
      const t01 = await run('0,1 mm (segura)', { mode: 'tolerance', toleranceMm: 0.1 });
      const t05 = await run('0,5 mm (segura)', { mode: 'tolerance', toleranceMm: 0.5 });
      // Monotonía también en lo aplicado por defecto: 0,5 mm no deja más triángulos que 0,1 mm. Holgura de 1 %:
      // cuando la búsqueda se corta por presupuesto, lo entregado depende de qué niveles alcanzó a medir.
      const applied = (r: typeof t01) => (r.applied ? r.trianglesAfter : r.trianglesBefore);
      expect(applied(t05)).toBeLessThanOrEqual(applied(t01) * MONOTONE_SLACK);
      let prev = Infinity;
      for (const p of [50, 20, 5]) {
        const r = await run(`${p} %`, { mode: 'target', targetPercent: p, onDestructive: 'force' });
        const wanted = r.target!.triangles;
        if (r.target!.reached) {
          expect(r.trianglesAfter).toBeLessThanOrEqual(wanted);
          expect(r.trianglesAfter).toBeGreaterThanOrEqual(Math.floor(wanted * (1 - SIMPLIFY_WARN_LIMITS.targetSlackRel)));
        } else expect(r.warnings).toContain('target_not_reached');
        if (r.applied) { expect(r.trianglesAfter).toBeLessThanOrEqual(prev); prev = r.trianglesAfter; }
      }
      prev = Infinity;
      for (const e of [0.05, 0.2, 0.3, 1]) {
        const r = await run(`${e} mm`, { mode: 'tolerance', toleranceMm: e, onDestructive: 'force' });
        expect(r.maxDeviationMm).toBeLessThanOrEqual(e);
        const after = r.applied ? r.trianglesAfter : r.trianglesBefore;
        expect(after).toBeLessThanOrEqual(prev * MONOTONE_SLACK);
        prev = after;
      }
      const tris = mesh.indices.length / 3;
      fs.writeFileSync(`${OUT}/motor-${model.name}.json`, JSON.stringify({ name: model.name, tris, colorsBefore, rows }, null, 1));
      console.info([
        `## ${model.name}: ${tris} tri, ${colorsBefore} colores`,
        '| pedido | aplicado | tri | alcanzada | desv mm | vol % | género | cuerpos | colores | ms | avisos |',
        `desviación: ${indeps.join(' · ')}`,
        ...rows.map((r) => `| ${r.ask} | ${r.applied ? 'sí' : 'no'} | ${r.tris} | ${r.reached ?? '—'} | ${r.devMm.toFixed(3)} | ` +
          `${r.volPct.toFixed(2)} | ${r.genus} | ${r.bodies} | ${r.colors} | ${r.ms.toFixed(0)} | ${r.warnings} |`),
      ].join('\n'));
    }, 1_800_000);
  }
});
