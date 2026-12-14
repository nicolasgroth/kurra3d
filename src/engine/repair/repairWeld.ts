/**
 * @file src/engine/repair/repairWeld.ts
 * @description Soldadura de Reparar en dos tiempos. Primero todos los vértices se funden si coinciden a `CLOSURE_WELD_MM`
 * (0,000001 mm, la del diagnóstico): así una arista corta pero válida no se colapsa. Después, solo los vértices que quedaron
 * en un borde abierto (arista de una sola cara, sin contar los triángulos colapsados) se funden entre sí con la soldadura
 * según el tamaño del modelo, que es donde sirve: cerrar grietas. Esa soldadura gruesa es por distancia real (dos vértices a
 * no más de la tolerancia se funden, y en cadena: union-find), no por redondeo a una cuadrícula, que separaría dos vértices
 * muy cercanos que caen en celdas distintas. Un `weldMm` explícito se aplica tal cual a todos, por cuadrícula.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { buildEdgeTable, CLOSURE_WELD_MM, weldGrid, type WeldMap } from './meshTopology';

/**
 * Vértices únicos de `positions`/`indices` para Reparar. `boundaryWeldMm`: soldadura de los vértices de borde abierto
 * (`autoWeldMm`); `explicitWeldMm`: si se da, una sola soldadura de todos los vértices a esa tolerancia.
 */
export function repairWeld(positions: ArrayLike<number>, indices: ArrayLike<number>, boundaryWeldMm: number, explicitWeldMm?: number): WeldMap {
  if (explicitWeldMm !== undefined) return weldGrid(positions, explicitWeldMm);
  const fine = weldGrid(positions, CLOSURE_WELD_MM);
  if (boundaryWeldMm <= CLOSURE_WELD_MM) return fine;
  const nT = Math.floor(indices.length / 3);
  const tris = new Uint32Array(nT * 3);
  for (let i = 0; i < nT * 3; i++) tris[i] = fine.canon[indices[i]];
  const skip = new Uint8Array(nT);
  for (let t = 0; t < nT; t++) {
    const [a, b, c] = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]];
    if (a === b || b === c || a === c) skip[t] = 1;
  }
  const edges = buildEdgeTable(tris, skip);
  const onBoundary = new Uint8Array(fine.unique);
  let boundary = 0;
  for (let e = 0; e < edges.numEdges; e++) {
    if (edges.count[e] !== 1) continue;
    for (const v of [edges.lo[e], edges.hi[e]]) {
      if (onBoundary[v]) continue;
      onBoundary[v] = 1;
      boundary++;
    }
  }
  if (boundary === 0) return fine;
  // Soldadura gruesa solo entre los vértices de borde abierto.
  const list: number[] = [];
  const sub = new Float64Array(boundary * 3);
  for (let u = 0; u < fine.unique; u++) {
    if (!onBoundary[u]) continue;
    for (let k = 0; k < 3; k++) sub[list.length * 3 + k] = positions[fine.first[u] * 3 + k];
    list.push(u);
  }
  const root = weldByDistance(sub, boundaryWeldMm);
  const target = new Int32Array(fine.unique);
  for (let u = 0; u < fine.unique; u++) target[u] = u;
  list.forEach((u, i) => (target[u] = list[root[i]]));
  // Numeración compacta en el orden de la soldadura fina; la posición es la del primer vértice de cada grupo.
  const id = new Int32Array(fine.unique).fill(-1);
  const first: number[] = [];
  for (let u = 0; u < fine.unique; u++) {
    const r = target[u];
    if (id[r] < 0) {
      id[r] = first.length;
      first.push(fine.first[r]);
    }
  }
  const canon = new Uint32Array(fine.canon.length);
  for (let v = 0; v < canon.length; v++) canon[v] = id[target[fine.canon[v]]];
  return { canon, first: Uint32Array.from(first), unique: first.length };
}

/**
 * Grupos de puntos a no más de `tol` (distancia euclídea), unidos en cadena: `root[i]` es el menor índice de su grupo.
 * Celdas de lado `tol`; cada punto se compara con los de sus 27 celdas vecinas. Lineal en la práctica (pocos puntos por celda).
 */
function weldByDistance(p: Float64Array, tol: number): Int32Array {
  const n = p.length / 3;
  const root = new Int32Array(n);
  for (let i = 0; i < n; i++) root[i] = i;
  const find = (x: number): number => {
    while (root[x] !== x) {
      root[x] = root[root[x]];
      x = root[x];
    }
    return x;
  };
  const cell = new Int32Array(n * 3);
  const cells = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) cell[i * 3 + k] = Math.floor(p[i * 3 + k] / tol);
    const key = `${cell[i * 3]},${cell[i * 3 + 1]},${cell[i * 3 + 2]}`;
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  }
  const tol2 = tol * tol;
  for (let i = 0; i < n; i++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const near = cells.get(`${cell[i * 3] + dx},${cell[i * 3 + 1] + dy},${cell[i * 3 + 2] + dz}`);
          if (!near) continue;
          for (const j of near) {
            if (j >= i) continue;
            const d2 = (p[i * 3] - p[j * 3]) ** 2 + (p[i * 3 + 1] - p[j * 3 + 1]) ** 2 + (p[i * 3 + 2] - p[j * 3 + 2]) ** 2;
            if (d2 > tol2) continue;
            const a = find(i);
            const b = find(j);
            if (a !== b) root[Math.max(a, b)] = Math.min(a, b);
          }
        }
      }
    }
  }
  for (let i = 0; i < n; i++) root[i] = find(i);
  return root;
}
