/**
 * @file src/engine/repair/shellRayIndex.ts
 * @description «Dentro / fuera» de una cáscara cerrada con rayos acelerados, con el mismo resultado que
 * `pointInsideShell` (`shellNesting.ts`): mismas tres direcciones, misma prueba de Möller–Trumbore y misma mayoría,
 * pero cada rayo prueba solo los triángulos cuya proyección sobre el plano perpendicular al rayo toca la celda del
 * punto (una grilla 2D por dirección). Un triángulo que el rayo cruza contiene la proyección del punto, así que está
 * en esa celda; el rectángulo de cada triángulo se agranda un poco para que el redondeo no deje fuera ninguno. Lo usa
 * solo el anidamiento de Reparar y del diagnóstico (`shellContainers.ts`); Dividir y Separar siguen con
 * `pointInsideShell`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { NESTING_RAYS } from '../shellNesting';

/** Lado máximo de la grilla por dirección. */
const MAX_GRID = 2048;
/** Margen relativo (a la extensión proyectada) con que se agranda el rectángulo de cada triángulo. */
const RECT_MARGIN = 1e-7;

interface DirectionGrid {
  d: readonly number[];
  u: number[];
  v: number[];
  lo: [number, number];
  cell: number;
  n: [number, number];
  start: Int32Array;
  items: Int32Array;
}

const dot = (a: ArrayLike<number>, i: number, b: readonly number[]) => a[i] * b[0] + a[i + 1] * b[1] + a[i + 2] * b[2];

/** Base ortonormal (u, v) del plano perpendicular a `d`. */
function basis(d: readonly number[]): [number[], number[]] {
  const ax = Math.abs(d[0]) <= Math.abs(d[1]) && Math.abs(d[0]) <= Math.abs(d[2]) ? [1, 0, 0] : Math.abs(d[1]) <= Math.abs(d[2]) ? [0, 1, 0] : [0, 0, 1];
  const u = [d[1] * ax[2] - d[2] * ax[1], d[2] * ax[0] - d[0] * ax[2], d[0] * ax[1] - d[1] * ax[0]];
  const lu = Math.hypot(u[0], u[1], u[2]);
  for (let k = 0; k < 3; k++) u[k] /= lu;
  const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  return [u, v];
}

/** Índice de rayos de una cáscara: `P` posiciones (de a `stride`), `T` índices de sus triángulos. */
export class ShellRayIndex {
  /** Trabajo de construirlo (triángulos recorridos más celdas llenadas, sumado en las tres direcciones). */
  readonly buildWork: number;
  private readonly grids: DirectionGrid[];

  constructor(private readonly P: ArrayLike<number>, private readonly stride: number, private readonly T: ArrayLike<number>) {
    const nT = Math.floor(T.length / 3);
    let work = 0;
    this.grids = NESTING_RAYS.map((d) => {
      const [u, v] = basis(d);
      const rect = new Float64Array(nT * 4);
      const lo: [number, number] = [Infinity, Infinity];
      const hi = [-Infinity, -Infinity];
      for (let t = 0; t < nT; t++) {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (let c = 0; c < 3; c++) {
          const i = stride * T[t * 3 + c];
          const x = dot(P, i, u);
          const y = dot(P, i, v);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
        rect.set([x0, x1, y0, y1], t * 4);
        lo[0] = Math.min(lo[0], x0);
        lo[1] = Math.min(lo[1], y0);
        hi[0] = Math.max(hi[0], x1);
        hi[1] = Math.max(hi[1], y1);
      }
      const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], 1e-9);
      const margin = RECT_MARGIN * span;
      lo[0] -= margin;
      lo[1] -= margin;
      const side = Math.max(1, Math.min(MAX_GRID, Math.ceil(Math.sqrt(nT / 2))));
      const cell = (span + 2 * margin) / side;
      const n: [number, number] = [side, side];
      const at = (x: number, k: 0 | 1) => Math.min(side - 1, Math.max(0, Math.floor((x - lo[k]) / cell)));
      const start = new Int32Array(side * side + 1);
      const range = (t: number) => [at(rect[t * 4] - margin, 0), at(rect[t * 4 + 1] + margin, 0), at(rect[t * 4 + 2] - margin, 1), at(rect[t * 4 + 3] + margin, 1)];
      for (let t = 0; t < nT; t++) {
        const [a, b, c, e] = range(t);
        for (let x = a; x <= b; x++) for (let y = c; y <= e; y++) start[x * side + y + 1]++;
      }
      for (let i = 0; i < side * side; i++) start[i + 1] += start[i];
      const items = new Int32Array(start[side * side]);
      const fill = start.slice(0, side * side);
      for (let t = 0; t < nT; t++) {
        const [a, b, c, e] = range(t);
        for (let x = a; x <= b; x++) for (let y = c; y <= e; y++) items[fill[x * side + y]++] = t;
      }
      work += 2 * nT + items.length;
      return { d, u, v, lo, cell, n, start, items };
    });
    this.buildWork = work;
  }

  /** Si `p` está dentro (mayoría de tres rayos con cruces impares) y cuántas pruebas rayo-triángulo hizo. */
  inside(p: ArrayLike<number>): { inside: boolean; tests: number } {
    let odd = 0;
    let tests = 0;
    for (const g of this.grids) {
      const x = Math.floor((p[0] * g.u[0] + p[1] * g.u[1] + p[2] * g.u[2] - g.lo[0]) / g.cell);
      const y = Math.floor((p[0] * g.v[0] + p[1] * g.v[1] + p[2] * g.v[2] - g.lo[1]) / g.cell);
      if (x < 0 || y < 0 || x >= g.n[0] || y >= g.n[1]) continue;
      const c = x * g.n[1] + y;
      tests += g.start[c + 1] - g.start[c];
      if (this.crossings(g, g.start[c], g.start[c + 1], p) % 2 === 1) odd++;
    }
    return { inside: odd >= 2, tests };
  }

  /** Möller–Trumbore, la misma aritmética que `crossings` de `shellNesting.ts`, sobre los triángulos de una celda. */
  private crossings(g: DirectionGrid, from: number, to: number, p: ArrayLike<number>): number {
    const { P, stride, T } = this;
    const d = g.d;
    let n = 0;
    for (let j = from; j < to; j++) {
      const i = g.items[j] * 3;
      const a = stride * T[i], b = stride * T[i + 1], c = stride * T[i + 2];
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
      const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x;
      const det = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(det) < 1e-15) continue;
      const sx = p[0] - P[a], sy = p[1] - P[a + 1], sz = p[2] - P[a + 2];
      const u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (v < 0 || u + v > 1) continue;
      if ((e2x * qx + e2y * qy + e2z * qz) / det > 0) n++;
    }
    return n;
  }
}
