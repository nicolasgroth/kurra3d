/**
 * @file src/engine/segmentation/regionShare.ts
 * @description Porcentaje del modelo que ocupa cada región detectada. Si todas las regiones son
 * cuerpos cerrados (cada arista, con vértices soldados, la comparten exactamente dos triángulos de la
 * región) se mide por volumen con signo: una región con volumen negativo es la pared de una cavidad
 * interior, se descuenta del cuerpo que la encierra y queda con 0 %. Si alguna región no es cerrada, si
 * una cavidad no tiene cuerpo que la encierre o si algún cuerpo queda con volumen ≤ 0, todas se miden
 * por área de superficie. Nunca por cantidad de triángulos: así la cifra no cambia al subdividir la
 * malla. Se redondea a dos decimales por mayor resto, de modo que la suma da exactamente 100 (salvo
 * que el área total sea 0: entonces todas quedan en 0).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData, StructurePercentBasis } from '../../types/kura';
import type { TriangleGraphData } from './adjacency';
import { undirectedEdgeKey } from './geometryUtils';

export interface RegionShares {
  /** Porcentaje de cada región (mismo orden que la entrada), a dos decimales; suman 100. */
  percents: number[];
  /** Medida usada para todas las regiones. */
  basis: StructurePercentBasis;
}

/** Verdadero si cada arista (soldada) de la región la comparten exactamente dos de sus triángulos. */
function isClosedRegion(mesh: MeshData, graph: TriangleGraphData, tris: readonly number[]): boolean {
  if (tris.length < 4) return false;
  const uses = new Map<number, number>();
  for (const t of tris) {
    const a = graph.weldedIds[mesh.indices[t * 3]];
    const b = graph.weldedIds[mesh.indices[t * 3 + 1]];
    const c = graph.weldedIds[mesh.indices[t * 3 + 2]];
    for (const [u, v] of [[a, b], [b, c], [c, a]] as const) {
      if (u === v) continue;
      const key = undirectedEdgeKey(u, v);
      uses.set(key, (uses.get(key) ?? 0) + 1);
    }
  }
  for (const n of uses.values()) if (n !== 2) return false;
  return uses.size > 0;
}

/** Volumen con signo de los triángulos de la región: positivo con las caras hacia afuera (cuerpo), negativo en la pared de una cavidad. */
function signedRegionVolume(mesh: MeshData, tris: readonly number[]): number {
  const p = mesh.positions;
  let v = 0;
  for (const t of tris) {
    const a = mesh.indices[t * 3] * 3;
    const b = mesh.indices[t * 3 + 1] * 3;
    const c = mesh.indices[t * 3 + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
      - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

type Box = [number, number, number, number, number, number];

function regionBox(mesh: MeshData, tris: readonly number[]): Box {
  const b: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const t of tris) {
    for (let k = 0; k < 3; k++) {
      const v = mesh.indices[t * 3 + k] * 3;
      for (let d = 0; d < 3; d++) {
        const x = mesh.positions[v + d];
        if (x < b[d]) b[d] = x;
        if (x > b[d + 3]) b[d + 3] = x;
      }
    }
  }
  return b;
}

const boxContains = (outer: Box, inner: Box) =>
  outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] <= inner[2] && outer[3] >= inner[3] && outer[4] >= inner[4] && outer[5] >= inner[5];

/** Dirección del rayo de paridad: oblicua para no rozar aristas ni caras alineadas a los ejes. */
const RAY: readonly [number, number, number] = (() => {
  const d = [0.5773, 0.6123, 0.5401];
  const n = Math.hypot(d[0], d[1], d[2]);
  return [d[0] / n, d[1] / n, d[2] / n] as const;
})();

/** Prueba de paridad: el punto está dentro de los triángulos (cerrados) de la región si el rayo los cruza un número impar de veces. */
function regionContainsPoint(mesh: MeshData, tris: readonly number[], px: number, py: number, pz: number): boolean {
  const p = mesh.positions;
  const [dx, dy, dz] = RAY;
  let hits = 0;
  for (const t of tris) {
    const a = mesh.indices[t * 3] * 3;
    const b = mesh.indices[t * 3 + 1] * 3;
    const c = mesh.indices[t * 3 + 2] * 3;
    // Möller–Trumbore
    const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
    const e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
    const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const sx = px - p[a], sy = py - p[a + 1], sz = pz - p[a + 2];
    const u = (sx * hx + sy * hy + sz * hz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) * inv > 1e-9) hits++;
  }
  return hits % 2 === 1;
}

/**
 * Pesos por volumen: cada cavidad (volumen negativo) se descuenta del cuerpo más chico cuya caja
 * contiene la suya y que contiene un vértice de la cavidad; la cavidad pesa 0. `null` si una cavidad
 * no tiene cuerpo que la encierre o si algún cuerpo queda con peso ≤ 0.
 */
function volumeWeights(mesh: MeshData, regions: ReadonlyArray<readonly number[]>): number[] | null {
  const signed = regions.map((tris) => signedRegionVolume(mesh, tris));
  const weights = signed.map((v) => Math.max(0, v));
  const boxes = regions.map((tris) => regionBox(mesh, tris));
  for (let i = 0; i < regions.length; i++) {
    if (signed[i] >= 0) continue;
    const probe = mesh.indices[regions[i][0] * 3] * 3;
    const [px, py, pz] = [mesh.positions[probe], mesh.positions[probe + 1], mesh.positions[probe + 2]];
    let host = -1;
    for (let j = 0; j < regions.length; j++) {
      if (signed[j] <= 0 || !boxContains(boxes[j], boxes[i])) continue;
      if (host >= 0 && signed[j] >= signed[host]) continue;
      if (regionContainsPoint(mesh, regions[j], px, py, pz)) host = j;
    }
    if (host < 0) return null;
    weights[host] += signed[i];
  }
  return weights.every((w, i) => signed[i] < 0 || w > 0) ? weights : null;
}

function regionArea(graph: TriangleGraphData, tris: readonly number[]): number {
  let a = 0;
  for (const t of tris) a += graph.areas[t];
  return a;
}

/** Redondea a dos decimales repartiendo el resto (mayor resto) para que la suma sea exactamente 100. */
function roundToHundred(weights: number[]): number[] {
  const total = weights.reduce((s, w) => s + w, 0);
  if (!(total > 0)) return weights.map(() => 0);
  const raw = weights.map((w) => (w / total) * 10000);
  const floors = raw.map(Math.floor);
  let left = 10000 - floors.reduce((s, f) => s + f, 0);
  const order = raw.map((r, i) => [r - floors[i], i] as const).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (let k = 0; left > 0 && k < order.length; k++, left--) floors[order[k][1]]++;
  return floors.map((f) => f / 100);
}

/**
 * Porcentaje de cada región por volumen (todas cerradas, cavidades descontadas de su cuerpo) o por
 * área (alguna abierta o sin cuerpo que encierre una cavidad). Con área total 0 todas quedan en 0 y la
 * suma no es 100.
 */
export function regionShares(mesh: MeshData, graph: TriangleGraphData, regions: ReadonlyArray<readonly number[]>): RegionShares {
  const closed = regions.length > 0 && regions.every((tris) => isClosedRegion(mesh, graph, tris));
  if (closed) {
    const weights = volumeWeights(mesh, regions);
    if (weights) return { percents: roundToHundred(weights), basis: 'volume' };
  }
  return { percents: roundToHundred(regions.map((tris) => regionArea(graph, tris))), basis: 'area' };
}
