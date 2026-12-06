/**
 * @file src/core/bus/detailSchema.ts
 * @description Esquema único de `detail_mesh` («Detallar», módulo `kura.detail`) para el Command Bus y el servidor MCP:
 * un solo esquema zod con los rangos de `OPERATION_RANGES.detail` (un valor fuera de rango es `invalid-params` en los
 * dos caminos) que el servidor publica tal cual, y la respuesta común: el informe del motor con las medidas en ejes del
 * usuario (X derecha, Y fondo, Z arriba), los avisos con su mensaje en inglés y el texto fijo de lo que Detallar no
 * promete (`detail.notice`). La app (Worker) y el servidor sin app arman la misma respuesta con `detailResponse`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { z } from 'zod';
import type { DetailReport } from '../../engine/detail';
import { localizeEngineWarning } from '../../engine/engineErrors';
import { OPERATION_DEFAULTS, OPERATION_RANGES, type OperationRange } from '../../engine/operationLimits';
import { t } from '../../i18n';
import type { Vec3 } from '../../types/kura';
import type { DetailTaskOptions } from '../operations/detailOperations';
import { toUserSize } from '../scene/displayAxes';
import type { RawParams } from './commandValidation';
import { zodCommandError } from './zodCommandError';

/** Rangos de `detail_mesh` (fuente única: `OPERATION_RANGES.detail`). */
export const DETAIL_RANGES = OPERATION_RANGES.detail;

/** Clave i18n del texto fijo: va en la respuesta y en la descripción de la herramienta (siempre en inglés). */
export const DETAIL_NOTICE_KEY = 'detail.notice';
export const detailNotice = (): string => t('en', DETAIL_NOTICE_KEY);

const range = (r: OperationRange) => {
  const low = r.exclusiveMin ? z.number().gt(r.min) : z.number().min(r.min);
  return r.integer ? low.max(r.max).int() : low.max(r.max);
};
const D = OPERATION_DEFAULTS.detail;
const R = DETAIL_RANGES;

/** Esquema único de la entrada de `detail_mesh`. Estricto: un campo desconocido es un error. */
export const DETAIL_MESH_SCHEMA = z.strictObject({
  objectId: z.string().min(1).max(128).regex(/^[^\s\u0000-\u001f\u007f-\u009f]+$/, 'Invalid ID.').describe('Object to detail.'),
  toleranceMm: range(R.toleranceMm).optional()
    .describe(`How far (mm) the new triangles may stay from the smooth surface (default ${D.toleranceMm}; lower = more triangles).`),
  sharpAngleDeg: range(R.sharpAngleDeg).optional()
    .describe(`Angle between face normals (degrees) from which an edge is sharp and kept (default ${D.sharpAngleDeg}, same as smoothing).`),
  maxTriangles: range(R.maxTriangles).optional()
    .describe(`Cap on output triangles (default ${D.maxTriangles}); when reached, the finest tolerance that fit is used (DETAIL_BUDGET_REACHED).`),
  maxDeviationMm: range(R.maxDeviationMm).optional()
    .describe('Optional, an extra and stricter limit: largest distance (mm) a region may move from the original faces; regions ' +
      'above it are kept as they were. It never relaxes the automatic bulge guard: a large value does not let through what ' +
      'the guard keeps.'),
  dryRun: z.boolean().optional().describe('true = only the report, the scene does not change.'),
});

/** Petición ya validada de `detail_mesh`. */
export interface DetailMeshRequest {
  objectId: string;
  dryRun: boolean;
  options: DetailTaskOptions;
}

/** Valida la petición con el esquema único (error tipado `invalid-params` si algo no cuadra). */
export function parseDetailMesh(p: RawParams): DetailMeshRequest {
  const parsed = DETAIL_MESH_SCHEMA.safeParse(p);
  if (!parsed.success) throw zodCommandError(parsed.error);
  const { objectId, dryRun, ...rest } = parsed.data;
  const options: DetailTaskOptions = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  return { objectId, dryRun: dryRun ?? false, options };
}

/** Respuesta de `detail_mesh` (igual en la app y sin app): el informe en ejes del usuario, avisos y texto fijo. */
export interface DetailMeshResponse extends Omit<DetailReport, 'sizeBeforeMm' | 'sizeAfterMm' | 'sizeChangeMm' | 'warnings'> {
  objectId: string;
  /** true = solo el informe; `applied` dice si la ejecución real cambiaría la malla. */
  dryRun: boolean;
  sizeBeforeMm: Vec3;
  sizeAfterMm: Vec3;
  sizeChangeMm: Vec3;
  warnings: Array<{ code: string; params: Record<string, number>; message: string }>;
  notice: string;
}

export function detailResponse(objectId: string, dryRun: boolean, report: DetailReport): DetailMeshResponse {
  const { warnings, sizeBeforeMm, sizeAfterMm, sizeChangeMm, ...rest } = report;
  return {
    objectId,
    dryRun,
    ...rest,
    sizeBeforeMm: toUserSize(sizeBeforeMm),
    sizeAfterMm: toUserSize(sizeAfterMm),
    sizeChangeMm: toUserSize(sizeChangeMm),
    warnings: warnings.map((w) => ({ code: w.code, params: w.params, message: localizeEngineWarning('en', w) })),
    notice: detailNotice(),
  };
}
