/**
 * @file src/engine/split/splitBodies.ts
 * @description Piezas de un solo cuerpo y contacto real entre piezas de "dividir para imprimir".
 * Cada celda cortada se descompone en cuerpos (`Manifold.decompose`). Cada cuerpo lleva las cavidades cerradas que
 * encierra (`../meshCavities.ts`): la pieza de un modelo ahuecado conserva su parte del hueco, y la cavidad no cuenta
 * como pieza ni fragmento. El volumen de una pieza es el neto, sin el hueco.
 * Después vienen tres pasos, en este orden:
 * 1. Las astillas bajo el umbral de descarte se quitan (`splitSlivers.ts`, aviso `SPLIT_FRAGMENTS_DISCARDED`).
 * 2. Los cuerpos de una misma celda que se solapan (una malla que se cruza consigo misma) se unen en uno
 *    (`splitOverlaps.ts`).
 * 3. Los fragmentos bajo `minFragmentMm3` se funden con la vecina con la que comparten más cara, si el resultado
 *    cabe en la cama y el fragmento no se solapa con otra pieza (`SPLIT_FRAGMENT_MERGED`). Si ninguna vecina sirve,
 *    quedan como pieza propia (`SPLIT_FRAGMENT_KEPT`).
 * Si al final dos piezas siguen solapadas, lo dice `SPLIT_PIECES_OVERLAP`.
 * Las celdas con varios cuerpos dan códigos "B5a·1", "B5a·2" (de mayor a menor volumen).
 * El contacto entre dos piezas por un plano es la intersección de sus secciones a cada lado del plano (en el marco
 * orientado de `splitSections.ts`): una unión existe solo si esa área supera `MIN_CONTACT_MM2`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import type { Vec3 } from '../../types/kura';
import { engineWarning, type EngineWarning } from '../engineErrors';
import { bodiesWithCavities, solidBodyCount } from '../meshCavities';
import { cellKey, dropFromCell, type Cell, type SplitBody } from './splitCell';
import { mergeOverlappingInCells, overlappingBodies, type BodyOverlap } from './splitOverlaps';
import { AXIS_INDEX, fittingRotation, orientForAxis } from './splitSections';
import { discardSlivers } from './splitSlivers';
import type { SplitAxis } from './splitTypes';

export { cellKey, type Cell, type SplitBody } from './splitCell';

/** Área mínima de contacto para que haya unión (mm²). */
export const MIN_CONTACT_MM2 = 1;
/**
 * Fragmento que no se entrega como pieza ni se funde en otra (se descarta con `SPLIT_FRAGMENTS_DISCARDED` antes de
 * intentar fundir) si queda bajo el mayor de `SPLIT_DISCARD_FRAGMENT_MM3` (1 mm³: un cubo de 1 mm, menos que una gota
 * de material y nada que se pueda imprimir y pegar) y `SPLIT_DISCARD_FRAGMENT_REL` del volumen de la pieza (10 ppm: en
 * una figura de 1 L son 10 mm³). Medido: una figura real escalada y girada dejó una pieza de 0,1 mm³.
 */
export const SPLIT_DISCARD_FRAGMENT_MM3 = 1;
export const SPLIT_DISCARD_FRAGMENT_REL = 1e-5;
/** Volumen bajo el que un cuerpo (o una cavidad) de una celda es ruido del corte y se descarta (mm³). */
const MIN_BODY_MM3 = 1e-6;
/** Distancia a la que se secciona cada pieza a un lado del plano (mm). */
const SIDE_EPS = 0.01;
const AXES: SplitAxis[] = ['x', 'y', 'z'];

/** Cuánto sobresale una caja de la caja de su celda (mm, 0 si queda dentro). */
function protrusion(bb: { min: ArrayLike<number>; max: ArrayLike<number> }, cell: Cell, bounds: number[][]): number {
  let out = 0;
  for (let a = 0; a < 3; a++) {
    out = Math.max(out, bb.max[a] - bounds[a][cell[a] + 1], bounds[a][cell[a]] - bb.min[a]);
  }
  return out;
}


/** Secciones orientadas de cada pieza a cada lado de un plano, con caché. `dispose` libera todo. */
export class SectionCache {
  private cache = new Map<string, CrossSection>();
  constructor(private bodies: Map<number, SplitBody>) {}

  /** Sección de `id` junto a `coord` del lado interior (`side` = −1 bajo el plano, +1 sobre). */
  get(id: number, axis: SplitAxis, coord: number, side: -1 | 1): CrossSection {
    const k = `${id}|${axis}|${coord}|${side}`;
    let cs = this.cache.get(k);
    if (!cs) {
      const { oriented, owned } = orientForAxis(this.bodies.get(id)!.m, axis);
      cs = oriented.slice(coord + side * SIDE_EPS);
      if (owned) oriented.delete();
      this.cache.set(k, cs);
    }
    return cs;
  }

