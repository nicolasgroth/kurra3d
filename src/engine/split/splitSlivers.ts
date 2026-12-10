/**
 * @file src/engine/split/splitSlivers.ts
 * @description Astillas de "dividir para imprimir": cuerpos bajo el umbral de descarte, que se quitan antes de fundir
 * nada (no se entregan como pieza ni se funden en otra).
 * Lo que se informa como descartado es el material que de verdad se pierde. Si la astilla estaba metida en otro cuerpo
 * de su celda (una malla que se cruza consigo misma), esa parte sigue en el otro cuerpo: se cuenta como solape (lo que
 * la malla contaba dos veces), no como descartado.
 * Nunca deja la división sin piezas. Los códigos se asignan después, sin huecos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { cellKey, dropFromCell, type SplitBody } from './splitCell';
import { boxesOverlap } from './splitOverlaps';

/** Cuántas astillas se quitaron, el material perdido y el que seguía en otro cuerpo de su celda (mm³). */
export interface DiscardedSlivers {
  count: number;
  lostMm3: number;
  sharedMm3: number;
}

/** Volumen de `m` que cae dentro de alguno de `others` (ya filtrados por caja). */
function insideVolume(wasm: ManifoldToplevel, m: Manifold, others: Manifold[]): number {
  if (others.length === 0) return 0;
  const u = others.length === 1 ? others[0] : wasm.Manifold.union(others);
  const x = m.intersect(u);
  const v = x.volume();
  x.delete();
  if (u !== others[0]) u.delete();
  return Math.max(0, v);
}

/**
 * Quita los cuerpos bajo `below` mm³. Para cada astilla, la parte metida en los cuerpos que quedan en su celda o en las
 * astillas de esa celda ya quitadas va a `sharedMm3`; el resto, a `lostMm3`. `onRemove(id)` avisa de cada cuerpo
 * quitado.
 */
export function discardSlivers(
  wasm: ManifoldToplevel,
  bodies: Map<number, SplitBody>,
  byCell: Map<string, number[]>,
  below: number,
  onRemove: (id: number) => void,
): DiscardedSlivers {
  const out: DiscardedSlivers = { count: 0, lostMm3: 0, sharedMm3: 0 };
  const tiny = [...bodies.values()].filter((b) => b.m.volume() < below);
  if (tiny.length === 0 || tiny.length >= bodies.size) return out;
  const tinyIds = new Set(tiny.map((b) => b.id));
  const gone = new Map<string, Manifold[]>();
  for (const b of tiny) {
    const key = cellKey(b.cell);
    const keptHere = (byCell.get(key) ?? []).filter((id) => !tinyIds.has(id)).map((id) => bodies.get(id)!.m);
    const earlier = gone.get(key) ?? [];
    const near = [...keptHere, ...earlier].filter((m) => boxesOverlap(b.m, m));
    const volume = b.m.volume();
    const shared = Math.min(volume, insideVolume(wasm, b.m, near));
    out.count++;
    out.sharedMm3 += shared;
    out.lostMm3 += volume - shared;
    gone.set(key, [...earlier, b.m]);
    onRemove(b.id);
    bodies.delete(b.id);
    dropFromCell(byCell, b);
  }
  for (const list of gone.values()) for (const m of list) m.delete();
  return out;
}
