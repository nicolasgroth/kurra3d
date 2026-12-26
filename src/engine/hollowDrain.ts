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
import { MIN_POOL_MM3, type Pools } from './drainPools';
import { DrainDrill, MIN_RADIUS_MM, type DrillInput, type Placement } from './drainDrill';

/** Lo que tiene que quedarle a cada columna o pata con el radio ofrecido: si se puede todo; si no, cada vez menos. */
const OFFERED_LEFT = [1, 0.7, 0] as const;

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
  /**
   * Orificios que solo cabían más arriba: bajo ellos el hueco no se vacía. `heightMm`: el que quedó más arriba. Un grupo por
   * radio ofrecido.
   */
  raised: Array<{ count: number; heightMm: number; offer: OfferedRadius }>;
  /** Huecos que quedan cerrados, también los restos sueltos que deja el ahuecado en un hueco muy bajo. Un grupo por radio. */
  skipped: Array<{ count: number; offer: OfferedRadius }>;
  /** Zonas bajas (otras patas) que no se vacían por el orificio de su hueco, sin contar los que quedaron más arriba. */
  pools: Pools | null;
  /**
   * Orificios que le quitan sección a una columna, una pata o una barra sin cortarla, o al piso de la pieza (`isFloor`).
   * `leftShare`: la que menos conserva.
   */
  thinned: Array<{ count: number; leftShare: number; isFloor: boolean }>;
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
  for (const { count, heightMm, offer } of raised) out.push(engineWarning('HOLLOW_DRAIN_ABOVE', { count, height: Math.round(heightMm * 10) / 10, ...offerParams(offer) }));
  for (const { count, offer } of skipped) out.push(engineWarning('HOLLOW_DRAIN_SKIPPED', { count, radius: radiusMm, ...offerParams(offer) }));
  if (pools) out.push(engineWarning('HOLLOW_DRAIN_POOLS', { count: pools.count, pooledMm3: Math.round(pools.volumeMm3 / 10) * 10 }));
  for (const { count, leftShare, isFloor } of thinned) {
    out.push(engineWarning('HOLLOW_DRAIN_THINNED', { count, left: Math.floor(leftShare * 100), ...(isFloor ? { reason: 'floor' } : {}) }));
  }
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

/** Cómo quedó un orificio, sin su geometría; `null` si no se hizo. */
type Result = Pick<Placement, 'where' | 'leftShare'> | null;

const meets = (result: Result, { reach, minLeft }: Goal): boolean =>
  result !== null && result.leftShare >= minLeft && (reach === 'anywhere' || result.where !== 'raised');

/** Si un hueco por el que no se preguntó no queda peor que ahora: lo que hoy no cumple no se le exige. */
const isNoWorse = (result: Result, now: Result, minLeft: number): boolean =>
  now === null || meets(result, { reach: now.where === 'raised' ? 'anywhere' : 'low', minLeft: Math.min(minLeft, now.leftShare) });

/** Lo que daría repetir el ahuecado con otros radios, probado una vez por radio y conjunto de huecos. */
class RadiusTrials {
  private readonly known = new Map<string, readonly Result[]>();
  /** Lo que quedaría sin vaciar en toda la pieza con cada radio (décimas); `null` si se llegó al tope y falta un orificio. */
  private readonly left = new Map<number, number | null>();

  /** `made`: los orificios que quedaron con el radio pedido, uno por hueco. */
  constructor(readonly drill: DrainDrill, private readonly made: ReadonlyArray<Placement | null>, readonly radiusMm: number) {}

  private get all(): number[] {
    return this.made.map((_, i) => i);
  }

  private results(cavities: readonly number[], tenths: number): readonly Result[] {
    const key = `${tenths}:${cavities.join()}`;
    let found = this.known.get(key);
    if (!found) {
      const made = drillAll(this.drill, cavities, tenths / 10);
      release(made);
      this.known.set(key, found = made.map((p) => p && { where: p.where, leftShare: p.leftShare }));
    }
    return found;
  }

