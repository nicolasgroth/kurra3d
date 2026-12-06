/**
 * @file mcp-server/src/headlessDetail.ts
 * @description «Detallar» (`detail_mesh`) en el motor sin interfaz: el mismo esquema (`src/core/bus/detailSchema.ts`),
 * la misma operación pura (`detailObject`) y la misma respuesta (`detailResponse`) que el bus de la app. Con `dryRun`
 * no cambia la escena; si el motor no aplica nada (`applied: false`), tampoco. Corre bajo la regla de descarte de
 * memoria de `dispatchWithFallback` (`ENGINE_OUT_OF_MEMORY`: la escena vuelve a la instantánea).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { resolveObjects } from '../../src/core/bus/commandTargets';
import type { RawParams } from '../../src/core/bus/commandValidation';
import { detailResponse, parseDetailMesh, type DetailMeshResponse } from '../../src/core/bus/detailSchema';
import { detailObject } from '../../src/core/operations/detailOperations';
import type { HeadlessScene } from './headlessAddons.js';
import { worldStatsOf } from './headlessSupport.js';

export async function headlessDetailMesh(scene: HeadlessScene, p: RawParams): Promise<DetailMeshResponse> {
  const request = parseDetailMesh(p);
  const [target] = resolveObjects({ objects: scene.objects(), selectedIds: [] }, [request.objectId], !request.dryRun);
  const { report, change } = await detailObject(scene.ctx, target, request.options);
  if (!request.dryRun && report.applied) {
    scene.apply(change);
    target.stats = worldStatsOf(target);
  }
  return detailResponse(target.id, request.dryRun, report);
}
