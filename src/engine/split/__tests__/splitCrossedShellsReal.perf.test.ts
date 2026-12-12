/**
 * @file src/engine/split/__tests__/splitCrossedShellsReal.perf.test.ts
 * @description Criterio 10 del volumen con cáscaras que se cruzan: modelos reales, reparados y divididos como en la
 * consulta 27 (busto de Anubis con cama de 120 × 120 × 130; Saitama con cama de 50 × 50 × 60). Por cada modelo deja en
 * `.eval-tmp/volumen-cascaras/reales-<modelo>.log`: si tiene cáscaras que se cruzan (y cuántas), qué aviso sale, el
 * volumen informado con la unión y sin ella (tope en 0, como `main`), las piezas y Comprobar encaje por el comando de
 * la app. Referencia de `main` (10-dic): busto 16 piezas, 0 choques, 0 «Justo», 60 uniones de corte; Saitama 0 choques
 * y dos «Justo» de 0,064 y 0,102 mm. Se salta sola si el modelo no existe (los modelos no van en git).
 * Corre con `npm run test:perf -- src/engine/split/__tests__/splitCrossedShellsReal.perf.test.ts --silent=false`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import * as engine from '../..';
import { runFitCheck } from '../../fitCheck';
import { initManifoldEngine, meshDataToManifold } from '../../manifoldKernel';
import { useKuraStore } from '../../../store/useKuraStore';
import { resetStore, store } from '../../../store/__tests__/storeTestUtils';
import { parseSplitForBed } from '../../../store/splitCommandSchemas';
import type { KuraCommandRequest } from '../../../types/kura';
import { uniteCrossedShells } from '../splitShellUnion';

/** `node:fs` sin tipos de Node en el proyecto (como `splitNaturalRealModels.perf.test.ts`). */
interface NodeFs {
  existsSync(path: string): boolean;
  mkdirSync(path: string, options: { recursive: boolean }): void;
  readFileSync(path: string): Uint8Array;
  writeFileSync(path: string, data: string): void;
}
const { existsSync, mkdirSync, readFileSync, writeFileSync } = (globalThis as unknown as {
  process: { getBuiltinModule: (id: string) => NodeFs };
}).process.getBuiltinModule('node:fs');

const ROOT = 'G:/proyectos/kura3d/.eval-tmp';
const OUT = `${ROOT}/volumen-cascaras`;
const NO_UNION = { maxShells: 0, maxTriangles: 0, maxPairs: 0 };
const MODELS = [
  { tag: 'busto', file: 'busto_anubis_gotico.stl', bed: [120, 120, 130] },
  { tag: 'saitama', file: 'obj_1_Saitama_75mm_base.stl', bed: [50, 50, 60] },
];

describe('Dividir modelos reales con la unión de cáscaras (criterio 10)', () => {
  for (const m of MODELS) {
    const path = `${ROOT}/modelos/${m.file}`;
    it.skipIf(!existsSync(path))(`${m.tag}: cáscaras que se cruzan, aviso, volumen y Comprobar encaje`, async () => {
      mkdirSync(OUT, { recursive: true });
      const log: string[] = [];
      const say = (s: string) => {
        log.push(s);
        console.info(s);
        writeFileSync(`${OUT}/reales-${m.tag}.log`, log.join('\n'));
      };
      const wasm = await initManifoldEngine();
      await resetStore();
      const [w, d, h] = m.bed;
      useKuraStore.setState({ customBedDimensions: { width: w, depth: d, height: h } });
      const b = readFileSync(path);
      await store().importModelFiles([{ name: m.file, read: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer } as never]);
      await store().repairObjectMesh(store().objects[0].id);
      const obj = store().objects[0];

      // Cáscaras que se cruzan en la malla reparada (sin tope)
      const world = engine.applyTransformToMesh(obj.mesh, obj.position, obj.rotation, obj.scale);
      const solid = meshDataToManifold(wasm, world, undefined, obj.color);
      const shells = solid.decompose();
      say(`${m.file}: ${solid.numTri()} triángulos, ${shells.length} cáscaras (con cavidades)`);
      for (const s of shells) s.delete();
      let t = Date.now();
      const u = uniteCrossedShells(wasm, solid, { limits: { maxShells: Number.MAX_SAFE_INTEGER, maxTriangles: Number.MAX_SAFE_INTEGER, maxPairs: Number.MAX_SAFE_INTEGER } });
      say(`unión sin tope: ${Date.now() - t} ms, aviso ${JSON.stringify(u.warning ?? null)}, original ${u.originalVolume.toFixed(3)}, real ${u.realVolume?.toFixed(3) ?? '(igual)'}`);
      if (u.solid !== solid) u.solid.delete();
      solid.delete();

      // Motor con la unión (tope vigente) y sin ella (como main)
      const req = parseSplitForBed(store() as never, { id: obj.id, bedWidthMm: w, bedDepthMm: d, bedHeightMm: h });
      const runs: Array<{ name: string; res: engine.BedSplitResult }> = [];
      for (const [name, limits] of [['con unión', undefined], ['sin unión (main)', NO_UNION]] as const) {
        t = Date.now();
        const plan = await engine.planBedSplit(obj, req.bed, { ...req.plan, shellUnionLimits: limits });
        const res = await engine.executeBedSplitGeometry(obj, plan, { ...req.execute, shellUnionLimits: limits });
        const parts = res.parts.reduce((s, p) => s + p.volumeMm3, 0);
        say(`${name}: ${Date.now() - t} ms, ${res.parts.length} piezas, source ${res.sourceVolumeMm3.toFixed(3)}, solid ${res.solidVolumeMm3?.toFixed(3) ?? '-'}, `
          + `piezas ${parts.toFixed(3)}, avisos ${JSON.stringify(res.warnings.filter((x) => /SHELLS|VOLUME|OVERLAP|INTERFERENCE/.test(x.code)))}`);
        runs.push({ name, res });
      }
      const informed = (r: engine.BedSplitResult) => r.solidVolumeMm3 ?? r.sourceVolumeMm3;
      say(`cambio del volumen informado: ${(informed(runs[0].res) - informed(runs[1].res)).toFixed(3)} mm³ `
        + `(${((100 * (informed(runs[0].res) - informed(runs[1].res))) / informed(runs[1].res)).toFixed(4)} %)`);

      // Como la app: comando por el bus y Comprobar encaje sobre las piezas de la escena
      const cmd = await store().executeCommand({
        id: 'reales', command: 'split_for_bed' as KuraCommandRequest['command'], params: { id: obj.id, bedWidthMm: w, bedDepthMm: d, bedHeightMm: h },
      }, 'mcp');
      expect((cmd as { ok: boolean }).ok).toBe(true);
      const report = await runFitCheck({ objects: store().objects.filter((o) => o.role !== 'negative' && o.visible), negatives: [] });
      say(`Comprobar encaje: ${JSON.stringify({ ...report.summary, message: undefined, worst: undefined })}`);
      for (const p of report.pairs.filter((q) => q.status === 'interferes' || q.status === 'tight')) {
        say(`   ${p.status} ${p.aName} × ${p.bName} vol=${p.interference?.volumeMm3} holgura=${p.clearanceMm}`);
      }
    }, 900_000);
  }
});
