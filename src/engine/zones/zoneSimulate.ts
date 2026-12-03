/**
 * @file src/engine/zones/zoneSimulate.ts
 * @description Corte simulado sobre los triángulos, sin Manifold y en tiempo lineal (diseño, hallazgo 3): la pieza de
 * la zona `piece` con un plano es, del lado del plano donde está la zona (por su centroide de área), la componente
 * conexa de triángulos con más superficie de la zona, sin cruzar el plano, más las componentes del mismo lado que son
 * mayoritariamente suyas. Pureza = superficie de la zona en la pieza / superficie de la pieza; completitud =
 * superficie de la zona que se lleva / superficie de la zona. Las zonas ya separadas en pasos anteriores (`removed`)
 * no cuentan: en la ejecución ya no están en el cuerpo que se corta. La ejecución elige las piezas con la misma regla.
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
    const comps: Array<{ area: number; own: number }> = [];
    const queue: number[] = [];
    for (const seed of pieceTris) {
      if (!open(seed)) continue;
      stamp[seed] = mark;
      queue.length = 0;
      queue.push(seed);
      let area = 0;
      let own = 0;
      for (let h = 0; h < queue.length; h++) {
        const t = queue[h];
        area += topo.triArea[t];
        if (labels[t] === piece) own += topo.triArea[t];
        for (let e = 0; e < 3; e++) {
          const u = topo.triNbr[3 * t + e];
          if (open(u)) {
            stamp[u] = mark;
            queue.push(u);
          }
        }
      }
      comps.push({ area, own });
    }
    if (comps.length === 0 || total === 0) return { purity: 0, completeness: 0 };
    const top = comps.reduce((a, b) => (b.own > a.own ? b : a));
    let own = 0;
    let area = 0;
    for (const c of comps) {
      if (c !== top && !(c.own > 0.5 * c.area)) continue;
      own += c.own;
      area += c.area;
    }
    return { purity: area > 0 ? own / area : 0, completeness: own / total };
  }
}
