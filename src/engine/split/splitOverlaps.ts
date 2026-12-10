/**
 * @file src/engine/split/splitOverlaps.ts
 * @description Solapes entre cuerpos de "dividir para imprimir". Una malla que se cruza consigo misma (dos cáscaras
 * metidas una en otra, un pliegue que entra al sólido) deja, al cortarla, cuerpos de una misma celda que ocupan el mismo
 * espacio: son el mismo sólido del modelo y se unen en uno (`mergeOverlappingInCells`; la unión no sale de la celda).
 * El volumen de Manifold de esa malla cuenta dos veces lo que se solapa; lo que la unión quita se informa para comparar
 * las piezas con el sólido real. `overlappingBodies` dice con qué piezas se solapa un fragmento antes de fundirlo en una
 * vecina, mirando solo su celda y las vecinas por cara (las únicas donde una pieza fundida puede asomar).
 * Una cavidad no es solape: cada cuerpo ya trae sus huecos (`../meshCavities.ts`), así que lo que esté dentro del hueco
 * de otro cuerpo no lo interseca.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { solidBodyCount } from '../meshCavities';
import type { Cell, SplitBody } from './splitBodies';

/** Solape (mm³) entre dos cuerpos sobre el que se consideran el mismo sólido (o una fusión que dejaría choque). */
export const SPLIT_MERGE_MAX_OVERLAP_MM3 = 1e-3;

const keyOf = (c: Cell) => c.join(',');

/** Las cajas de `a` y `b` comparten volumen (no solo una cara). */
function boxesOverlap(a: Manifold, b: Manifold): boolean {
  const p = a.boundingBox();
  const q = b.boundingBox();
  for (let i = 0; i < 3; i++) if (Math.min(p.max[i], q.max[i]) - Math.max(p.min[i], q.min[i]) <= 1e-6) return false;
  return true;
}

/** Volumen de la intersección exacta de `a` y `b` (0 si sus cajas no comparten volumen). */
function overlapVolume(a: Manifold, b: Manifold): number {
  if (!boxesOverlap(a, b)) return 0;
  const x = a.intersect(b);
  const v = x.volume();
  x.delete();
  return v;
}

/**
 * Une los cuerpos de cada celda que se solapan más de `SPLIT_MERGE_MAX_OVERLAP_MM3` (por grupos: si A toca a B y B a C,
 * los tres). El cuerpo que queda es el de mayor volumen del grupo; la lista de la celda se reordena de mayor a menor.
 * `onChange(id)` avisa de cada cuerpo cambiado o quitado (para invalidar secciones). Devuelve el volumen quitado: la
 * suma de los volúmenes del grupo menos el de su unión, es decir, lo que la malla contaba dos veces.
 */
export function mergeOverlappingInCells(
  wasm: ManifoldToplevel,
  bodies: Map<number, SplitBody>,
  byCell: Map<string, number[]>,
  onChange: (id: number) => void,
): number {
  let removed = 0;
  for (const [key, ids] of byCell) {
    if (ids.length < 2) continue;
    const root = ids.map((_, i) => i);
    const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        if (find(i) === find(j)) continue;
        if (overlapVolume(bodies.get(ids[i])!.m, bodies.get(ids[j])!.m) > SPLIT_MERGE_MAX_OVERLAP_MM3) root[find(j)] = find(i);
      }
    }
    const groups = new Map<number, number[]>();
    ids.forEach((id, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), id]));
    let changed = false;
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const ms = group.map((id) => bodies.get(id)!.m);
      const u = wasm.Manifold.union(ms);
      // Siempre es un solo cuerpo (se solapan); si el núcleo dijera otra cosa, se dejan como estaban
      if (solidBodyCount(u) !== 1) {
        u.delete();
        continue;
      }
      const sum = ms.reduce((s, m) => s + m.volume(), 0);
      removed += sum - u.volume();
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
      changed = true;
    }
    if (changed) {
      const left = ids.filter((id) => bodies.has(id)).sort((p, q) => bodies.get(q)!.m.volume() - bodies.get(p)!.m.volume());
      byCell.set(key, left);
    }
  }
  return removed;
}

/**
 * Piezas (distintas de `frag`) con las que `frag` se solapa más de `SPLIT_MERGE_MAX_OVERLAP_MM3` (intersección exacta).
 * Solo se miran las de su celda y las de las celdas vecinas por cara, y entre ellas las de caja con volumen en común.
 */
export function overlappingBodies(bodies: Map<number, SplitBody>, byCell: Map<string, number[]>, frag: SplitBody): number[] {
  const near: number[] = [...(byCell.get(keyOf(frag.cell)) ?? [])];
  for (let a = 0; a < 3; a++) {
    for (const dir of [-1, 1]) {
      const c = [...frag.cell] as Cell;
      c[a] += dir;
      near.push(...(byCell.get(keyOf(c)) ?? []));
    }
  }
  return near.filter((id) => id !== frag.id && overlapVolume(frag.m, bodies.get(id)!.m) > SPLIT_MERGE_MAX_OVERLAP_MM3);
}
