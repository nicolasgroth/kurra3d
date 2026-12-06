/**
 * @file src/engine/detail/detailOptions.ts
 * @description Opciones, avisos e informe de «Detallar» y su validación contra la fuente única de rangos
 * (`OPERATION_RANGES.detail`, `OPERATION_DEFAULTS.detail`). Los avisos llevan códigos propios del motor
 * (`DETAIL_*`) y parámetros numéricos; los textos van por i18n en la capa que los muestra.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { requireOperationRange } from '../engineErrors';
import { OPERATION_DEFAULTS, OPERATION_RANGES } from '../operationLimits';

/** Opciones públicas de `detailMesh`. Todas opcionales. */
export interface DetailOptions {
  /** Tolerancia de la subdivisión (mm): cuánto puede separarse la malla nueva de la superficie lisa. */
  toleranceMm?: number;
  /** Ángulo entre normales (grados) desde el cual una arista es viva y no se redondea. */
  sharpAngleDeg?: number;
  /** Tope de triángulos de salida. */
  maxTriangles?: number;
  /**
   * Límite adicional, más estricto (mm): una región cuyo desvío de la malla original lo pase se protege aunque la guarda
   * automática la admita. No relaja la guarda: un valor grande no deja pasar lo que ella protege.
   */
  maxDeviationMm?: number;
  /** Cancelación: se revisa entre pasos y lanza `AbortError`. */
  signal?: AbortSignal;
  /** Avance legible por máquina: `detail:prepare`, `detail:refine:k/n`, `detail:guard`, `detail:protect:r`, `detail:verify`. */
  onProgress?: (phase: string) => void;
}

/** Opciones validadas y completas. */
export interface ResolvedDetailOptions {
  toleranceMm: number;
  sharpAngleDeg: number;
  maxTriangles: number;
  maxDeviationMm: number | null;
}

/** Códigos de aviso de Detallar (la operación terminó; el informe dice qué pasó). */
export const DETAIL_WARNING_CODES = [
  /** Nada que detallar: la malla sale igual (`applied: false`). */
  'DETAIL_NO_CHANGE',
  /** El tope de triángulos cortó la escalera: `achievedToleranceMm`, `maxTriangles` (o la entrada ya lo pasaba). */
  'DETAIL_BUDGET_REACHED',
  /** Una o más regiones se inflaban (o pasaban `maxDeviationMm`) y se dejaron planas como estaban: `regions`, `triangles`. */
  'DETAIL_REGION_PROTECTED',
  /** Tras dos pasadas de protección seguía inflada: no se aplica nada (`applied: false`): `deviationMm`, `rounds`. */
  'DETAIL_OVERSHOOT',
  /** El volumen cambió más que el umbral (no bloquea): `pct`. */
  'DETAIL_VOLUME_CHANGED',
  /** El resultado cambió cuerpos o agujeros: no se aplica nada (`applied: false`). */
  'DETAIL_TOPOLOGY_CHANGED',
] as const;

export type DetailWarningCode = (typeof DETAIL_WARNING_CODES)[number];

export interface DetailWarning {
  code: DetailWarningCode;
  params: Record<string, number>;
}

/** Informe de Detallar (siempre, también cuando no se aplica). Medidas en mm de la malla recibida. */
export interface DetailReport {
  applied: boolean;
  /** Triángulos de la malla recibida. */
  trianglesBefore: number;
  /** Triángulos de la malla entregada (igual a `trianglesBefore` si no se aplicó). */
  trianglesAfter: number;
  toleranceRequestedMm: number;
  /** Tolerancia del último paso de la escalera que se usó (`null` si no se subdividió). */
  toleranceAchievedMm: number | null;
  /** Mayor distancia medida de la malla entregada a las caras originales (0 si no se aplicó). */
  maxDeviationMm: number;
  volumeBeforeMm3: number;
  volumeAfterMm3: number;
  /** Cambio de volumen en % (positivo = creció). */
  volumeChangePct: number;
  sizeBeforeMm: [number, number, number];
  sizeAfterMm: [number, number, number];
  /** Cambio de medidas por eje (después − antes). */
  sizeChangeMm: [number, number, number];
  /** Aristas que quedaron vivas por el ángulo elegido. */
  protectedEdges: number;
  /** Aristas que quedaron vivas por el borde de las regiones protegidas (0 si no se aplicó, salvo cuando todos los cuerpos quedaron protegidos enteros: entonces dicen lo protegido, que explica el `DETAIL_NO_CHANGE`). */
  regionProtectedEdges: number;
  /** Regiones (grupos conexos de triángulos originales) que la guarda dejó como estaban (0 si no se aplicó, salvo cuando todos los cuerpos quedaron protegidos enteros: entonces dicen lo protegido, que explica el `DETAIL_NO_CHANGE`). */
  protectedRegions: number;
  /** Triángulos originales en esas regiones (0 si no se aplicó, salvo cuando todos los cuerpos quedaron protegidos enteros: entonces dicen lo protegido, que explica el `DETAIL_NO_CHANGE`). */
  protectedTriangles: number;
  /**
   * Cada medición de la guarda, también cuando al final no se aplica (es lo que se intentó): caras originales que se
   * pasaron de lo admitido y mayor desvío medido (mm). La primera es la subdivisión sin proteger; cada una de las
   * siguientes, tras aplanar las caras marcadas. Vacío si no hubo subdivisión.
   */
  guardRounds: Array<{ offendingFaces: number; maxDeviationMm: number }>;
  warnings: DetailWarning[];
}

export interface DetailResult {
  /** Malla entregada (una copia de la entrada si `applied` es `false`). */
  mesh: MeshData;
  report: DetailReport;
}

/** Valida y completa las opciones; lanza `INVALID_PARAMETER` si algo está fuera de rango. */
export function resolveDetailOptions(o: DetailOptions = {}): ResolvedDetailOptions {
  const R = OPERATION_RANGES.detail, D = OPERATION_DEFAULTS.detail;
  return {
    toleranceMm: requireOperationRange('toleranceMm', o.toleranceMm, R.toleranceMm, D.toleranceMm),
    sharpAngleDeg: requireOperationRange('sharpAngleDeg', o.sharpAngleDeg, R.sharpAngleDeg, D.sharpAngleDeg),
    maxTriangles: requireOperationRange('maxTriangles', o.maxTriangles, R.maxTriangles, D.maxTriangles),
    maxDeviationMm: o.maxDeviationMm === undefined ? null : requireOperationRange('maxDeviationMm', o.maxDeviationMm, R.maxDeviationMm),
  };
}

/** Lanza `AbortError` si la señal ya se activó. */
export function throwIfDetailAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Detail cancelled', 'AbortError');
}

export function detailWarning(code: DetailWarningCode, params: Record<string, number> = {}): DetailWarning {
  return { code, params };
}
