/**
 * @file src/engine/zones/zoneLinalg.ts
 * @description Álgebra mínima de «Dividir por zonas»: ejes principales de una nube (los de la segmentación,
 * `computePrincipalAxes`), plano de mejor ajuste por PCA de un conjunto de puntos y su desvío (RMS, máximo y tamaño
 * del lazo). Lo usan la detección, las fronteras y el plan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { computePrincipalAxes } from '../segmentation/geometryUtils';

/** Plano `normal · x = offset` (normal unitaria). */
export interface Plane {
  normal: Vec3;
  offset: number;
}

/** Desvío de un conjunto de puntos respecto de un plano y tamaño del lazo (doble del mayor radio en el plano). */
export interface PlaneFit {
  plane: Plane;
  rmsMm: number;
  maxMm: number;
  sizeMm: number;
}

export const dot3 = (a: Readonly<Vec3>, b: Readonly<Vec3>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Centroide de los vértices `ids` de `positions`. */
export function centroidOf(positions: Float32Array, ids: ArrayLike<number>): Vec3 {
  const c: Vec3 = [0, 0, 0];
  for (let i = 0; i < ids.length; i++) {
    const p = 3 * ids[i];
    c[0] += positions[p];
    c[1] += positions[p + 1];
    c[2] += positions[p + 2];
  }
  const n = Math.max(1, ids.length);
  return [c[0] / n, c[1] / n, c[2] / n];
}

/**
 * Ejes principales (mayor, medio, menor) de los vértices `ids` alrededor de `c`: los de `computePrincipalAxes` de la
 * segmentación (Jacobi sobre la covarianza), con peso 1 por vértice.
 */
export function principalAxesOf(positions: Float32Array, ids: ArrayLike<number>, c: Readonly<Vec3>): [Vec3, Vec3, Vec3] {
  const points = new Float64Array(3 * ids.length);
  for (let i = 0; i < ids.length; i++) for (let k = 0; k < 3; k++) points[3 * i + k] = positions[3 * ids[i] + k];
  return computePrincipalAxes(points, new Float64Array(ids.length).fill(1), ids.length, [c[0], c[1], c[2]]);
}

/** Desvío de los vértices `ids` respecto de `plane`. */
export function planeDeviation(positions: Float32Array, ids: ArrayLike<number>, plane: Plane): PlaneFit {
  const c = centroidOf(positions, ids);
  const n = plane.normal;
  let s2 = 0;
  let max = 0;
  let rad = 0;
  for (let i = 0; i < ids.length; i++) {
    const p = 3 * ids[i];
    const x = positions[p];
    const y = positions[p + 1];
    const z = positions[p + 2];
    const h = n[0] * x + n[1] * y + n[2] * z - plane.offset;
    s2 += h * h;
    if (Math.abs(h) > max) max = Math.abs(h);
    const dx = x - c[0];
    const dy = y - c[1];
    const dz = z - c[2];
    const along = dx * n[0] + dy * n[1] + dz * n[2];
    const r2 = dx * dx + dy * dy + dz * dz - along * along;
    if (r2 > rad) rad = r2;
  }
  return { plane, rmsMm: Math.sqrt(s2 / Math.max(1, ids.length)), maxMm: max, sizeMm: 2 * Math.sqrt(rad) };
}

/** Plano de mejor ajuste (PCA: normal = autovector del menor autovalor) de los vértices `ids`. */
export function fitPlane(positions: Float32Array, ids: ArrayLike<number>): PlaneFit {
  const c = centroidOf(positions, ids);
  const normal = principalAxesOf(positions, ids, c)[2];
  return planeDeviation(positions, ids, { normal, offset: dot3(normal, c) });
}

/** Normaliza un vector (el cero queda en +Y). */
export function normalize3(v: Readonly<Vec3>): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-300 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 1, 0];
}
