/**
 * @file src/engine/repair/meshShells.ts
 * @description Cáscaras (componentes conexos por aristas de dos caras), bucles de borde, volumen con
 * signo por cáscara (qué cáscara contiene a cuál está en `shellContainers.ts`). Base del diagnóstico y de la
 * reparación de mallas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { heFrom, heTo, type EdgeTable } from './meshTopology';

/** Etiqueta cada triángulo con su cáscara; `-1` para los triángulos saltados. */
export function labelShells(tris: ArrayLike<number>, edges: EdgeTable, skip?: Uint8Array): { shell: Int32Array; count: number } {
  const nT = Math.floor(tris.length / 3);
  const parent = new Int32Array(nT);
  for (let i = 0; i < nT; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (let e = 0; e < edges.numEdges; e++) {
    if (edges.count[e] !== 2) continue;
    const a = find((edges.he0[e] / 3) | 0);
    const b = find((edges.he1[e] / 3) | 0);
    if (a !== b) parent[a < b ? b : a] = a < b ? a : b;
  }
  const shell = new Int32Array(nT).fill(-1);
  const ids = new Map<number, number>();
  for (let t = 0; t < nT; t++) {
    if (skip?.[t]) continue;
    const r = find(t);
    let id = ids.get(r);
    if (id === undefined) ids.set(r, (id = ids.size));
    shell[t] = id;
  }
  return { shell, count: ids.size };
}

/** Bucle de borde: vértices en el sentido de sus semi-aristas; `closed` si el recorrido volvió al inicio. */
export interface BoundaryLoop {
  vertices: number[];
  /** Triángulo vecino de la primera arista (para heredar color). */
  triangle: number;
  closed: boolean;
}

/** Recorre las aristas de una sola cara y arma los bucles de borde. */
export function boundaryLoops(tris: ArrayLike<number>, edges: EdgeTable): BoundaryLoop[] {
  const out = new Map<number, number[]>();
  const boundary: number[] = [];
  for (let e = 0; e < edges.numEdges; e++) {
    if (edges.count[e] !== 1) continue;
    const h = edges.he0[e];
    boundary.push(h);
    const a = heFrom(tris, h);
    let list = out.get(a);
    if (!list) out.set(a, (list = []));
    list.push(h);
  }
  const used = new Set<number>();
  const loops: BoundaryLoop[] = [];
  for (const h0 of boundary) {
    if (used.has(h0)) continue;
    used.add(h0);
    const start = heFrom(tris, h0);
    const vertices = [start];
    let cur = heTo(tris, h0);
    let closed = true;
    while (cur !== start) {
      const next = out.get(cur)?.find((h) => !used.has(h));
      if (next === undefined) {
        closed = false;
        break;
      }
      used.add(next);
      vertices.push(cur);
      cur = heTo(tris, next);
    }
    loops.push({ vertices, triangle: (h0 / 3) | 0, closed });
  }
  return loops;
}

/** Volumen con signo (mm³) de cada cáscara. */
export function shellVolumes(p: ArrayLike<number>, tris: ArrayLike<number>, shell: Int32Array, count: number): Float64Array {
  const vol = new Float64Array(count);
  for (let t = 0; t < shell.length; t++) {
    const s = shell[t];
    if (s < 0) continue;
    const a = tris[t * 3] * 3;
    const b = tris[t * 3 + 1] * 3;
    const c = tris[t * 3 + 2] * 3;
    vol[s] += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return vol;
}
