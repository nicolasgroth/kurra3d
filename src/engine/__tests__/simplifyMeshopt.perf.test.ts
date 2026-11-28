/**
 * @file src/engine/__tests__/simplifyMeshopt.perf.test.ts
 * @description Banco de la exploración `spike/simplificar-meshoptimizer`: compara meshoptimizer
 * (`MeshoptSimplifier.simplify`, con `ErrorAbsolute` y variantes `LockBorder` / `Prune`, más `simplifySloppy`) con el
 * Simplificar actual (`simplifyMeshDetailed` con `onDestructive: 'force'`, o sea lo pedido sin versión segura) en
 * piezas de la app (esfera, cubo, placa con agujeros pasantes) y modelos reales de `.eval-tmp/modelos/` (solo lectura;
 * los que faltan se omiten). Por meta de cantidad (50/20/5 %) y de error (0,05/0,2/1 mm) mide triángulos, cierre,
 * estado de Manifold, volumen, género, cuerpos, desviación y tiempo; además la monotonía de meshoptimizer. Escribe
 * `.eval-tmp/medicion-simplificar/meshopt-<modelo>.json`. Solo corre con `npm run test:perf` (`KURA_MODELS=a,b`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { MeshoptSimplifier } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { primitiveMesh } from '../../core/operations/creationOperations';
import type { MeshData } from '../../types/kura';
import { readSTL } from '../io/stl';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { repairMeshData } from '../repair';
import { isMeshClosed } from '../repair/meshTopology';
import { bvhOf, manifoldMesh, simplifyMeshDetailed, type SimplifyRequest } from '../simplify';
import { makeObject } from './geometryTestUtils';
import { edgeCheck, measure, nonIncreasing, reference, runMeshopt, runSloppy, type Measured, type Reference } from './simplifyMeshoptSupport';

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

const PERCENTS = [50, 20, 5];
const ERRORS_MM = [0.05, 0.2, 1];
const MONO_ERRORS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5];
const MONO_PERCENTS = [90, 70, 50, 30, 20, 10, 5, 2, 1];

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await initManifoldEngine();
  await MeshoptSimplifier.ready;
  fs.mkdirSync(OUT, { recursive: true });
});

/** Malla canónica: la que devuelve Manifold del sólido (soldada, la misma entrada para los dos motores). */
function canonical(mesh: MeshData): MeshData {
  const m = meshDataToManifold(wasm, mesh);
  try { return manifoldMesh(m); } finally { m.delete(); }
}

function loadStl(file: string, repair: boolean): MeshData {
  const bytes = fs.readFileSync(DIR + file);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const mesh = readSTL(buffer, file).parts[0].mesh;
  if (!repair && isMeshClosed(mesh.positions, mesh.indices)) return mesh;
  return repairMeshData(mesh).mesh;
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
  try { return manifoldMesh(fine); } finally { fine.delete(); }
}

const MODELS: Array<{ name: string; make: () => Promise<MeshData> | MeshData; file?: string }> = [
  { name: 'app-esfera', make: () => primitiveMesh('sphere', {}) },
  { name: 'app-cubo', make: () => primitiveMesh('box', {}) },
  { name: 'placa-5-agujeros', make: plateWithHoles },
  { name: 'ocarina', file: 'obj_1_OcarinaDeluxe.stl', make: () => loadStl('obj_1_OcarinaDeluxe.stl', false) },
  { name: 'tinker', file: 'obj_1_tinker.obj.stl', make: () => loadStl('obj_1_tinker.obj.stl', true) },
  { name: 'anubis', file: 'busto_anubis_gotico.stl', make: () => loadStl('busto_anubis_gotico.stl', false) },
  { name: 'fenix', file: 'Spiral+Phoenix+12cm+STL.stl', make: () => loadStl('Spiral+Phoenix+12cm+STL.stl', false) },
  { name: 'frieren', file: 'frierenmw.stl', make: () => loadStl('frierenmw.stl', false) },
];
const pick = proc.env.KURA_MODELS?.split(',');

interface Row extends Measured { engine: string; ask: string; asked: number; ms: number; reported?: number; note?: string }

const fmt = (r: Row) =>
  `| ${r.ask} | ${r.engine} | ${r.tris} | ${r.twoManifold && r.status === 'NoError' ? 'sí' : `NO(${r.twoManifold ? '' : 'aristas '}${r.status})`} | ` +
  `${Number.isFinite(r.volPct) ? r.volPct.toFixed(2) : '—'} | ${r.devMm.toFixed(3)} | ${r.reported?.toFixed(3) ?? '—'} | ` +
  `${r.genus}/${r.bodies} | ${r.ms.toFixed(0)} |${r.note ? ` ${r.note}` : ''}`;

