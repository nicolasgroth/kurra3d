/**
 * @file src/engine/simplify/simplifySafety.ts
 * @description Regla de resultado «destructivo» de Simplificar (agujeros pasantes perdidos, volumen o desviación
 * sobre el tope relativo al tamaño), avisos de forma, tamaño de la pieza y cuándo una versión segura vale la pena.
 * La búsqueda de la segura está en `simplifySearch.findSafeOnGrid`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import {
  SIMPLIFY_DESTRUCTIVE_LIMITS as D,
  SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM,
  SIMPLIFY_NOTICE_LIMITS as N,
  SIMPLIFY_SAFE_MIN_REDUCTION_REL,
  simplifyMinTriangles,
  type SimplifyDestructiveReason,
  type SimplifyPartLimits,
} from './simplifyTypes';

/** Medidas de un resultado que decide la regla (desviación en mm de mundo). */
export interface SafetyMeasure {
  genusBefore: number;
  genusAfter: number;
  volumeChangePct: number;
  maxDeviationMm: number;
  /** Triángulos del resultado (sin él no se mira el mínimo geométrico). */
  triangles?: number;
}

/** Tamaño de la pieza original en mm de mundo: diagonal y lado menor de su caja. */
export interface PartSize {
  diagMm: number;
  minSideMm: number;
}

/** Tope de aviso de desviación en mm de mundo para una pieza de diagonal `diagMm`. */
export function noticeDeviationMm(diagMm: number): number {
  return Math.max(N.deviationMinMm, N.deviationRelDiag * diagMm);
}

/** Tope destructivo de desviación en mm de mundo: una fracción del lado menor de la caja (el espesor). */
export function destructiveDeviationMm(size: PartSize): number {
  return D.deviationRelMinSide * size.minSideMm;
}

/** Los topes de aviso y de bloqueo de una pieza, para el informe (una sola fuente de números). */
export function partLimits(size: PartSize, genusAfter: number): SimplifyPartLimits {
  return {
    noticeVolumePct: N.volumePct,
    noticeDeviationMm: noticeDeviationMm(size.diagMm),
    destructiveVolumePct: D.volumePct,
    destructiveDeviationMm: destructiveDeviationMm(size),
    minSideMm: size.minSideMm,
    minTriangles: simplifyMinTriangles(genusAfter),
  };
}

/** Motivos por los que `m` es destructivo (vacío si no lo es). */
export function destructiveReasons(m: SafetyMeasure, size: PartSize): SimplifyDestructiveReason[] {
  const out: SimplifyDestructiveReason[] = [];
  // Túneles más finos que lo que se imprime (desviación ≤ umbral) no cuentan como destructivos: solo se avisa.
  if (m.genusAfter < m.genusBefore && m.maxDeviationMm > SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM) out.push('holes_lost');
  if (Math.abs(m.volumeChangePct) > D.volumePct) out.push('volume_changed');
  if (m.maxDeviationMm > destructiveDeviationMm(size)) out.push('deviation_high');
  // Mínimo según los agujeros que el resultado conserva: los perdidos ya los juzga `holes_lost` (y los túneles finos
  // que se cierran sin desviación no exigen triángulos que ya no hacen falta).
  if (m.triangles !== undefined && m.triangles < simplifyMinTriangles(m.genusAfter)) out.push('too_few_triangles');
  return out;
}

/** Avisos de forma (nivel «aviso»): volumen o desviación sobre `SIMPLIFY_NOTICE_LIMITS`, sin bloquear. */
export function noticeReasons(m: Pick<SafetyMeasure, 'volumeChangePct' | 'maxDeviationMm'>, diagMm: number): ('volume_changed' | 'deviation_high')[] {
  const out: ('volume_changed' | 'deviation_high')[] = [];
  if (Math.abs(m.volumeChangePct) > N.volumePct) out.push('volume_changed');
  if (m.maxDeviationMm > noticeDeviationMm(diagMm)) out.push('deviation_high');
  return out;
}

/** Diagonal y lado menor de la caja del sólido en mm de mundo (escala por eje). */
export function worldPartSize(m: Manifold, scale: readonly number[]): PartSize {
  const { min, max } = m.boundingBox();
  let s = 0;
  let minSide = Infinity;
  for (let k = 0; k < 3; k++) {
    const side = (max[k] - min[k]) * Math.abs(scale[k] ?? 1);
    s += side ** 2;
    minSide = Math.min(minSide, side);
  }
  return { diagMm: Math.sqrt(s), minSideMm: Number.isFinite(minSide) ? minSide : 0 };
}

/** Diagonal de la caja del sólido en mm de mundo (escala por eje). */
export function worldDiagonalMm(m: Manifold, scale: readonly number[]): number {
  return worldPartSize(m, scale).diagMm;
}

/** true si pasar de `before` a `triangles` reduce al menos `minRel` (una versión segura que vale la pena). */
export function isUsefulSafeReduction(triangles: number, before: number, minRel: number = SIMPLIFY_SAFE_MIN_REDUCTION_REL): boolean {
  return before > 0 && triangles <= before * (1 - minRel);
}
