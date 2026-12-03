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

/** Memoria reutilizable entre secciones de la misma malla (evita pedir arreglos en cada sección). */
export class SectionScratch {
  readonly slot: Int32Array;
  crossing = new Int32Array(1024);
  seg = new Float64Array(6 * 1024);
  parent = new Int32Array(1024);
  links = new Uint8Array(1024);
  /**
   * Copia contigua de los vértices de la última franja medida (9 números por triángulo): las secciones seguidas sobre
   * la misma franja (las inclinaciones de un nivel) la recorren en orden en vez de saltar por toda la malla.
   */
  private bandOf: ArrayLike<number> | null = null;
  bandPos = new Float64Array(9 * 1024);
  constructor(topo: ZoneTopology) {
    this.slot = new Int32Array(topo.triangleCount).fill(-1);
  }

  /** Posiciones de los vértices de `tris`, copiadas solo si cambió la franja. */
  band(topo: ZoneTopology, tris: ArrayLike<number>): Float64Array {
    if (this.bandOf === tris) return this.bandPos;
    if (this.bandPos.length < 9 * tris.length) this.bandPos = new Float64Array(9 * Math.max(tris.length, 2 * (this.bandPos.length / 9)));
    const P = topo.positions;
    const I = topo.indices;
    const out = this.bandPos;
    for (let i = 0, o = 0; i < tris.length; i++) {
      const t = tris[i];
      for (let k = 0; k < 3; k++) {
        const v = 3 * I[3 * t + k];
        out[o++] = P[v];
        out[o++] = P[v + 1];
        out[o++] = P[v + 2];
      }
    }
    this.bandOf = tris;
    return out;
  }

  /** Asegura lugar para `n` triángulos cortados. */
  reserve(n: number): void {
    if (n <= this.crossing.length) return;
    const size = Math.max(n, 2 * this.crossing.length);
    const crossing = new Int32Array(size);
    crossing.set(this.crossing);
    const seg = new Float64Array(6 * size);
    seg.set(this.seg);
    this.crossing = crossing;
    this.seg = seg;
    this.parent = new Int32Array(size);
    this.links = new Uint8Array(size);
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
 * o `null` si el plano no corta ninguno. `scratch` guarda los vértices de `tris` mientras se le pase el mismo arreglo:
 * no hay que modificarlo entre llamadas (se pasa uno nuevo, por ejemplo otro `subarray`, para otra franja).
 */
export function planeSection(topo: ZoneTopology, tris: ArrayLike<number>, plane: Plane, near: Vec3, scratch: SectionScratch): PlaneSection | null {
  const B = scratch.band(topo, tris);
  const [nx, ny, nz] = plane.normal;
  const off = plane.offset;
  let count = 0;
  for (let i = 0; i < tris.length; i++) {
    const a = 9 * i, b = a + 3, c = a + 6;
    const sa = nx * B[a] + ny * B[a + 1] + nz * B[a + 2] - off;
    const sb = nx * B[b] + ny * B[b + 1] + nz * B[b + 2] - off;
    const sc = nx * B[c] + ny * B[c + 1] + nz * B[c + 2] - off;
    const pa = sa > 0, pb = sb > 0, pc = sc > 0;
    if (pa === pb && pb === pc) continue;
    scratch.reserve(count + 1);
    const seg = scratch.seg;
    let o = 6 * count;
    // Los dos lados que cambian de signo, en orden (a-b, b-c, c-a).
    if (pa !== pb) {
      const f = sa / (sa - sb);
      seg[o++] = B[a] + f * (B[b] - B[a]); seg[o++] = B[a + 1] + f * (B[b + 1] - B[a + 1]); seg[o++] = B[a + 2] + f * (B[b + 2] - B[a + 2]);
    }
    if (pb !== pc) {
      const f = sb / (sb - sc);
      seg[o++] = B[b] + f * (B[c] - B[b]); seg[o++] = B[b + 1] + f * (B[c + 1] - B[b + 1]); seg[o++] = B[b + 2] + f * (B[c + 2] - B[b + 2]);
    }
    if (pc !== pa) {
      const f = sc / (sc - sa);
      seg[o++] = B[c] + f * (B[a] - B[c]); seg[o++] = B[c + 1] + f * (B[a + 1] - B[c + 1]); seg[o++] = B[c + 2] + f * (B[a + 2] - B[c + 2]);
    }
    const t = tris[i];
    scratch.slot[t] = count;
    scratch.crossing[count++] = t;
  }
  if (count === 0) return null;
  const { crossing, seg, parent, links } = scratch;
  for (let i = 0; i < count; i++) {
    parent[i] = i;
    links[i] = 0;
  }
  for (let i = 0; i < count; i++) {
    const t = crossing[i];
    for (let e = 0; e < 3; e++) {
      const u = topo.triNbr[3 * t + e];
      if (u < 0) continue;
      const j = scratch.slot[u];
      if (j < 0 || j >= count || crossing[j] !== u) continue;
      links[i]++;
      const ra = find(parent, i), rb = find(parent, j);
      if (ra !== rb) parent[ra] = rb;
    }
  }
  // Por raíz: largo, centro ponderado, distancia mínima a `near` y si quedó abierto.
  const stats = new Map<number, { len: number; cx: number; cy: number; cz: number; near: number; open: boolean }>();
  for (let i = 0; i < count; i++) {
    const r = find(parent, i);
    const o = 6 * i;
    const len = Math.hypot(seg[o + 3] - seg[o], seg[o + 4] - seg[o + 1], seg[o + 5] - seg[o + 2]);
    const mx = (seg[o] + seg[o + 3]) / 2, my = (seg[o + 1] + seg[o + 4]) / 2, mz = (seg[o + 2] + seg[o + 5]) / 2;
    let st = stats.get(r);
    if (!st) {
      st = { len: 0, cx: 0, cy: 0, cz: 0, near: Infinity, open: false };
      stats.set(r, st);
    }
    st.len += len;
    st.cx += len * mx;
    st.cy += len * my;
    st.cz += len * mz;
    const d = (mx - near[0]) ** 2 + (my - near[1]) ** 2 + (mz - near[2]) ** 2;
    if (d < st.near) st.near = d;
    if (links[i] < 2) st.open = true;
  }
  for (let i = 0; i < count; i++) scratch.slot[crossing[i]] = -1;
  let best: { len: number; cx: number; cy: number; cz: number; near: number; open: boolean } | null = null;
  let bestRoot = -1;
  for (const [r, st] of stats) {
    if (!best || st.near < best.near || (st.near === best.near && r < bestRoot)) {
      best = st;
      bestRoot = r;
    }
  }
  const b = best!;
  const center: Vec3 = b.len > 0 ? [b.cx / b.len, b.cy / b.len, b.cz / b.len] : [b.cx, b.cy, b.cz];
  return { perimeter: b.len, center, closed: !b.open };
}