  /** Olvida las secciones de una pieza (tras cambiar su sólido). */
  invalidate(id: number): void {
    for (const [k, cs] of this.cache) {
      if (k.startsWith(`${id}|`)) {
        cs.delete();
        this.cache.delete(k);
      }
    }
  }

  dispose(): void {
    for (const cs of this.cache.values()) cs.delete();
    this.cache.clear();
  }
}

/** Contacto entre `low` (bajo el plano) y `high` (sobre el plano). El llamador libera. */
export function contactSection(cache: SectionCache, low: number, high: number, axis: SplitAxis, coord: number): CrossSection {
  return cache.get(low, axis, coord, -1).intersect(cache.get(high, axis, coord, 1));
}

/** Vecinos de una pieza que tocan su cara en el plano `coord` del eje (con el área de contacto). */
function neighborContacts(
  bodies: Map<number, SplitBody>,
  byCell: Map<string, number[]>,
  cache: SectionCache,
  id: number,
  bounds: number[][],
): Array<{ other: number; area: number }> {
  const b = bodies.get(id)!;
  const out: Array<{ other: number; area: number }> = [];
  for (const axis of AXES) {
    const a = AXIS_INDEX[axis];
    for (const dir of [-1, 1] as const) {
      const nc = [...b.cell] as Cell;
      nc[a] += dir;
      for (const other of byCell.get(cellKey(nc)) ?? []) {
        const coord = bounds[a][dir > 0 ? b.cell[a] + 1 : b.cell[a]];
        const cs = dir > 0 ? contactSection(cache, id, other, axis, coord) : contactSection(cache, other, id, axis, coord);
        const area = cs.area();
        cs.delete();
        if (area > MIN_CONTACT_MM2) out.push({ other, area });
      }
    }
  }
  return out.sort((p, q) => q.area - p.area);
}

/** Resultado de `buildBodies`. */
export interface BuiltBodies {
  bodies: Map<number, SplitBody>;
  /** Ids de cuerpo por celda (`cellKey`), de mayor a menor volumen. */
  byCell: Map<string, number[]>;
  cache: SectionCache;
  /** Suma de los cuerpos recién cortados, antes de descartar y de unir (mm³). */
  cutVolumeMm3: number;
  /**
   * Lo que la malla contaba dos veces (mm³): lo que quitó unir cuerpos solapados y la parte de las astillas descartadas
   * que estaba metida en otro cuerpo. El sólido real mide `cutVolumeMm3 − overlapMm3`.
   */
  overlapMm3: number;
}

/**
 * Separa las celdas en cuerpos, descarta astillas, une los solapados, funde fragmentos y asigna códigos (ver cabecera).
 * Consume los manifolds de `cells`.
 */
