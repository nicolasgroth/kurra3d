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
import { scopedHandles } from './scopedHandles';
import { engineWarning, type EngineMessageParams, type EngineWarning } from './engineErrors';
import type { Pools } from './drainPools';
import { DrainDrill, MIN_RADIUS_MM, type DrillInput, type Placement } from './drainDrill';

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
  /** Zonas bajas (otras patas) que no se vacían por el orificio de su hueco, sin contar los que quedaron más arriba. */
  pools: Pools | null;
  /** Orificios que le quitan sección a una columna, una pata o una barra sin cortarla. `leftShare`: la que menos conserva. */
  thinned: { count: number; leftShare: number } | null;
}

/** Parámetros del radio ofrecido; sin `reason` el texto no promete nada. Con «ninguno» va desde qué radio se buscó. */
function offerParams(offer: OfferedRadius): EngineMessageParams {
  if (offer === null) return { maxRadius: 0 };
  return offer > 0 ? { maxRadius: offer, reason: 'smaller' } : { maxRadius: 0, minRadius: MIN_RADIUS_MM, reason: 'none' };
}

/** Los avisos de lo que pasó con los orificios pedidos de `radiusMm`: ninguno si todos quedaron en su lugar. */
export function drainWarnings({ moved, raised, skipped, pools, thinned }: DrainOutcome, radiusMm: number): EngineWarning[] {
  const out: EngineWarning[] = [];
  if (moved > 0) out.push(engineWarning('HOLLOW_DRAIN_MOVED', { count: moved }));
  if (raised) out.push(engineWarning('HOLLOW_DRAIN_ABOVE', { count: raised.count, height: Math.round(raised.heightMm * 10) / 10, ...offerParams(raised.offer) }));
  if (skipped) out.push(engineWarning('HOLLOW_DRAIN_SKIPPED', { count: skipped.count, radius: radiusMm, ...offerParams(skipped.offer) }));
  if (pools) out.push(engineWarning('HOLLOW_DRAIN_POOLS', { count: pools.count, pooledMm3: Math.round(pools.volumeMm3 / 10) * 10 }));
  if (thinned) out.push(engineWarning('HOLLOW_DRAIN_THINNED', { count: thinned.count, left: Math.floor(thinned.leftShare * 100) }));
  return out;
}

/** Hace un orificio de `radiusMm` por hueco, uno tras otro sobre la misma pieza; `null` en los que no se pudo. */
function drillAll(drill: DrainDrill, cavities: readonly number[], radiusMm: number): Array<Placement | null> {
  let piece = drill.whole;
  const out: Array<Placement | null> = [];
  try {
    for (const index of cavities) {
      const made = drill.place(piece, index, radiusMm);
      out.push(made);
      if (!made) continue;
      if (piece !== drill.whole) piece.solid.delete();
      piece = made.piece;
    }
    return out;
  } catch (err) {
    release(out);
    throw err;
  }
}

/** Libera los orificios de una corrida y la última pieza, salvo `keep`. */
function release(made: ReadonlyArray<Placement | null>, keep: Manifold | null = null): void {
  const done = made.filter((p) => p !== null);
  for (const { hole } of done) hole.delete();
  const last = done.at(-1)?.piece.solid;
  if (last && last !== keep) last.delete();
}

/** Hasta dónde vale el orificio: solo donde el hueco se vacía casi entero, o en todo su piso. */
type Reach = 'low' | 'anywhere';

/** Lo que tiene que cumplir un radio para ofrecerlo. `minLeft`: la parte de su sección que conserva cada columna o pata. */
interface Goal { reach: Reach; minLeft: number }

/** Lo que daría repetir el ahuecado con otros radios, probado una vez por radio y conjunto de huecos. */
class RadiusTrials {
  private readonly known = new Map<string, { raised: boolean; leftShare: number } | null>();

  constructor(readonly drill: DrainDrill) {}

  /** Lo que quedaría sin vaciar (mm³) en `affected` al repetir con `tenths` décimas en `all`. */
  poolsWith(all: readonly number[], affected: readonly number[], tenths: number): number {
    const made = drillAll(this.drill, all, tenths / 10);
    try {
      return pooledIn(this.drill, made, affected);
    } finally {
      release(made);
    }
  }

  /** Si con `tenths` décimas cada uno de esos huecos queda con su orificio como se pide. */
  works(cavities: readonly number[], tenths: number, { reach, minLeft }: Goal): boolean {
    const key = `${tenths}:${cavities.join()}`;
    let result = this.known.get(key);
    if (result === undefined) {
      const made = drillAll(this.drill, cavities, tenths / 10);
      release(made);
      const done = made.filter((p) => p !== null);
      result = done.length < made.length ? null : { raised: done.some((p) => p.where === 'raised'), leftShare: Math.min(...done.map((p) => p.leftShare)) };
      this.known.set(key, result);
    }
    return result !== null && result.leftShare >= minLeft && (reach === 'anywhere' || !result.raised);
  }
}

/**
 * Un radio en décimas bajo `ceiling` con el que un hueco queda con orificio; 0 si ninguno. Por mitades da casi siempre el
 * mayor con pocas pruebas, pero un radio puede servir aunque uno menor no (cambian los lugares que se prueban): «ninguno»
 * se dice solo tras recorrerlos todos.
 */
function largestTenths(trials: RadiusTrials, cavity: number, ceiling: number, goal: Goal): number {
  const smallest = MIN_RADIUS_MM * 10;
  let fits = smallest - 1, tooWide = ceiling;
  while (tooWide - fits > 1 && !trials.drill.exhausted) {
    const middle = Math.floor((fits + tooWide) / 2);
    if (trials.works([cavity], middle, goal)) fits = middle;
    else tooWide = middle;
  }
  if (fits >= smallest) return fits;
  if (goal.minLeft > 0) return 0;
  for (let tenths = ceiling - 1; tenths >= smallest && !trials.drill.exhausted; tenths--) {
    if (trials.works([cavity], tenths, goal)) return tenths;
  }
  return 0;
}

