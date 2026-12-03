/**
 * @file src/engine/zones/zoneLinalg.ts
 * @description Álgebra mínima de «Dividir por zonas»: autovalores y autovectores de una matriz simétrica 3×3 (Jacobi),
 * plano de mejor ajuste por PCA de un conjunto de puntos y su desvío (RMS, máximo y tamaño del lazo), y ejes
 * principales de una nube (caja orientada). Sin dependencias: lo usan la detección, las fronteras y el plan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';

/** Matriz simétrica 3×3 como arreglo de filas. */
export type Sym3 = [[number, number, number], [number, number, number], [number, number, number]];

/** Autovalores (ascendentes) y sus autovectores unitarios (columnas en el mismo orden). */
export interface Eigen3 {
  values: [number, number, number];
  vectors: [Vec3, Vec3, Vec3];
}

export const zeroSym3 = (): Sym3 => [[0, 0, 0], [0, 0, 0], [0, 0, 0]];

/** Diagonaliza una matriz simétrica con rotaciones de Jacobi (exacto para 3×3 en pocas pasadas). */
export function eigenSym3(m: Sym3): Eigen3 {
  const a = m.map((r) => [...r]);
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < 3; p++) {
      for (let q = p + 1; q < 3; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < 3; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 3; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < 3; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[i][i] - a[j][j] || i - j);
  const col = (i: number): Vec3 => [v[0][i], v[1][i], v[2][i]];
  return {
    values: [a[order[0]][order[0]], a[order[1]][order[1]], a[order[2]][order[2]]],
    vectors: [col(order[0]), col(order[1]), col(order[2])],
  };
}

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

/** Covarianza (sin normalizar) de los vértices `ids` respecto de `c`. */
export function covarianceOf(positions: Float32Array, ids: ArrayLike<number>, c: Readonly<Vec3>): Sym3 {
  const m = zeroSym3();
  for (let i = 0; i < ids.length; i++) {
    const p = 3 * ids[i];
    const d = [positions[p] - c[0], positions[p + 1] - c[1], positions[p + 2] - c[2]];
    for (let r = 0; r < 3; r++) for (let s = r; s < 3; s++) m[r][s] += d[r] * d[s];
  }
  m[1][0] = m[0][1];
  m[2][0] = m[0][2];
  m[2][1] = m[1][2];
  return m;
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
  const normal = eigenSym3(covarianceOf(positions, ids, c)).vectors[0];
  return planeDeviation(positions, ids, { normal, offset: dot3(normal, c) });
}

/** Normaliza un vector (el cero queda en +Y). */
export function normalize3(v: Readonly<Vec3>): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-300 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 1, 0];
}
