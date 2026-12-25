/**
 * @file src/engine/hollowDrain.ts
 * @description Orificios de drenaje del ahuecado: uno por cavidad, vertical y hacia la cama según el giro de la pieza.
 * Todo se calcula en el marco de impresión (Z de Manifold = altura sobre la cama). Dónde va cada uno lo decide
 * `drainDrill.ts`. Aquí se hacen todos, se cuenta qué pasó con cada hueco y, si alguno quedó más arriba o sin orificio, se
 * busca el radio con el que sí se podría. Ese radio se comprueba haciendo lo mismo que haría el usuario al repetir.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { Manifold, Mat4 } from 'manifold-3d';
import type { Vec3 } from '../types/kura';
import { engineWarning, type EngineMessageParams, type EngineWarning } from './engineErrors';
import { DrainDrill, MIN_RADIUS_MM, type DrillInput, type Placement, type Reach } from './drainDrill';

/** Lo que tiene que quedarle a cada columna o pata con el radio ofrecido: si se puede todo; si no, cada vez menos. */
const OFFERED_LEFT = [1, 0.7, 0] as const;
/** Veces que se baja el radio ofrecido si con él falla otro hueco de la pieza. */
const OFFER_TRIES = 4;

/** Pasa de la pieza escalada sin girar (ejes internos, Y arriba) al marco de impresión (Z = altura) y vuelve. */
export interface PrintFrame {
  toPrint: Mat4;
  fromPrint: Mat4;
  /** Hacia la cama, en el espacio de la pieza escalada sin girar (unitario). */
  down: Vec3;
}

/** Marco de impresión de una pieza girada `rotation` (Euler XYZ, radianes, ejes internos). */
export function printFrame(rotation: Vec3): PrintFrame {
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation));
  const m = new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(turn);
  // Un giro de 90° deja residuos de 1e-17: a cero, para que los pisos planos sigan planos.
  m.elements.forEach((v, i) => { if (Math.abs(v) < 1e-12) m.elements[i] = 0; });
  const back = m.clone().transpose();
  const down = new THREE.Vector3(0, 0, -1).applyMatrix4(back);
  return { toPrint: m.toArray() as unknown as Mat4, fromPrint: back.toArray() as unknown as Mat4, down: [down.x, down.y, down.z] };
}

/**
 * El radio (mm) que se ofrece, ya comprobado: 0 si con ninguno se puede, `null` si no se sabe (se llegó al tope de la
 * búsqueda, o no hubo dónde medir).
 */
export type OfferedRadius = number | null;

export interface DrainOutcome {
  /** La pieza con sus orificios; `null` si no se hizo ninguno. Es de quien la recibe. */
  drained: Manifold | null;
  /** Orificios que no van en el punto más bajo de su hueco para no cortar la pieza, pero sí junto a él. */
  moved: number;
  /** Orificios que solo cabían más arriba: bajo ellos el hueco no se vacía. `heightMm`: el que quedó más arriba. */
  raised: { count: number; heightMm: number; offer: OfferedRadius } | null;
  /** Huecos que quedan cerrados, también los restos sueltos que deja el ahuecado en un hueco muy bajo. */
  skipped: { count: number; offer: OfferedRadius } | null;
  /** Orificios que le quitan sección a una columna o una pata sin cortarla. `leftShare`: la que menos conserva. */
  thinned: { count: number; leftShare: number } | null;
}

/** Parámetros del radio ofrecido; sin `reason` el texto no promete nada. */
const offerParams = (offer: OfferedRadius): EngineMessageParams => ({ maxRadius: offer ?? 0, ...(offer === null ? {} : { reason: offer > 0 ? 'smaller' : 'none' }) });

/** Los avisos de lo que pasó con los orificios pedidos de `radiusMm`: ninguno si todos quedaron en su lugar. */
export function drainWarnings({ moved, raised, skipped, thinned }: DrainOutcome, radiusMm: number): EngineWarning[] {
  const out: EngineWarning[] = [];
  if (moved > 0) out.push(engineWarning('HOLLOW_DRAIN_MOVED', { count: moved }));
  if (raised) out.push(engineWarning('HOLLOW_DRAIN_ABOVE', { count: raised.count, height: Math.round(raised.heightMm * 10) / 10, ...offerParams(raised.offer) }));
  if (skipped) out.push(engineWarning('HOLLOW_DRAIN_SKIPPED', { count: skipped.count, radius: radiusMm, ...offerParams(skipped.offer) }));
  if (thinned) out.push(engineWarning('HOLLOW_DRAIN_THINNED', { count: thinned.count, left: Math.floor(thinned.leftShare * 100) }));
  return out;
}

/** Hace un orificio de `radiusMm` por hueco, uno tras otro sobre la misma pieza; `null` en los que no se pudo. */
function drillAll(drill: DrainDrill, cavities: readonly number[], radiusMm: number, reach: Reach): Array<Placement | null> {
  let piece = drill.whole;
  return cavities.map((index) => {
    const made = drill.place(piece, index, radiusMm, reach);
    if (!made) return null;
    if (piece !== drill.whole) piece.solid.delete();
    piece = made.piece;
    return made;
  });
}