  /** Si con `tenths` décimas los orificios de `wanted` quedan como se pide y ninguno de los demás queda peor que ahora. */
  works(wanted: readonly number[], tenths: number, goal: Goal): boolean {
    const suits = (result: Result, i: number): boolean => (wanted.includes(i) ? meets(result, goal) : isNoWorse(result, this.made[i], goal.minLeft));
    // De a uno se descarta antes; lo que vale es todos juntos, que es lo que pasará al repetir.
    const others = this.all.filter((i) => !wanted.includes(i) && this.made[i] !== null);
    return [...wanted, ...others].every((i) => suits(this.results([i], tenths)[0], i))
      && (this.made.length === 1 || this.results(this.all, tenths).every(suits));
  }

  /** Si al repetir con `tenths` décimas queda más sin vaciar que ahora, sumando todos los huecos de la pieza. */
  drainsLess(tenths: number): boolean {
    let left = this.left.get(tenths);
    if (left === undefined) this.left.set(tenths, left = this.leftWith(tenths));
    return left === null || left > leftIn(this.drill, this.made) + MIN_POOL_MM3;
  }

  private leftWith(tenths: number): number | null {
    const again = drillAll(this.drill, this.all, tenths / 10);
    try {
      // Si falta uno porque se llegó al tope, no se sabe cuánto quedaría.
      return this.drill.exhausted && again.includes(null) ? null : leftIn(this.drill, again);
    } finally {
      release(again);
    }
  }
}

/** Lo que queda sin vaciar en la pieza (mm³): lo que no vacía cada orificio, vaya donde vaya, y los huecos que no tienen. */
const leftIn = (drill: DrainDrill, made: ReadonlyArray<Placement | null>): number =>
  made.reduce((sum, placement, i) => sum + (placement ? drill.poolsOf(i, placement).volumeMm3 : drill.volumeOf(i)), 0);

/**
 * Un radio en décimas, menor que el pedido, con el que `wanted` se resuelven; 0 si ninguno. Por mitades da casi siempre el
 * mayor con pocas pruebas, pero un radio puede servir aunque uno menor no (cambian los lugares que se prueban): «ninguno»
 * se dice solo tras recorrerlos todos.
 */
function largestTenths(trials: RadiusTrials, wanted: readonly number[], goal: Goal): number {
  // La primera décima que ya no es menor que el radio pedido (4,04 → 41, y se prueba desde 4,0).
  const smallest = MIN_RADIUS_MM * 10, ceiling = Math.ceil(trials.radiusMm * 10 - 1e-6);
  let fits = smallest - 1, tooWide = ceiling;
  while (tooWide - fits > 1 && !trials.drill.exhausted) {
    const middle = Math.floor((fits + tooWide) / 2);
    if (trials.works(wanted, middle, goal)) fits = middle;
    else tooWide = middle;
  }
  if (fits >= smallest) return fits;
  if (goal.minLeft > 0) return 0;
  for (let tenths = ceiling - 1; tenths >= smallest && !trials.drill.exhausted; tenths--) {
    if (trials.works(wanted, tenths, goal)) return tenths;
  }
  return 0;
}

/**
 * El radio que se ofrece para `wanted`: el que menos debilita la pieza, en el primer alcance donde alguno sirve. Si con él
 * la pieza se vacía menos que con el pedido se sigue buscando; `null` si solo había de esos.
 */
function bestOffer(trials: RadiusTrials, wanted: readonly number[], reaches: readonly Reach[]): OfferedRadius {
  // Con el radio menor ya pedido no se probó ningún otro.
  if (trials.radiusMm <= MIN_RADIUS_MM) return null;
  let isWorse = false;
  for (const reach of reaches) {
    for (const minLeft of OFFERED_LEFT) {
      const tenths = largestTenths(trials, wanted, { reach, minLeft });
      if (tenths > 0 && !trials.drainsLess(tenths)) return tenths / 10;
      isWorse ||= tenths > 0;
      if (trials.drill.exhausted) return null;
    }
  }
  return isWorse ? null : 0;
}

