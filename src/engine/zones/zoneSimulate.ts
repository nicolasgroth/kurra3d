/**
 * @file src/engine/zones/zoneSimulate.ts
 * @description Corte simulado sobre los triángulos, sin Manifold y en tiempo lineal (diseño, hallazgo 3): la pieza de
 * la zona `piece` con un plano es, del lado del plano donde está la zona (por su centroide de área), la componente
 * conexa de triángulos con más superficie de la zona, sin cruzar el plano, más las componentes del mismo lado que son
 * mayoritariamente suyas. Pureza = superficie de la zona en la pieza / superficie de la pieza; completitud =
 * superficie de la zona que se lleva / superficie de la zona. Las zonas ya separadas en pasos anteriores (`removed`)
 * no cuentan: en la ejecución ya no están en el cuerpo que se corta. La ejecución elige las piezas con la misma regla.
 * `pieceVolume` estima el volumen de esa pieza sin Manifold: con el vértice de cada tetraedro sobre el plano, la tapa
 * del corte no suma (teorema de la divergencia), así que basta la superficie de la pieza.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Plane } from './zoneLinalg';
import type { ZoneTopology } from './zoneTopology';

export interface CutSimulation {
  purity: number;
  completeness: number;
}

/** Simulador con su propia marca por triángulo (se reusa entre simulaciones de la misma malla). */
export class CutSimulator {
  private readonly stamp: Int32Array;
  private mark = 0;

  constructor(private readonly topo: ZoneTopology, private readonly labels: Int32Array) {
    this.stamp = new Int32Array(topo.triangleCount).fill(-1);
  }

  /** Pureza y completitud de cortar la zona `piece` (sus triángulos, `pieceTris`) con `plane`. */
  simulate(piece: number, pieceTris: readonly number[], plane: Plane, removed: Uint8Array | null): CutSimulation {
    const { comps, total } = this.regions(piece, pieceTris, plane, removed, false);
    if (comps.length === 0 || total === 0) return { purity: 0, completeness: 0 };
    let own = 0;
    let area = 0;
    for (const c of chosen(comps)) {
      own += c.own;
      area += c.area;
    }
    return { purity: area > 0 ? own / area : 0, completeness: own / total };
  }

  /**
   * Volumen estimado (mm³) de la pieza de `piece` con `plane`, contando las zonas ya separadas (cota superior de la
   * pieza real cuando alguna ya salió). Sirve para no cortar una pieza que quedaría bajo el umbral de fragmentos.
   */
  pieceVolume(piece: number, pieceTris: readonly number[], plane: Plane): number {
    const { comps } = this.regions(piece, pieceTris, plane, null, true);
    return chosen(comps).reduce((s, c) => s + c.volume, 0);
  }

  /** Componentes del lado de la zona, sin cruzar el plano (con su volumen si `withVolume`). */
  private regions(
    piece: number, pieceTris: readonly number[], plane: Plane, removed: Uint8Array | null, withVolume: boolean,
  ): { comps: Region[]; total: number } {
    const { topo, labels, stamp } = this;
    const mark = this.mark++;
    const C = topo.triCentroid;
    const [nx, ny, nz] = plane.normal;
    const s = (t: number) => nx * C[3 * t] + ny * C[3 * t + 1] + nz * C[3 * t + 2] - plane.offset;
    let cx = 0;
    let total = 0;
    for (const t of pieceTris) {
      cx += topo.triArea[t] * s(t);
      total += topo.triArea[t];
    }
    const sign = cx >= 0 ? 1 : -1;
    const open = (u: number) => u >= 0 && stamp[u] !== mark && sign * s(u) > 0 && !(removed && removed[labels[u]]);
    const comps: Region[] = [];
    const queue: number[] = [];
    // Vértice de los tetraedros: un punto del plano.
    const o = [nx * plane.offset, ny * plane.offset, nz * plane.offset];
    const P = topo.positions;
    const I = topo.indices;
    const tetra6 = (t: number) => {
      const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2];
      const ax = P[a] - o[0], ay = P[a + 1] - o[1], az = P[a + 2] - o[2];
      const bx = P[b] - o[0], by = P[b + 1] - o[1], bz = P[b + 2] - o[2];
      const cx3 = P[c] - o[0], cy3 = P[c + 1] - o[1], cz3 = P[c + 2] - o[2];
      return ax * (by * cz3 - bz * cy3) - ay * (bx * cz3 - bz * cx3) + az * (bx * cy3 - by * cx3);
    };
    for (const seed of pieceTris) {
      if (!open(seed)) continue;
      stamp[seed] = mark;
      queue.length = 0;
      queue.push(seed);
      let area = 0;
      let own = 0;
      let v6 = 0;
      for (let h = 0; h < queue.length; h++) {
        const t = queue[h];
        area += topo.triArea[t];
        if (withVolume) v6 += tetra6(t);
        if (labels[t] === piece) own += topo.triArea[t];
        for (let e = 0; e < 3; e++) {
          const u = topo.triNbr[3 * t + e];
          if (open(u)) {
            stamp[u] = mark;
            queue.push(u);
          }
        }
      }
      comps.push({ area, own, volume: v6 / 6 });
    }
    return { comps, total };
  }
}

interface Region {
  area: number;
  own: number;
  volume: number;
}

/** La pieza: la componente con más superficie de la zona y las del mismo lado que son mayormente suyas. */
function chosen(comps: readonly Region[]): Region[] {
  if (comps.length === 0) return [];
  const top = comps.reduce((a, b) => (b.own > a.own ? b : a));
  return comps.filter((c) => c === top || c.own > 0.5 * c.area);
}