/** El radio con el que `affected` se resolverían, comprobado con todos los huecos de la pieza (`all`). */
function offerRadius(trials: RadiusTrials, all: readonly number[], affected: readonly number[], radiusMm: number, goal: Goal): OfferedRadius {
  // La primera décima que ya no es menor que el radio pedido (4,04 → 41, y se prueba desde 4,0).
  let tenths = Math.ceil(radiusMm * 10 - 1e-6);
  for (let i = 0; i < OFFER_TRIES; i++) {
    for (const cavity of affected) {
      tenths = largestTenths(trials, cavity, tenths + (cavity === affected[0] ? 0 : 1), goal);
      if (tenths === 0) return trials.drill.exhausted ? null : 0;
    }
    if (all.length === 1 || trials.works(all, tenths, goal)) return tenths / 10;
    if (trials.drill.exhausted) return null;
  }
  return null;
}

/** El radio que se ofrece para `affected`: el que menos debilita la pieza, en el primer alcance donde alguno sirve. */
function bestOffer(trials: RadiusTrials, all: readonly number[], affected: readonly number[], radiusMm: number, reaches: readonly Reach[]): OfferedRadius {
  // Con el radio menor ya pedido no se probó ningún otro.
  if (radiusMm <= MIN_RADIUS_MM) return null;
  for (const reach of reaches) {
    for (const minLeft of OFFERED_LEFT) {
      const found = offerRadius(trials, all, affected, radiusMm, { reach, minLeft });
      if (found !== 0) return found;
    }
  }
  return 0;
}

/** Lo que no vacían los orificios de esos huecos (mm³), vayan donde vayan. */
const pooledIn = (drill: DrainDrill, made: ReadonlyArray<Placement | null>, cavities: readonly number[]): number =>
  cavities.reduce((sum, i) => sum + (made[i] ? drill.poolsOf(i, made[i]).volumeMm3 : 0), 0);

/** El radio con el que los orificios de `raised` quedan abajo; no se ofrece si así se vacía menos que con el pedido. */
function lowerOffer(trials: RadiusTrials, all: readonly number[], raised: readonly number[], made: ReadonlyArray<Placement | null>, radiusMm: number): OfferedRadius {
  const offer = bestOffer(trials, all, raised, radiusMm, ['low']);
  if (!offer) return offer;
  return trials.poolsWith(all, raised, Math.round(offer * 10)) > pooledIn(trials.drill, made, raised) ? null : offer;
}

/** Los huecos que quedaron cerrados: los que no se pudo perforar (`cavities`) y, si la pieza tiene más (`voids`), también. */
function skippedOf(trials: RadiusTrials, all: readonly number[], cavities: readonly number[], voids: number, radiusMm: number): DrainOutcome['skipped'] {
  const count = Math.max(voids, cavities.length);
  if (count === 0) return null;
  // Para un resto suelto, o un hueco sin piso que medir, no hay un radio que se pueda prometer.
  const known = voids <= cavities.length && cavities.every((i) => trials.drill.hasFloor(i));
  return { count, offer: known ? bestOffer(trials, all, cavities, radiusMm, ['low', 'anywhere']) : null };
}

/** Lo que no vacían los orificios que quedaron abajo o al lado: de los que van más arriba ya se avisa eso. */
function poolsOf(drill: DrainDrill, made: ReadonlyArray<Placement | null>): Pools | null {
  const total: Pools = { count: 0, volumeMm3: 0 };
  made.forEach((placement, i) => {
    if (!placement || placement.where === 'raised') return;
    const { count, volumeMm3 } = drill.poolsOf(i, placement);
    total.count += count;
    total.volumeMm3 += volumeMm3;
  });
  return total.count > 0 ? total : null;
}

/**
 * La pieza con un orificio por cavidad (ver cabecera). Las componentes de volumen negativo no son huecos sino material
 * dentro de uno: no llevan orificio.
 */
export function drillDrains({ radiusMm, ...input }: DrillInput & { radiusMm: number }): DrainOutcome {
  const cavities = input.cavities.filter((c) => c.volume() > 0);
  const all = cavities.map((_, i) => i);
  const drill = new DrainDrill({ ...input, cavities });
  const trials = new RadiusTrials(drill);
  let made: Array<Placement | null> = [];
  let drained: Manifold | null = null;
  try {
    made = drillAll(drill, all, radiusMm);
    const done = made.filter((p) => p !== null);
    const raised = all.filter((i) => made[i]?.where === 'raised'), skipped = all.filter((i) => made[i] === null);
    const thinned = done.filter((p) => p.leftShare < 1);
    // Con varios orificios se restan juntos (menos cortes en la malla que uno tras otro).
    if (done.length === 1) drained = done[0].piece.solid;
    else if (done.length > 1) drained = scopedHandles((own) => input.closed.subtract(own(input.wasm.Manifold.union(done.map((p) => p.hole)))));
    return {
      drained,
      moved: done.filter((p) => p.where === 'beside').length,
      raised: raised.length > 0
        ? { count: raised.length, heightMm: Math.max(...raised.map((i) => made[i]!.raisedMm)), offer: lowerOffer(trials, all, raised, made, radiusMm) }
        : null,
      skipped: skippedOf(trials, all, skipped, drill.closedIn(drained ?? input.closed), radiusMm),
      pools: poolsOf(drill, made),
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