/** Huecos que se resuelven con el mismo radio. */
interface OfferGroup { cavities: number[]; offer: OfferedRadius }

/**
 * El radio que resuelve todos esos huecos a la vez; si no hay, el de cada uno, para que el que no se puede no tape a los
 * demás. La búsqueda por mitades puede saltarse uno: el que sirvió para un hueco se prueba también en los otros.
 */
function offersFor(trials: RadiusTrials, cavities: number[], reaches: readonly Reach[]): OfferGroup[] {
  if (cavities.length === 0) return [];
  const together = bestOffer(trials, cavities, reaches);
  if (together || cavities.length === 1) return [{ cavities, offer: together }];
  const each = cavities.map((i) => bestOffer(trials, [i], reaches));
  const found = [...new Set(each)].filter((offer) => offer !== null && offer > 0) as number[];
  const solves = (wanted: readonly number[], offer: number): boolean => reaches.some((reach) => trials.works(wanted, Math.round(offer * 10), { reach, minLeft: 0 }));
  const shared = found.find((offer) => solves(cavities, offer));
  if (shared) return [{ cavities, offer: shared }];
  const groups = new Map<OfferedRadius, number[]>();
  cavities.forEach((i, k) => {
    const offer = each[k] || (found.find((other) => solves([i], other)) ?? each[k]);
    groups.set(offer, [...groups.get(offer) ?? [], i]);
  });
  return [...groups].map(([offer, group]) => ({ cavities: group, offer }));
}

/** Los huecos que quedaron cerrados: los que no se pudo perforar (`cavities`) y, si la pieza tiene más (`voids`), también. */
function skippedOf(trials: RadiusTrials, cavities: readonly number[], voids: number): DrainOutcome['skipped'] {
  const measured = cavities.filter((i) => trials.drill.hasFloor(i));
  const out = offersFor(trials, measured, ['low', 'anywhere']).map((g) => ({ count: g.cavities.length, offer: g.offer }));
  // Para un resto suelto, o un hueco sin piso que medir, no hay un radio que se pueda prometer.
  const unknown = Math.max(voids, cavities.length) - measured.length;
  if (unknown === 0) return out;
  const same = out.find((g) => g.offer === null);
  if (same) same.count += unknown;
  else out.push({ count: unknown, offer: null });
  return out;
}

/** Los orificios que le quitan sección a la pieza, por lo que adelgazan: una parte angosta o el piso. */
function thinnedOf(made: readonly Placement[]): DrainOutcome['thinned'] {
  return [false, true].flatMap((isFloor) => {
    const some = made.filter((p) => p.leftShare < 1 && p.thinsFloor === isFloor);
    return some.length > 0 ? [{ count: some.length, leftShare: Math.min(...some.map((p) => p.leftShare)), isFloor }] : [];
  });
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
  let made: Array<Placement | null> = [];
  let drained: Manifold | null = null;
  try {
    made = drillAll(drill, all, radiusMm);
    const done = made.filter((p) => p !== null);
    const raised = all.filter((i) => made[i]?.where === 'raised'), skipped = all.filter((i) => made[i] === null);
    const trials = new RadiusTrials(drill, made, radiusMm);
    // Con varios orificios se restan juntos (menos cortes en la malla que uno tras otro).
    if (done.length === 1) drained = done[0].piece.solid;
    else if (done.length > 1) drained = scopedHandles((own) => input.closed.subtract(own(input.wasm.Manifold.union(done.map((p) => p.hole)))));
    return {
      drained,
      moved: done.filter((p) => p.where === 'beside').length,
      raised: offersFor(trials, raised, ['low'])
        .map(({ cavities: group, offer }) => ({ count: group.length, heightMm: Math.max(...group.map((i) => made[i]!.raisedMm)), offer })),
      skipped: skippedOf(trials, skipped, drill.closedIn(drained ?? input.closed)),
      pools: poolsOf(drill, made),
      thinned: thinnedOf(done),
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