/** Libera los orificios de una corrida y la última pieza, salvo `keep`. */
function release(made: ReadonlyArray<Placement | null>, keep: Manifold | null = null): void {
  const done = made.filter((p) => p !== null);
  for (const { hole } of done) hole.delete();
  const last = done.at(-1)?.piece.solid;
  if (last && last !== keep) last.delete();
}

/** Lo que tiene que cumplir un radio para ofrecerlo. `minLeft`: la parte de su sección que conserva cada columna o pata. */
interface Goal { reach: Reach; minLeft: number }

/** Si con ese radio cada uno de esos huecos queda con su orificio como se pide. */
function works(drill: DrainDrill, cavities: readonly number[], radiusMm: number, { reach, minLeft }: Goal): boolean {
  const made = drillAll(drill, cavities, radiusMm, reach);
  release(made);
  return made.every((p) => p !== null && p.leftShare >= minLeft);
}

/** El mayor radio en décimas bajo `ceiling` con el que un hueco queda con orificio, por mitades; 0 si ninguno. */
function largestTenths(drill: DrainDrill, cavity: number, ceiling: number, goal: Goal): number {
  const smallest = MIN_RADIUS_MM * 10;
  let fits = smallest - 1, tooWide = ceiling;
  while (tooWide - fits > 1 && !drill.exhausted) {
    const middle = Math.floor((fits + tooWide) / 2);
    if (works(drill, [cavity], middle / 10, goal)) fits = middle;
    else tooWide = middle;
  }
  return fits < smallest ? 0 : fits;
}

/** El radio con el que `affected` se resolverían, comprobado con todos los huecos de la pieza (`all`). */
function offerRadius(drill: DrainDrill, all: readonly number[], affected: readonly number[], radiusMm: number, goal: Goal): OfferedRadius {
  let tenths = Math.round(radiusMm * 10);
  for (let i = 0; i < OFFER_TRIES; i++) {
    for (const cavity of affected) {
      tenths = largestTenths(drill, cavity, tenths + (cavity === affected[0] ? 0 : 1), goal);
      if (tenths === 0) return drill.exhausted ? null : 0;
    }
    if (all.length === 1 || works(drill, all, tenths / 10, goal)) return tenths / 10;
    if (drill.exhausted) return null;
  }
  return null;
}

/** El radio que se ofrece para `affected`: el que menos debilita la pieza, en el primer alcance donde alguno sirve. */
function bestOffer(drill: DrainDrill, all: readonly number[], affected: readonly number[], radiusMm: number, reaches: readonly Reach[]): OfferedRadius {
  for (const reach of reaches) {
    for (const minLeft of OFFERED_LEFT) {
      const found = offerRadius(drill, all, affected, radiusMm, { reach, minLeft });
      if (found !== 0) return found;
    }
  }
  return 0;
}

/** Los huecos que quedaron cerrados: los que no se pudo perforar (`cavities`) y, si la pieza tiene más (`voids`), también. */
function skippedOf(drill: DrainDrill, all: readonly number[], cavities: readonly number[], voids: number, radiusMm: number): DrainOutcome['skipped'] {
  const count = Math.max(voids, cavities.length);
  if (count === 0) return null;
  // Para un resto suelto, o un hueco sin piso que medir, no hay un radio que se pueda prometer.
  const known = voids <= cavities.length && cavities.every((i) => drill.hasFloor(i));
  return { count, offer: known ? bestOffer(drill, all, cavities, radiusMm, ['low', 'anywhere']) : null };
}

/**
 * La pieza con un orificio por cavidad (ver cabecera). Las componentes de volumen negativo no son huecos sino material
 * dentro de uno: no llevan orificio.
 */
export function drillDrains({ radiusMm, ...input }: DrillInput & { radiusMm: number }): DrainOutcome {
  const cavities = input.cavities.filter((c) => c.volume() > 0);
  const all = cavities.map((_, i) => i);
  const drill = new DrainDrill({ ...input, cavities });
  let made: Array<Placement | null> = [];
  let drained: Manifold | null = null;
  try {
    made = drillAll(drill, all, radiusMm, 'anywhere');
    const done = made.filter((p) => p !== null);
    const raised = all.filter((i) => made[i]?.where === 'raised'), skipped = all.filter((i) => made[i] === null);
    const thinned = done.filter((p) => p.leftShare < 1);
    if (done.length === 1) drained = done[0].piece.solid;
    else if (done.length > 1) {
      // Con varios orificios se restan juntos (menos cortes en la malla que uno tras otro).
      const holes = input.wasm.Manifold.union(done.map((p) => p.hole));
      drained = input.closed.subtract(holes);
      holes.delete();
    }
    return {
      drained,
      moved: done.filter((p) => p.where === 'beside').length,
      raised: raised.length > 0
        ? { count: raised.length, heightMm: Math.max(...raised.map((i) => made[i]!.raisedMm)), offer: bestOffer(drill, all, raised, radiusMm, ['low']) }
        : null,
      skipped: skippedOf(drill, all, skipped, (done.at(-1)?.piece ?? drill.whole).shape.voids, radiusMm),
      thinned: thinned.length > 0 ? { count: thinned.length, leftShare: Math.min(...thinned.map((p) => p.leftShare)) } : null,
    };
  } catch (err) {
    if (drained && drained !== made.filter((p) => p !== null).at(-1)?.piece.solid) drained.delete();
    drained = null;
    throw err;
  } finally {
    release(made, drained);
    drill.dispose();
  }
}
