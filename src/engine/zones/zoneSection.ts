/**
 * @file src/engine/zones/zoneSection.ts
 * @description Sección plana de una parte de la malla: los segmentos donde un plano corta a un conjunto de triángulos,
 * agrupados en lazos (triángulos vecinos por una arista cortada) y, de ellos, el lazo más cercano a un punto, con su
 * largo y su centro. Sirve para medir el grosor de una rama a lo largo de su eje: un plano perpendicular a un tubo da
 * su circunferencia, sin la inclinación que tienen los lazos de nivel de la distancia geodésica en los codos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import type { Plane } from './zoneLinalg';
import type { ZoneTopology } from './zoneTopology';

export interface PlaneSection {
  /** Largo del lazo (mm). */
  perimeter: number;
  /** Centro del lazo (promedio de los segmentos por su largo). */
  center: Vec3;
  /** El lazo se cierra (cada triángulo cortado tiene sus dos vecinos cortados); uno abierto quedó truncado. */
  closed: boolean;
}

/** Memoria reutilizable entre secciones de la misma malla (evita pedir arreglos del tamaño de la malla cada vez). */
export class SectionScratch {
  readonly slot: Int32Array;
  constructor(topo: ZoneTopology) {
    this.slot = new Int32Array(topo.triangleCount).fill(-1);
  }
}

function find(parent: Int32Array, i: number): number {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]];
    i = parent[i];
  }
  return i;
}

/**
 * Lazo de la sección de `plane` con los triángulos `tris` más cercano a `near` (por el punto medio de sus segmentos),
 * o `null` si el plano no corta ninguno.
 */
export function planeSection(topo: ZoneTopology, tris: ArrayLike<number>, plane: Plane, near: Vec3, scratch: SectionScratch): PlaneSection | null {
  const P = topo.positions;
  const I = topo.indices;
  const [nx, ny, nz] = plane.normal;
  const crossing: number[] = [];
  const seg: number[] = [];
  const s = [0, 0, 0];
  for (let i = 0; i < tris.length; i++) {
    const t = tris[i];
    let pos = 0;
    for (let k = 0; k < 3; k++) {
      const v = 3 * I[3 * t + k];
      s[k] = nx * P[v] + ny * P[v + 1] + nz * P[v + 2] - plane.offset;
      if (s[k] > 0) pos++;
    }
    if (pos === 0 || pos === 3) continue;
    let n = 0;
    for (let e = 0; e < 3 && n < 2; e++) {
      const a = e, b = (e + 1) % 3;
      if (s[a] > 0 === s[b] > 0) continue;
      const va = 3 * I[3 * t + a], vb = 3 * I[3 * t + b];
      const f = s[a] / (s[a] - s[b]);
      seg.push(P[va] + f * (P[vb] - P[va]), P[va + 1] + f * (P[vb + 1] - P[va + 1]), P[va + 2] + f * (P[vb + 2] - P[va + 2]));
      n++;
    }
    if (n < 2) {
      seg.length -= 3 * n;
      continue;
    }
    scratch.slot[t] = crossing.length;
    crossing.push(t);
  }
  if (crossing.length === 0) return null;
  const parent = new Int32Array(crossing.length);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const links = new Uint8Array(crossing.length);
  for (let i = 0; i < crossing.length; i++) {
    const t = crossing[i];
    for (let e = 0; e < 3; e++) {
      const u = topo.triNbr[3 * t + e];
      if (u < 0) continue;
      const j = scratch.slot[u];
      if (j < 0 || crossing[j] !== u) continue;
      links[i]++;
      const a = find(parent, i), b = find(parent, j);
      if (a !== b) parent[a] = b;
    }
  }
  const length = new Map<number, number>();
  const center = new Map<number, Vec3>();
  const closest = new Map<number, number>();
  const open = new Set<number>();
  for (let i = 0; i < crossing.length; i++) {
    const r = find(parent, i);
    if (links[i] < 2) open.add(r);
    const o = 6 * i;
    const len = Math.hypot(seg[o + 3] - seg[o], seg[o + 4] - seg[o + 1], seg[o + 5] - seg[o + 2]);
    const mid: Vec3 = [(seg[o] + seg[o + 3]) / 2, (seg[o + 1] + seg[o + 4]) / 2, (seg[o + 2] + seg[o + 5]) / 2];
    length.set(r, (length.get(r) ?? 0) + len);
    const c = center.get(r) ?? [0, 0, 0];
    for (let k = 0; k < 3; k++) c[k] += len * mid[k];
    center.set(r, c);
    const d = (mid[0] - near[0]) ** 2 + (mid[1] - near[1]) ** 2 + (mid[2] - near[2]) ** 2;
    if (d < (closest.get(r) ?? Infinity)) closest.set(r, d);
  }
  for (const t of crossing) scratch.slot[t] = -1;
  let best = -1;
  for (const [r, d] of closest) if (best < 0 || d < closest.get(best)! || (d === closest.get(best)! && r < best)) best = r;
  const perimeter = length.get(best)!;
  const c = center.get(best)!;
  return { perimeter, center: perimeter > 0 ? [c[0] / perimeter, c[1] / perimeter, c[2] / perimeter] : c, closed: !open.has(best) };
}
