/**
 * @file src/engine/zones/zoneCutOrder.ts
 * @description Orden del corte por zonas (diseño, sección 5, paso 2): en cada árbol del grafo de zonas se cortan primero
 * las hojas (zonas con un solo vecino), así cada corte separa una pieza del resto que queda. Cada lazo de una frontera
 * cuenta como una arista, de modo que un par con dos lazos nunca es hoja. Entre las fronteras que se pueden cortar se
 * elige la de la pieza de menor id (`compareZoneIds`); si quedan dos zonas solas, la pieza es la de menor área
 * (desempate: el id mayor), así la zona mayor queda como resto. Las fronteras de un ciclo no entran en el orden. Lo
 * usan el plan (para simular cada corte sin las piezas ya separadas) y la ejecución (el mismo orden), así que dan
 * siempre lo mismo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { compareZoneIds } from './zoneLabeling';

/** Frontera entre dos etiquetas (`a` < `b` por id) con su cantidad de lazos. */
export interface ZoneCutPair {
  key: string;
  a: number;
  b: number;
  loops: number;
}

/** Un paso del corte: la frontera `pair` separa la pieza `piece` (una hoja) de `other`. */
export interface ZoneCutStep {
  pair: ZoneCutPair;
  piece: number;
  other: number;
}

/**
 * Pasos de corte de hojas a núcleo. `ids` da el id de cada etiqueta y `area` su superficie (para la última pareja de
 * cada árbol). Los pares que quedan fuera del orden están en un ciclo.
 */
export function zoneCutOrder(pairs: readonly ZoneCutPair[], ids: readonly string[], area: (label: number) => number): ZoneCutStep[] {
  const degree = new Map<number, number>();
  for (const p of pairs) {
    degree.set(p.a, (degree.get(p.a) ?? 0) + p.loops);
    degree.set(p.b, (degree.get(p.b) ?? 0) + p.loops);
  }
  const pending = new Set(pairs);
  const steps: ZoneCutStep[] = [];
  for (;;) {
    let best: ZoneCutStep | null = null;
    for (const p of pending) {
      if (p.loops !== 1) continue;
      const leafA = degree.get(p.a) === 1;
      const leafB = degree.get(p.b) === 1;
      if (!leafA && !leafB) continue;
      let piece: number;
      if (leafA && leafB) {
        const diff = area(p.a) - area(p.b);
        piece = diff < 0 || (diff === 0 && compareZoneIds(ids[p.a], ids[p.b]) > 0) ? p.a : p.b;
      } else piece = leafA ? p.a : p.b;
      if (!best || compareZoneIds(ids[piece], ids[best.piece]) < 0) best = { pair: p, piece, other: piece === p.a ? p.b : p.a };
    }
    if (!best) return steps;
    pending.delete(best.pair);
    degree.set(best.piece, 0);
    degree.set(best.other, degree.get(best.other)! - 1);
    steps.push(best);
  }
}
