/**
 * @file src/engine/repair/meshShells.ts
 * @description Cáscaras (componentes conexos por aristas de dos caras), bucles de borde, volumen con
 * signo por cáscara y qué cáscaras contienen a cada una (caja contenida y varios puntos por rayos). Con eso
 * `shellOrientation.ts` decide cuáles dar vuelta. Base del diagnóstico y de la reparación de mallas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { boxInside, pointInsideShell } from '../shellNesting';
import { heFrom, heTo, type EdgeTable } from './meshTopology';

/** Más cáscaras que esto no se prueban por anidamiento (costo cuadrático): se suponen exteriores. */
const MAX_NESTING_SHELLS = 64;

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

/** Puntos de prueba por cáscara: centros de triángulos repartidos por toda ella. */
const NESTING_PROBES = 8;

/** Caja de una cáscara. */
export interface ShellBoxes {
  min: number[];
  max: number[];
}

/**
 * Qué cáscaras cerradas contienen a cada cáscara cerrada (`containers[s]`, índices), y la caja de cada cáscara
 * (también de las abiertas). Con menos de dos o más de `MAX_NESTING_SHELLS` cáscaras no se prueba ninguna: todas
 * quedan sin contenedor.
 *
 * Una cáscara está dentro de otra solo si su caja cabe en la de la otra Y los `NESTING_PROBES` centros de
 * triángulo repartidos por ella dan «dentro» todos (cada uno por mayoría de tres rayos oblicuos,
 * `pointInsideShell`, el mismo criterio que usan Dividir y Separar). Dos partes cerradas que se cruzan no
 * se toman por cavidad una de la otra aunque un punto de una caiga dentro de la otra. Los puntos se toman
 * por posición en la lista de triángulos de la cáscara, así que cuáles salen depende del orden; lo que no
 * depende de él es el resultado mientras la cáscara esté entera dentro (los ocho dan «dentro») o asome lo
 * bastante como para que algún punto caiga fuera. Una cáscara que apenas asoma puede dar distinto según el
 * orden. Una cavidad real cumple las dos condiciones por construcción: su caja siempre cabe en la de quien
 * la encierra, y la mayoría de rayos tolera uno que roce una arista.
 */
export function shellContainers(
  p: ArrayLike<number>,
  tris: ArrayLike<number>,
  shell: Int32Array,
  count: number,
  closedShell: boolean[],
): { containers: number[][]; boxes: ShellBoxes[] } {
  const boxes: ShellBoxes[] = Array.from({ length: count }, () => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }));
  const triCount = new Int32Array(count);
  for (let t = 0; t < shell.length; t++) {
    const s = shell[t];
    if (s < 0) continue;
    triCount[s]++;
    const box = boxes[s];
    for (let c = 0; c < 3; c++) {
      const v = tris[t * 3 + c] * 3;
      for (let k = 0; k < 3; k++) {
        if (p[v + k] < box.min[k]) box.min[k] = p[v + k];
        if (p[v + k] > box.max[k]) box.max[k] = p[v + k];
      }
    }
  }
  const none = { containers: Array.from({ length: count }, () => [] as number[]), boxes };
  if (count < 2 || count > MAX_NESTING_SHELLS) return none;
  const candidates = Array.from({ length: count }, (_, s) =>
    closedShell[s] ? boxes.flatMap((box, o) => (o !== s && closedShell[o] && boxInside(boxes[s], box) ? [o] : [])) : [],
  );
  if (candidates.every((c) => c.length === 0)) return none;
  // Índices de los triángulos de las cáscaras que tienen candidatas (para repartir sus puntos) y vértices de los
  // de las cáscaras que son candidatas a contener a otra (para los rayos); las demás no se arman.
  const probed = candidates.map((c) => c.length > 0);
  const container = new Array<boolean>(count).fill(false);
  for (const c of candidates) for (const o of c) container[o] = true;
  const triIds = Array.from({ length: count }, (_, s) => new Int32Array(probed[s] ? triCount[s] : 0));
  const shellTris = Array.from({ length: count }, (_, s) => new Uint32Array(container[s] ? triCount[s] * 3 : 0));
  const fill = new Int32Array(count);
  for (let t = 0; t < shell.length; t++) {
    const s = shell[t];
    if (s < 0 || !(probed[s] || container[s])) continue;
    const i = fill[s]++;
    if (probed[s]) triIds[s][i] = t;
    if (container[s]) {
      const out = shellTris[s];
      out[i * 3] = tris[t * 3];
      out[i * 3 + 1] = tris[t * 3 + 1];
      out[i * 3 + 2] = tris[t * 3 + 2];
    }
  }
  const containers: number[][] = [];
  for (let s = 0; s < count; s++) {
    let left = candidates[s];
    const ids = triIds[s];
    for (let k = 0; k < NESTING_PROBES && left.length > 0 && ids.length > 0; k++) {
      const t = ids[Math.floor(((k + 0.5) * ids.length) / NESTING_PROBES)];
      const a = tris[t * 3] * 3;
      const b = tris[t * 3 + 1] * 3;
      const c = tris[t * 3 + 2] * 3;
      const probe = [0, 1, 2].map((q) => (p[a + q] + p[b + q] + p[c + q]) / 3);
      left = left.filter((o) => pointInsideShell(p, 3, shellTris[o], probe));
    }
    containers.push(left);
  }
  return { containers, boxes };
}