export function buildBodies(
  wasm: ManifoldToplevel,
  cells: Array<{ cell: Cell; m: Manifold }>,
  bounds: number[][],
  opts: { minFragmentMm3: number; usable: Vec3; codeOf: (c: Cell) => string },
  warnings: EngineWarning[],
): BuiltBodies {
  const bodies = new Map<number, SplitBody>();
  const byCell = new Map<string, number[]>();
  let next = 0;
  let empty = 0;
  for (const { cell, m } of cells) {
    const comps = m.isEmpty() ? [] : m.decompose();
    m.delete();
    // Cada cuerpo con las cavidades cerradas que encierra: el hueco sigue en su pieza, nunca es pieza ni fragmento
    const kept = bodiesWithCavities(wasm, comps, MIN_BODY_MM3);
    if (kept.length === 0) {
      empty++;
      continue;
    }
    kept.sort((p, q) => q.volume() - p.volume());
    const ids: number[] = [];
    for (const c of kept) {
      bodies.set(next, { id: next, cell, code: '', m: c, adds: [], subs: [], labels: [] });
      ids.push(next++);
    }
    byCell.set(cellKey(cell), ids);
  }
  if (empty > 0) warnings.push(engineWarning('SPLIT_EMPTY_CELLS', { count: empty }));
  const cache = new SectionCache(bodies);
  let total = 0;
  for (const b of bodies.values()) total += b.m.volume();
  const discardBelow = Math.max(SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL * total);
  // 1. Las astillas se descartan antes de fundir: fundidas asomarían sobre el plano y podrían solaparse con otra pieza
  const slivers = discardSlivers(wasm, bodies, byCell, discardBelow, (id) => cache.invalidate(id));
  if (slivers.count > 0) {
    const volume = Math.round(slivers.lostMm3 * 100) / 100;
    warnings.push(engineWarning('SPLIT_FRAGMENTS_DISCARDED', { count: slivers.count, volume }));
  }
  // 2. Cuerpos de una celda que ocupan el mismo espacio son el mismo sólido: uno solo (no asoma de la celda)
  const merged = mergeOverlappingInCells(wasm, bodies, byCell, (id) => cache.invalidate(id));
  const left: BodyOverlap[] = [...merged.left];
  const stillOverlapping = new Set(left.flatMap((o) => [o.a, o.b]));
  // 3. Fragmentos. El código definitivo se asigna al final: el aviso que nombra una pieza lo recibe entonces.
  const named: Array<{ warning: EngineWarning; id: number }> = [];
  if (opts.minFragmentMm3 > 0) {
    const fragments = [...bodies.values()]
      .filter((b) => b.m.volume() < opts.minFragmentMm3)
      .sort((p, q) => p.m.volume() - q.m.volume());
    for (const frag of fragments) {
      if (!bodies.has(frag.id)) continue;
      const contacts = neighborContacts(bodies, byCell, cache, frag.id, bounds);
      // Piezas con las que el fragmento ya se solapa: solo puede ir a una de ellas (si es la única) o a ninguna
      const overlapping = contacts.length > 0 ? overlappingBodies(bodies, frag, stillOverlapping) : [];
      let mergedInto = false;
      for (const { other } of contacts) {
        if (overlapping.some((o) => o.id !== other)) continue;
        const absorbed = mergeFragment(wasm, bodies, frag, other, bounds, opts.usable);
        if (absorbed) {
          if (absorbed.protrusion > 1e-3) {
            const warning = engineWarning('SPLIT_FRAGMENT_MERGED', {
              code: '', volume: Math.round(absorbed.volume), protrusion: Math.round(absorbed.protrusion * 100) / 100,
            });
            warnings.push(warning);
            named.push({ warning, id: other });
          }
          // Lo dicho de una pieza que después se fundió vale para la que la absorbió
          for (const n of named) if (n.id === frag.id) n.id = other;
          dropFromCell(byCell, frag);
          cache.invalidate(other);
          cache.invalidate(frag.id);
          mergedInto = true;
          break;
        }
      }
      if (mergedInto) continue;
      // Bajo el umbral de descarte solo queda un fragmento si descartarlo dejaba la división sin piezas
      if (frag.m.volume() >= discardBelow) {
        const volume = Math.round(frag.m.volume());
        const warning = engineWarning('SPLIT_FRAGMENT_KEPT', { code: '', volume });
        warnings.push(warning);
        named.push({ warning, id: frag.id });
      }
      for (const o of overlapping) left.push({ a: frag.id, b: o.id, volume: o.volume });
    }
  }
  for (const ids of byCell.values()) {
    const base = opts.codeOf(bodies.get(ids[0])!.cell);
    ids.forEach((id, i) => {
      bodies.get(id)!.code = ids.length > 1 ? `${base}·${i + 1}` : base;
    });
  }
  for (const { warning, id } of named) warning.params.code = bodies.get(id)!.code;
  // Solapes que quedaron entre piezas (el fragmento no tuvo dónde ir, o el respaldo de la unión): se informan
  for (const o of left) {
    const a = bodies.get(o.a);
    const b = bodies.get(o.b);
    if (!a || !b) continue;
    const volume = Math.round(o.volume * 100) / 100;
    warnings.push(engineWarning('SPLIT_PIECES_OVERLAP', { code: a.code, other: b.code, volume }));
  }
  return { bodies, byCell, cache, cutVolumeMm3: total, overlapMm3: slivers.sharedMm3 + merged.removed };
}

/**
 * Funde `frag` en la pieza `other` si el resultado es un solo cuerpo que cabe en la cama. Si lo funde, libera y quita
 * `frag` de `bodies` (el llamador lo quita de su celda) y devuelve su volumen y cuánto asoma la pieza del plano de corte
 * (lo cruza a propósito); si no, devuelve null.
 */
function mergeFragment(
  wasm: ManifoldToplevel,
  bodies: Map<number, SplitBody>,
  frag: SplitBody,
  other: number,
  bounds: number[][],
  usable: Vec3,
): { volume: number; protrusion: number } | null {
  const target = bodies.get(other)!;
  const u = wasm.Manifold.union(target.m, frag.m);
  const bb = u.boundingBox();
  const size = [0, 1, 2].map((a) => bb.max[a] - bb.min[a]) as Vec3;
  if (solidBodyCount(u) !== 1 || !fittingRotation(size, usable, true)) {
    u.delete();
    return null;
  }
  const absorbed = { volume: frag.m.volume(), protrusion: protrusion(bb, target.cell, bounds) };
  target.m.delete();
  target.m = u;
  // La pieza ocupa ahora también las celdas del fragmento: sus contactos desde ahí son uniones (`splitJointPairs.ts`)
  target.extraCells = [...(target.extraCells ?? []), frag.cell, ...(frag.extraCells ?? [])];
  frag.m.delete();
  bodies.delete(frag.id);
  return absorbed;
}
