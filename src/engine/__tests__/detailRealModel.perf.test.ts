/**
 * @file src/engine/__tests__/detailRealModel.perf.test.ts
 * @description «Detallar» sobre un modelo real, sin umbral (solo registro; `docs/diseno/DETALLAR.md` §9): el modelo se
 * simplifica antes a unos 5 mil triángulos con Simplificar del motor (los modelos reales son densos) y se imprime el
 * informe completo de Detallar con su tiempo. Lee `.eval-tmp/modelos/` del repositorio principal (modelos de terceros,
 * solo lectura, sin versionar) y se omite si no existe. Solo corre con `npm run test:perf` (`--silent=false` para ver
 * el informe; `KURA_DETAIL_TARGET=20000` cambia el objetivo de Simplificar).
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
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
}
const nodeProcess = (globalThis as unknown as { process: { env: Record<string, string | undefined>; getBuiltinModule: (id: string) => NodeFs } }).process;
const fs = nodeProcess.getBuiltinModule('node:fs');
const DIR = 'G:/proyectos/kura3d/.eval-tmp/modelos/';
const FILE = nodeProcess.env.KURA_DETAIL_FILE ?? 'obj_1_tinker.obj.stl';
/** Triángulos tras simplificar (`KURA_DETAIL_TARGET` lo cambia; `KURA_DETAIL_FILE`, el modelo). */
const TARGET_TRIANGLES = Number(nodeProcess.env.KURA_DETAIL_TARGET ?? 5_000);

function load(file: string): MeshData {
  const bytes = fs.readFileSync(DIR + file);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const mesh = readSTL(buffer, file).parts[0].mesh;
  return isMeshClosed(mesh.positions, mesh.indices) ? mesh : repairMeshData(mesh).mesh;
}

describe.skipIf(!fs.existsSync(DIR + FILE))('Detallar sobre un modelo real simplificado (registro, sin umbral)', () => {
  it(`${FILE} simplificado a ~${TARGET_TRIANGLES} triángulos`, async () => {
    const original = load(FILE);
    const simplified = await simplifyMeshDetailed(makeObject('tinker', original), {
      mode: 'target',
      targetTriangles: TARGET_TRIANGLES,
      onDestructive: 'force',
    });
    expect(simplified.mesh).not.toBeNull();
    const coarse = simplified.mesh as MeshData;
    const t0 = performance.now();
    const { report } = await detailMesh(coarse);
    const ms = performance.now() - t0;
    console.info(`[detail.real] ${FILE}: ${original.indices.length / 3} → simplificado ${coarse.indices.length / 3} ` +
      `(${simplified.report.maxDeviationMm.toFixed(3)} mm) → Detallar en ${Math.round(ms)} ms\n` + JSON.stringify(report, null, 1));
    expect(report.trianglesBefore).toBe(coarse.indices.length / 3);
  }, 300_000);
});
