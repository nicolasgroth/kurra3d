/**
 * @file src/engine/zones/zonePersistence.ts
 * @description Ramas de una distancia geodésica por persistencia: se recorren los vértices de más lejos a más cerca
 * de la raíz uniendo conjuntos (regla del más viejo). Cada componente nace en un extremo; cuando dos se tocan, la
 * más joven muere y, si vivió al menos `threshold` (persistencia), su tramo es una hoja: una rama de la figura
 * (cabeza, brazo, pierna). Una fusión así también cierra el tramo de la sobreviviente, que sigue como tronco. Lo
 * que no es hoja es el núcleo. Devuelve la hoja de cada vértice (−1 = núcleo) con su punta y su persistencia.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { orderByKey } from './zoneSort';
import type { ZoneTopology } from './zoneTopology';

export interface PersistenceLeaf {
  /** Vértice donde nació (el más lejano de la raíz en su tramo). */
  tip: number;
  birth: number;
  death: number;
}

export interface PersistenceResult {
  /** Hoja de cada vértice (índice en `leaves`) o −1 (núcleo o fuera del conjunto). */
  leafOfVertex: Int32Array;
  leaves: PersistenceLeaf[];
}

function find(parent: Int32Array, x: number): number {
  let r = x;
  while (parent[r] !== r) r = parent[r];
  while (parent[x] !== r) {
    const next = parent[x];
    parent[x] = r;
    x = next;
  }
  return r;
}

/** Ramas de `dist` sobre los vértices `vertices` (con distancia finita) con persistencia mínima `threshold` (mm). */
export function persistenceLeaves(topo: ZoneTopology, dist: Float64Array, vertices: ArrayLike<number>, threshold: number): PersistenceResult {
  const V = topo.vertexCount;
  const { indices: I, vtStart, vtTri } = topo;
  // De mayor a menor distancia; empate, el vértice menor (orden sin comparador: son cientos de miles).
  const finite = Uint32Array.from(Array.prototype.filter.call(vertices, (v: number) => Number.isFinite(dist[v])) as number[]).sort();
  const keys = new Float64Array(finite.length);
  for (let i = 0; i < finite.length; i++) keys[i] = dist[finite[i]];
  const order = orderByKey(keys, true);
  for (let k = 0; k < order.length; k++) order[k] = finite[order[k]];

  const uf = new Int32Array(V).fill(-1);
  const compBirth = new Float64Array(V);
  const compBranch = new Int32Array(V);
  const vb = new Int32Array(V).fill(-1);
  const birth: number[] = [];
  const tip: number[] = [];
  const leaf: boolean[] = [];
  const death: number[] = [];
  const absorb: number[] = [];
  const newBranch = (b: number, t: number, isLeaf: boolean) => {
    birth.push(b);
    tip.push(t);
    leaf.push(isLeaf);
    death.push(NaN);
    absorb.push(-1);
    return birth.length - 1;
  };

  const roots: number[] = [];
  for (const v of order) {
    uf[v] = v;
    roots.length = 0;
    for (let k = vtStart[v]; k < vtStart[v + 1]; k++) {
      const t = 3 * vtTri[k];
      for (let e = 0; e < 3; e++) {
        const u = I[t + e];
        if (u === v || uf[u] < 0) continue;
        const r = find(uf, u);
        if (r !== v && !roots.includes(r)) roots.push(r);
      }
    }
    if (roots.length === 0) {
      compBirth[v] = dist[v];
      compBranch[v] = newBranch(dist[v], v, true);
      vb[v] = compBranch[v];
      continue;
    }
    roots.sort((a, b) => compBirth[b] - compBirth[a] || a - b);
    const survivor = roots[0];
    let significant = false;
    for (let i = 1; i < roots.length; i++) {
      const r = roots[i];
      if (compBirth[r] - dist[v] >= threshold) {
        significant = true;
        death[compBranch[r]] = dist[v];
      } else {
        absorb[compBranch[r]] = compBranch[survivor];
      }
    }
    let branch = compBranch[survivor];
    if (significant) {
      death[branch] = dist[v];
      branch = newBranch(compBirth[survivor], tip[branch], false);
    }
    for (const r of roots) uf[r] = v;
    compBirth[v] = compBirth[survivor];
    compBranch[v] = branch;
    vb[v] = branch;
  }

  const resolve = (b: number) => {
    while (absorb[b] >= 0) b = absorb[b];
    return b;
  };
  const leafIndex = new Map<number, number>();
  const leaves: PersistenceLeaf[] = [];
  const leafOfVertex = new Int32Array(V).fill(-1);
  for (const v of order) {
    const b = resolve(vb[v]);
    // Una hoja que nunca se fundió con otra significativa llega hasta la raíz: es el núcleo.
    if (!leaf[b] || Number.isNaN(death[b])) continue;
    let index = leafIndex.get(b);
    if (index === undefined) {
      index = leaves.length;
      leafIndex.set(b, index);
      leaves.push({ tip: tip[b], birth: birth[b], death: death[b] });
    }
    leafOfVertex[v] = index;
  }
  return { leafOfVertex, leaves };
}