async function current(ref: Reference, name: string, request: SimplifyRequest, ask: string, asked: number): Promise<Row> {
  const t0 = performance.now();
  const { mesh, report } = await simplifyMeshDetailed(makeObject(name, ref.mesh), request);
  const ms = performance.now() - t0;
  const note = `${report.applied ? 'aplicado' : 'bloqueado'}${report.target ? ` meta ${JSON.stringify(report.target).slice(0, 80)}` : ''}`;
  if (!mesh) return { engine: 'manifold', ask, asked, ms, tris: report.trianglesAfter, twoManifold: false, closed: false, status: 'sin malla', volPct: report.volumeChangePct, genus: report.genusAfter, bodies: 0, devMm: report.maxDeviationMm, note };
  return { engine: 'manifold', ask, asked, ms, reported: report.maxDeviationMm, note, ...measure(wasm, ref, mesh) };
}

describe('meshoptimizer vs Manifold.simplify', () => {
  for (const model of MODELS) {
    const present = !model.file || fs.existsSync(DIR + model.file);
    const chosen = !pick || pick.includes(model.name);
    it.skipIf(!present || !chosen)(model.name, async () => {
      const step = (s: string) => (fs.writeFileSync as (p: string, d: string, o: object) => void)(
        `${OUT}/progreso.txt`, `${new Date().toISOString().slice(11, 19)} ${model.name} ${s}\n`, { flag: 'a' });
      step('make');
      const mesh = canonical(await model.make());
      step('ref');
      const ref = reference(wasm, mesh, bvhOf(mesh));
      const rows: Row[] = [];
      for (const p of PERCENTS) {
        const target = Math.max(4, Math.round((ref.tris * p) / 100));
        const ask = `${p} % (${target})`;
        step(ask);
        step('manifold');
        rows.push(await current(ref, model.name, { mode: 'target', targetPercent: p, onDestructive: 'force' }, ask, target));
        step('meshopt');
        for (const [engine, extra] of [['meshopt', []], ['meshopt+Prune', ['Prune']]] as const) {
          const run = runMeshopt(mesh, target, Infinity, [...extra]);
          rows.push({ engine, ask, asked: target, ms: run.ms, reported: run.resultError, ...measure(wasm, ref, run.mesh) });
        }
        if (p === 20) {
          const lock = runMeshopt(mesh, target, Infinity, ['LockBorder']);
          rows.push({ engine: 'meshopt+LockBorder', ask, asked: target, ms: lock.ms, reported: lock.resultError, ...measure(wasm, ref, lock.mesh) });
        }
        if (p === 5) {
          const s = runSloppy(mesh, target);
          rows.push({ engine: 'sloppy', ask, asked: target, ms: s.ms, reported: s.resultError, ...measure(wasm, ref, s.mesh) });
        }
      }
      for (const e of ERRORS_MM) {
        const ask = `${e} mm`;
        rows.push(await current(ref, model.name, { mode: 'tolerance', toleranceMm: e, onDestructive: 'force' }, ask, e));
        const run = runMeshopt(mesh, 0, e);
        rows.push({ engine: 'meshopt', ask, asked: e, ms: run.ms, reported: run.resultError, ...measure(wasm, ref, run.mesh) });
      }
      const monoErr = MONO_ERRORS.map((e) => runMeshopt(mesh, 0, e).mesh.indices.length / 3);
      const monoPct = MONO_PERCENTS.map((p) => runMeshopt(mesh, Math.max(4, Math.round((ref.tris * p) / 100)), Infinity).mesh.indices.length / 3);
      const summary = {
        name: model.name, tris: ref.tris, genus: ref.genus, bodies: ref.bodies, volume: ref.volume,
        inputTwoManifold: edgeCheck(mesh), inputClosed: isMeshClosed(mesh.positions, mesh.indices),
        monotoneError: { errors: MONO_ERRORS, tris: monoErr, ok: nonIncreasing(monoErr) },
        monotonePercent: { percents: MONO_PERCENTS, tris: monoPct, ok: nonIncreasing(monoPct) },
        rows,
      };
      fs.writeFileSync(`${OUT}/meshopt-${model.name}.json`, JSON.stringify(summary, null, 1));
      console.info([
        `## ${model.name}: ${ref.tris} tri, género ${ref.genus}, ${ref.bodies} cuerpo(s)`,
        '| pedido | motor | tri | cerrado+manifold | vol % | desv mm | informado | género/cuerpos | ms | nota |',
        ...rows.map(fmt),
        `monotonía meshopt por error ${summary.monotoneError.ok}: ${monoErr.join(' ')}`,
        `monotonía meshopt por meta ${summary.monotonePercent.ok}: ${monoPct.join(' ')}`,
      ].join('\n'));
      expect(rows.length).toBeGreaterThan(0);
    }, 1_800_000);
  }
});
