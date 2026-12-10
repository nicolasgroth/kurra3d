/**
 * @file src/engine/split/splitOverlaps.ts
 * @description Solapes entre cuerpos de "dividir para imprimir".
 * Una malla que se cruza consigo misma (dos cáscaras metidas una en otra, un pliegue que entra al sólido) deja, al
 * cortarla, cuerpos de una misma celda que ocupan el mismo espacio. Son el mismo sólido del modelo y
 * `mergeOverlappingInCells` los une en uno; la unión no sale de la celda.
 * El volumen de Manifold de esa malla cuenta dos veces lo que se solapa: lo que la unión quita se informa para comparar
 * las piezas con el sólido real.
 * `overlappingBodies` dice con qué piezas de otras celdas se solapa un fragmento antes de fundirlo en una vecina.
 * Una cavidad no es solape: cada cuerpo ya trae sus huecos (`../meshCavities.ts`), así que lo que esté dentro del hueco
 * de otro cuerpo no lo interseca.
 * Toda intersección exacta va precedida de una prueba de cajas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { solidBodyCount } from '../meshCavities';
import { cellKey, type SplitBody } from './splitCell';

/**
 * Solape mínimo (mm³) para que dos cuerpos cuenten como solapados: bajo él es ruido numérico de caras que se tocan.
 * Absoluto, como fija el criterio de aceptación de Dividir (ningún par de piezas se solapa más de 0,001 mm³).
 */
export const SPLIT_OVERLAP_EPS_MM3 = 1e-3;

/** Un solape que quedó entre dos piezas (ids de cuerpo y volumen, mm³). */
export interface BodyOverlap {
  a: number;
  b: number;
  volume: number;
}

/** Las cajas de `a` y `b` comparten volumen (no solo una cara). */
export function boxesOverlap(a: Manifold, b: Manifold): boolean {
  const p = a.boundingBox();
  const q = b.boundingBox();
  for (let i = 0; i < 3; i++) if (Math.min(p.max[i], q.max[i]) - Math.max(p.min[i], q.min[i]) <= 1e-6) return false;
  return true;
}

/** Volumen de la intersección exacta de `a` y `b` (0 sin intersecar si sus cajas no comparten volumen). */
export function overlapVolume(a: Manifold, b: Manifold): number {
  if (!boxesOverlap(a, b)) return 0;
  const x = a.intersect(b);
  const v = x.volume();
  x.delete();
  return v;
}

/**
 * Une los cuerpos de cada celda que se solapan más de `SPLIT_OVERLAP_EPS_MM3`, por grupos (si A toca a B y B a C, los
 * tres). Queda el cuerpo de mayor volumen del grupo y la lista de la celda se reordena de mayor a menor.
 * `onChange(id)` avisa de cada cuerpo cambiado o quitado (para invalidar secciones).
 * Devuelve `removed`, la suma de los volúmenes de cada grupo menos el de su unión (lo que la malla contaba dos
 * veces), y `left`, los solapes de los grupos que el núcleo no pudo dejar en un solo cuerpo (respaldo: quedan como
 * estaban).
 */
export function mergeOverlappingInCells(
  wasm: ManifoldToplevel,
  bodies: Map<number, SplitBody>,
  byCell: Map<string, number[]>,
  onChange: (id: number) => void,
): { removed: number; left: BodyOverlap[] } {
  let removed = 0;
  const left: BodyOverlap[] = [];
  for (const [key, ids] of byCell) {
    if (ids.length < 2) continue;
    const root = ids.map((_, i) => i);
    const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
    const pairs: BodyOverlap[] = [];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        if (find(i) === find(j)) continue;
        const v = overlapVolume(bodies.get(ids[i])!.m, bodies.get(ids[j])!.m);
        if (v <= SPLIT_OVERLAP_EPS_MM3) continue;
        pairs.push({ a: ids[i], b: ids[j], volume: v });
        root[find(j)] = find(i);
      }
    }
    if (pairs.length === 0) continue;
    const groups = new Map<number, number[]>();
    ids.forEach((id, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), id]));
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const ms = group.map((id) => bodies.get(id)!.m);
      const u = wasm.Manifold.union(ms);
      // Se solapan, así que la unión es un solo cuerpo; si el núcleo dijera otra cosa, se dejan como estaban
      if (solidBodyCount(u) !== 1) {
        u.delete();
        left.push(...pairs.filter((p) => group.includes(p.a)));
        continue;
      }
      removed += ms.reduce((s, m) => s + m.volume(), 0) - u.volume();
      const [keep, ...gone] = [...group].sort((p, q) => bodies.get(q)!.m.volume() - bodies.get(p)!.m.volume());
      const kept = bodies.get(keep)!;
      kept.m.delete();
      kept.m = u;
      onChange(keep);
      for (const id of gone) {
        bodies.get(id)!.m.delete();
        bodies.delete(id);
        onChange(id);
      }
    }
    const rest = ids.filter((id) => bodies.has(id));
    byCell.set(key, rest.sort((p, q) => bodies.get(q)!.m.volume() - bodies.get(p)!.m.volume()));
  }
  return { removed, left };
}

/**
 * Cuerpos con los que `frag` se solapa más de `SPLIT_OVERLAP_EPS_MM3` (intersección exacta), con el volumen de cada
 * solape. Mira todos los cuerpos cuya caja comparte volumen con la del fragmento (también los de celdas en diagonal,
 * que una fusión anterior pudo hacer asomar), salvo los de su propia celda: tras `mergeOverlappingInCells` ya no se
 * solapan con él, excepto los de `stillOverlapping` (los que el respaldo dejó sin unir).
 */
export function overlappingBodies(
  bodies: Map<number, SplitBody>, frag: SplitBody, stillOverlapping: ReadonlySet<number>,
): Array<{ id: number; volume: number }> {
  const own = cellKey(frag.cell);
  const out: Array<{ id: number; volume: number }> = [];
  for (const b of bodies.values()) {
    if (b.id === frag.id || (cellKey(b.cell) === own && !stillOverlapping.has(b.id))) continue;
    const v = overlapVolume(frag.m, b.m);
    if (v > SPLIT_OVERLAP_EPS_MM3) out.push({ id: b.id, volume: v });
  }
  return out;
}
