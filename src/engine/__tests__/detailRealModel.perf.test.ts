/**
 * @file src/engine/__tests__/detailRealModel.perf.test.ts
 * @description «Detallar» sobre modelos reales orgánicos, sin umbral (solo registro; `docs/diseno/DETALLAR.md` §9):
 * cada modelo se simplifica antes a unos 5 mil triángulos con Simplificar del motor (los modelos reales son densos) y
 * se deja medido si aplica, qué porcentaje de los triángulos originales se detalló y cuál se protegió, los triángulos
 * de salida, el desvío máximo, el cambio de volumen y de medidas, y el tiempo. Lee `.eval-tmp/modelos/` de la raíz del
 * repositorio (modelos de terceros, solo lectura, sin versionar) y omite el modelo que falte. Solo corre con
 * `npm run test:perf`; `KURA_DETAIL_TARGET=20000` cambia el objetivo de Simplificar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { detailMesh } from '../detail';
import { readSTL } from '../io/stl';
import { repairMeshData } from '../repair';
import { isMeshClosed } from '../repair/meshTopology';
import { simplifyMeshDetailed } from '../simplify';
import { makeObject } from './geometryTestUtils';

interface NodeFs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL): Uint8Array;
}
interface NodeProcess {
  env: Record<string, string | undefined>;
  getBuiltinModule(id: string): NodeFs;
  stdout: { write(s: string): void };
}
const proc = (globalThis as unknown as { process: NodeProcess }).process;
const fs = proc.getBuiltinModule('node:fs');
/** Modelos de prueba (solo lectura), en `.eval-tmp/modelos/` de la raíz del repositorio. */
const DIR = new URL('../../../.eval-tmp/modelos/', import.meta.url);
/** Triángulos tras simplificar (`KURA_DETAIL_TARGET` lo cambia). */
const TARGET_TRIANGLES = Number(proc.env.KURA_DETAIL_TARGET ?? 5_000);

function load(file: string): MeshData | null {
  const path = new URL(file, DIR);
  if (!fs.existsSync(path)) return null;
  const bytes = fs.readFileSync(path);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const mesh = readSTL(buffer, file).parts[0].mesh;
  return isMeshClosed(mesh.positions, mesh.indices) ? mesh : repairMeshData(mesh).mesh;
}

const pct = (part: number, total: number) => `${((100 * part) / total).toFixed(1)} %`;

describe.each([
  { name: 'tinker', file: 'obj_1_tinker.obj.stl' },
  { name: 'Ocarina', file: 'obj_1_OcarinaDeluxe.stl' },
  { name: 'Phoenix', file: 'Spiral+Phoenix+12cm+STL.stl' },
  { name: 'busto Anubis', file: 'busto_anubis_gotico.stl' },
])('Detallar sobre $name simplificado (registro, sin umbral)', ({ name, file }) => {
  const original = load(file);
  it.skipIf(!original)(`${file} simplificado a ~${TARGET_TRIANGLES} triángulos`, async () => {
    const simplified = await simplifyMeshDetailed(makeObject(name, original as MeshData), {
      mode: 'target',
      targetTriangles: TARGET_TRIANGLES,
      onDestructive: 'force',
    });
    expect(simplified.mesh).not.toBeNull();
    const coarse = simplified.mesh as MeshData;
    const t0 = performance.now();
    const { report: r } = await detailMesh(coarse);
    const ms = performance.now() - t0;
    const before = r.trianglesBefore;
    proc.stdout.write(
      `[detail.real] ${name}: ${(original as MeshData).indices.length / 3} → simplificado ${before} ` +
        `(${simplified.report.maxDeviationMm.toFixed(3)} mm); aplica ${r.applied}; ` +
        `detallado ${r.applied ? pct(before - r.protectedTriangles, before) : '0 %'}, protegido ${pct(r.protectedTriangles, before)} ` +
        `(${r.protectedRegions} regiones); salida ${r.trianglesAfter} triángulos; desvío ${r.maxDeviationMm.toFixed(3)} mm; ` +
        `volumen ${r.volumeChangePct.toFixed(3)} %; medidas ${r.sizeChangeMm.map((d) => d.toFixed(3)).join(' / ')} mm; ` +
        `${Math.round(ms)} ms; pasadas ${r.guardRounds.map((g) => g.offendingFaces).join(' → ')}; ` +
        `avisos ${r.warnings.map((w) => w.code).join(',') || '—'}\n`,
    );
    expect(r.trianglesBefore).toBe(coarse.indices.length / 3);
  }, 300_000);
});
