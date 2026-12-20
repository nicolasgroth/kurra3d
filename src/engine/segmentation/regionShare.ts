/**
 * @file src/engine/segmentation/regionShare.ts
 * @description Porcentaje del modelo que ocupa cada región detectada. Si todas las regiones son
 * cuerpos cerrados (cada arista, con vértices soldados, la comparten exactamente dos triángulos de la
 * región) se mide por volumen; si alguna no lo es, todas por área de superficie. Nunca por cantidad de
 * triángulos: así la cifra no cambia al subdividir la malla. Se redondea a dos decimales por mayor
 * resto, de modo que la suma da exactamente 100.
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

/** Volumen encerrado por los triángulos de la región (valor absoluto del volumen con signo). */
function regionVolume(mesh: MeshData, tris: readonly number[]): number {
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
  return Math.abs(v / 6);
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

/** Porcentaje de cada región por volumen (todas cerradas) o por área (alguna abierta). */
export function regionShares(mesh: MeshData, graph: TriangleGraphData, regions: ReadonlyArray<readonly number[]>): RegionShares {
  const closed = regions.length > 0 && regions.every((tris) => isClosedRegion(mesh, graph, tris));
  if (closed) {
    const volumes = regions.map((tris) => regionVolume(mesh, tris));
    if (volumes.every((v) => v > 0)) return { percents: roundToHundred(volumes), basis: 'volume' };
  }
  return { percents: roundToHundred(regions.map((tris) => regionArea(graph, tris))), basis: 'area' };
}
