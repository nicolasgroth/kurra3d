/**
 * @file src/engine/zones/zoneTopology.ts
 * @description Topología de la malla para «Dividir por zonas», calculada una vez por detección: vértices soldados
 * (`weldVertices`, 1e-4 mm), triángulos incidentes a cada vértice (CSR), vecino de cada triángulo por arista, área y
 * centroide de cada triángulo, cuerpos sueltos (cáscaras) y aristas abiertas o no manifold. Todo en arreglos tipados
 * para que modelos de millones de triángulos quepan en pocos segundos. Las zonas se calculan sobre los triángulos
 * soldados; `toOriginalLabels` las lleva a los triángulos de la malla de entrada (los degenerados que la soldadura
 * descarta toman la zona de un vecino por vértice).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { weldVertices } from '../manifoldKernel';

/** Tolerancia de soldadura de vértices (mm), la misma de la exploración y de la detección por costuras. */
export const ZONE_WELD_MM = 1e-4;

export interface ZoneTopology {
  positions: Float32Array;
  indices: Uint32Array;
  /** Triángulo de la malla de entrada de cada triángulo soldado. */
  triangleSource: Uint32Array;
  /** Índices de la malla de entrada (para los triángulos degenerados). */
  originalIndices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
  /** Triángulos incidentes a cada vértice: `vtTri[vtStart[v] .. vtStart[v + 1])`. */
  vtStart: Int32Array;
  vtTri: Int32Array;
  /** Vecino por cada arista (`3t + e`, arista de `e` a `e + 1`); −1 si la arista es abierta. */
  triNbr: Int32Array;
  triArea: Float64Array;
  triCentroid: Float64Array;
  totalArea: number;
  /** Cuerpo suelto (componente conexa por aristas) de cada triángulo. */
  shellOfTri: Int32Array;
  shellCount: number;
  openEdges: number;
  nonManifoldEdges: number;
}

/** Arma la topología de `mesh` (ejes internos; la malla ya en mundo). */
export function buildZoneTopology(mesh: MeshData): ZoneTopology {
  const w = weldVertices(mesh.positions, mesh.indices, ZONE_WELD_MM);
  return topologyOfWelded(w.positions, w.indices, w.triangleSource, mesh.indices);
}

/**
 * Topología de una malla ya soldada (`positions`, `indices`), sin volver a soldar: la usa la copia reducida, cuyos
 * vértices son vértices de la malla completa y deben conservar su número.
 */
export function topologyOfWelded(P: Float32Array, I: Uint32Array, triangleSource: Uint32Array, originalIndices: Uint32Array): ZoneTopology {
  const V = P.length / 3;
  const T = I.length / 3;

  const vtStart = new Int32Array(V + 1);
  for (let k = 0; k < I.length; k++) vtStart[I[k] + 1]++;
  for (let v = 0; v < V; v++) vtStart[v + 1] += vtStart[v];
  const vtTri = new Int32Array(I.length);
  const fill = vtStart.slice(0, V);
  for (let t = 0; t < T; t++) for (let e = 0; e < 3; e++) vtTri[fill[I[3 * t + e]]++] = t;

  const triArea = new Float64Array(T);
  const triCentroid = new Float64Array(3 * T);
  let totalArea = 0;
  for (let t = 0; t < T; t++) {
    const a = 3 * I[3 * t];
    const b = 3 * I[3 * t + 1];
    const c = 3 * I[3 * t + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    triArea[t] = area;
    totalArea += area;
    for (let k = 0; k < 3; k++) triCentroid[3 * t + k] = (P[a + k] + P[b + k] + P[c + k]) / 3;
  }

  // Vecino por arista: el primer otro triángulo incidente a los dos extremos (aristas no manifold: el primero).
  const triNbr = new Int32Array(3 * T).fill(-1);
  let openEdges = 0;
  let nonManifoldEdges = 0;
  for (let t = 0; t < T; t++) {
    for (let e = 0; e < 3; e++) {
      const a = I[3 * t + e];
      const b = I[3 * t + ((e + 1) % 3)];
      let first = -1;
      let count = 1;
      for (let k = vtStart[a]; k < vtStart[a + 1]; k++) {
        const u = vtTri[k];
        if (u === t) continue;
        if (I[3 * u] === b || I[3 * u + 1] === b || I[3 * u + 2] === b) {
          count++;
          if (first < 0) first = u;
        }
      }
      triNbr[3 * t + e] = first;
      // Cada arista se cuenta una vez: desde su triángulo de menor índice.
      if (first < 0) openEdges++;
      else if (count > 2 && t < first) nonManifoldEdges++;
    }
  }

  const shellOfTri = new Int32Array(T).fill(-1);
  const queue = new Int32Array(T);
  let shellCount = 0;
  for (let s = 0; s < T; s++) {
    if (shellOfTri[s] >= 0) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = s;
    shellOfTri[s] = shellCount;
    while (head < tail) {
      const t = queue[head++];
      for (let e = 0; e < 3; e++) {
        const u = triNbr[3 * t + e];
        if (u >= 0 && shellOfTri[u] < 0) {
          shellOfTri[u] = shellCount;
          queue[tail++] = u;
        }
      }
    }
    shellCount++;
  }

  return {
    positions: P, indices: I, triangleSource, originalIndices,
    vertexCount: V, triangleCount: T, vtStart, vtTri, triNbr, triArea, triCentroid, totalArea,
    shellOfTri, shellCount, openEdges, nonManifoldEdges,
  };
}

/**
 * Lleva una etiqueta por triángulo soldado a los triángulos de la malla de entrada. Un triángulo descartado por
 * degenerado toma la etiqueta de un triángulo conservado que comparte un vértice suyo; si no hay, la del anterior.
 */
export function toOriginalLabels(topo: ZoneTopology, labels: Int32Array): Int32Array {
  const n = topo.originalIndices.length / 3;
  const out = new Int32Array(n).fill(-1);
  const byVertex = new Int32Array(maxIndex(topo.originalIndices) + 1).fill(-1);
  for (let t = 0; t < topo.triangleCount; t++) {
    const src = topo.triangleSource[t];
    out[src] = labels[t];
    for (let k = 0; k < 3; k++) byVertex[topo.originalIndices[3 * src + k]] = labels[t];
  }
  let last = labels.length > 0 ? labels[0] : 0;
  for (let t = 0; t < n; t++) {
    if (out[t] >= 0) {
      last = out[t];
      continue;
    }
    let label = -1;
    for (let k = 0; k < 3 && label < 0; k++) label = byVertex[topo.originalIndices[3 * t + k]];
    out[t] = label >= 0 ? label : last;
  }
  return out;
}

/** Mayor índice de vértice (sin `Math.max(...arr)`, que desborda la pila con arreglos grandes). */
function maxIndex(values: Uint32Array): number {
  let max = -1;
  for (let i = 0; i < values.length; i++) if (values[i] > max) max = values[i];
  return max;
}
