/**
 * @file src/engine/cavityAssignment.ts
 * @description Qué parte lleva cada hueco de un sólido separado en cuerpos, también cuando varias partes se cruzan sin
 * unir. `cavityHosts` mira un solo vértice del hueco y elige la parte más chica que lo contiene: con dos cubos huecos
 * encimados, los dos huecos caen en el mismo cubo, el otro sale macizo y el volumen de la unión sale de más. Aquí se
 * corrige ese reparto:
 * 1. Si más de una parte podría contener el hueco, la elegida debe contenerlo entero, no solo uno de sus vértices.
 * 2. Dos huecos que se cruzan no pueden quedar en la misma parte: se busca un reparto en que cada uno esté en una parte
 *    que lo contiene y ninguno se cruce con otro de la suya. Cualquiera de esos repartos da el mismo sólido al unir: un
 *    punto queda con material si lo encierran más partes que huecos. Por eso basta con encontrar uno.
 * 3. Si no existe (dos huecos que se cruzan dentro de una sola parte), el modelo no dice qué volumen encierra: queda el
 *    reparto de `cavityHosts` y `undecided` cuenta esos huecos, para que quien informe un volumen lo dé como aproximado.
 * Las comprobaciones son booleanas, varias por vez, con un tope según el tamaño del modelo; lo que no se alcanza a
 * comprobar también queda en `undecided`. Sin huecos en común no hay booleanos y el resultado es el de `cavityHosts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Box, Manifold, ManifoldToplevel } from 'manifold-3d';
import { boxInside, enclosingShells, pointInsideShell } from './shellNesting';

export interface CavityAssignment {
  /** Para cada cuerpo, el que lo lleva (como `cavityHosts`). */
  host: Int32Array;
  /** Huecos sin parte segura (se cruzan con otro de la misma, se salen de ella o pasan un tope): el volumen es aproximado. */
  undecided: number;
}

/** Triángulos que se operan como máximo, en total (≈ 1 µs cada uno): lo que sea mayor entre esto y tantas veces los del modelo. */
const MIN_BOOLEAN_TRIANGLES = 3e6;
const MODEL_PASSES = 4;
/** Parte del hueco menor que dos deben compartir para que se crucen: menos es ruido de caras que se tocan. */
const CROSSING_REL = 1e-5;
const CROSSING_MIN_MM3 = 1e-6;
/** Topes del reparto: huecos ligados, pares a comprobar uno por uno y pasos de la búsqueda. Sobre ellos, sin decidir. */
const MAX_LINKED_HOLES = 1000;
const MAX_PAIR_CHECKS = 2000;
const MAX_SEARCH_STEPS = 20_000;

/**
 * Para cada cuerpo de `comps` (de `decompose()`), el índice del cuerpo que lo lleva: él mismo si su volumen no es
 * negativo, o el de volumen positivo más chico que contiene un punto de la cavidad (`shellNesting.ts`). Una cavidad sin
 * cuerpo que la encierre se lleva a sí misma. Con partes que se cruzan puede equivocarse: ver `assignCavities`.
 */
export function cavityHosts(comps: readonly Manifold[], volumes: readonly number[] = comps.map((c) => c.volume())): Int32Array {
  if (!volumes.some((v) => v < 0)) return Int32Array.from(comps, (_, i) => i);
  return enclosingShells({
    volumes,
    boxes: comps.map((c) => c.boundingBox()),
    pointOf: (h) => Array.from(comps[h].getMesh().vertProperties.subarray(0, 3)),
    contains: (i, p) => {
      const g = comps[i].getMesh();
      return pointInsideShell(g.vertProperties, g.numProp, g.triVerts, p);
    },
  });
}

/** La cavidad `hole` (volumen negativo) rellena: la misma cáscara con los triángulos al revés, con sus grupos. */
export function filledCavity(wasm: ManifoldToplevel, hole: Manifold): Manifold {
  const g = hole.getMesh();
  const triVerts = Uint32Array.from(g.triVerts);
  for (let i = 0; i < triVerts.length; i += 3) [triVerts[i + 1], triVerts[i + 2]] = [triVerts[i + 2], triVerts[i + 1]];
  const mesh = new wasm.Mesh({ numProp: g.numProp, vertProperties: g.vertProperties, triVerts, runIndex: g.runIndex, runOriginalID: g.runOriginalID });
  return new wasm.Manifold(mesh);
}

const boxesShareVolume = (a: Box, b: Box): boolean => [0, 1, 2].every((k) => a.min[k] < b.max[k] && b.min[k] < a.max[k]);
const crossingTolerance = (v: number, u: number): number => Math.max(CROSSING_MIN_MM3, CROSSING_REL * Math.min(Math.abs(v), Math.abs(u)));

/** El volumen del sólido que arma `build`, liberando lo temporal también si una booleana lanza. */
function volumeOf(build: (own: (m: Manifold) => Manifold) => Manifold): number {
  const temps: Manifold[] = [];
  try {
    return build((m) => (temps.push(m), m)).volume();
  } finally {
    for (const m of temps) m.delete();
  }
}

/** Datos de un reparto en curso, con los sólidos temporales que hay que liberar. */
class Sharing {
  readonly boxes: Box[];
  private readonly positives: number[];
  private readonly fills = new Map<number, Manifold>();
  private readonly pairs = new Map<string, boolean>();
  /** Por parte, los huecos ya comprobados: si los contiene. */
  private readonly inside = new Map<number, Map<number, boolean>>();
  private checks = 0;
  private trianglesLeft: number;

  constructor(private readonly wasm: ManifoldToplevel, private readonly comps: readonly Manifold[], private readonly volumes: readonly number[]) {
    this.boxes = comps.map((c) => c.boundingBox());
    this.positives = comps.map((_, i) => i).filter((i) => volumes[i] > 0);
    this.trianglesLeft = Math.max(MIN_BOOLEAN_TRIANGLES, MODEL_PASSES * comps.reduce((sum, c) => sum + c.numTri(), 0));
  }

  /** El hueco como sólido. */
  fill(h: number): Manifold {
    let m = this.fills.get(h);
    if (!m) this.fills.set(h, (m = filledCavity(this.wasm, this.comps[h])));
    return m;
  }

  /** Partes cuya caja contiene la del hueco: condición necesaria para llevarlo. */
  byBox(h: number): number[] {
    return this.positives.filter((i) => boxInside(this.boxes[h], this.boxes[i]));
  }

  /** Descuenta lo que cuesta operar esos cuerpos; false si ya no alcanza. */
  private spend(bodies: readonly number[]): boolean {
    this.trianglesLeft -= bodies.reduce((sum, i) => sum + this.comps[i].numTri(), 0);
    return this.trianglesLeft >= 0;
  }

  /**
   * Comprueba cuáles de `holes` caben enteros en la parte `i`: todos de una vez y, si algo se sale, por mitades. false si
   * se llega al tope.
   */
  private check(i: number, holes: readonly number[], known: Map<number, boolean>): boolean {
    if (holes.length === 0) return true;
    if (!this.spend([i, ...holes])) return false;
    const fills = holes.map((h) => this.fill(h));
    const outside = volumeOf((own) => own((fills.length > 1 ? own(this.wasm.Manifold.union(fills)) : fills[0]).subtract(this.comps[i])));
    const smallest = Math.min(...holes.map((h) => Math.abs(this.volumes[h])));
    const fits = outside <= crossingTolerance(smallest, smallest);
    if (fits || holes.length === 1) {
      for (const h of holes) known.set(h, fits);
      return true;
    }
    const half = holes.length >> 1;
    return this.check(i, holes.slice(0, half), known) && this.check(i, holes.slice(half), known);
  }

  /** Si la parte `i` contiene el hueco `h`; `null` si se llegó al tope. `together`: otros que se van a preguntar. */
  contains(i: number, h: number, together: readonly number[] = [h]): boolean | null {
    let known = this.inside.get(i);
    if (!known) this.inside.set(i, (known = new Map<number, boolean>()));
    if (!known.has(h)) this.check(i, together.filter((k) => !known.has(k) && boxInside(this.boxes[k], this.boxes[i])), known);
    return known.get(h) ?? null;
  }

  /** Partes que contienen el hueco: primero la que lo tiene más centrado y, empatadas, la más chica. `null` sobre el tope. */
  hostsFor(h: number, together: readonly number[]): number[] | null {
    const offCenter = (i: number) => Math.hypot(...[0, 1, 2].map((k) => {
      const [a, b] = [this.boxes[i], this.boxes[h]];
      return (a.min[k] + a.max[k] - b.min[k] - b.max[k]) / 2;
    }));
    const candidates = this.byBox(h);
    const answers = candidates.map((i) => this.contains(i, h, together));
    if (answers.includes(null)) return null;
    return candidates.filter((_, n) => answers[n]).sort((p, q) => offCenter(p) - offCenter(q) || this.volumes[p] - this.volumes[q]);
  }

  /** Si dos huecos comparten volumen; `null` sobre el tope de comprobaciones. */
  cross(h: number, k: number): boolean | null {
    if (!boxesShareVolume(this.boxes[h], this.boxes[k])) return false;
    const key = h < k ? `${h}|${k}` : `${k}|${h}`;
    const known = this.pairs.get(key);
    if (known !== undefined) return known;
    if (++this.checks > MAX_PAIR_CHECKS || !this.spend([h, k])) return null;
    const common = volumeOf((own) => own(this.fill(h).intersect(this.fill(k))));
    const crossing = common > crossingTolerance(this.volumes[h], this.volumes[k]);
    this.pairs.set(key, crossing);
    return crossing;
  }

  /** Los de `holes` cuya caja comparte volumen con la de otro, barriendo en X para no comparar todos contra todos. */
  private withSharedBox(holes: readonly number[]): number[] {
    const order = [...holes].sort((p, q) => this.boxes[p].min[0] - this.boxes[q].min[0]);
    const touching = new Set<number>();
    let open: number[] = [];
    for (const h of order) {
      open = open.filter((k) => this.boxes[k].max[0] > this.boxes[h].min[0]);
      for (const k of open) if (boxesShareVolume(this.boxes[h], this.boxes[k])) touching.add(h).add(k);
      open.push(h);
    }
    return holes.filter((h) => touching.has(h));
  }

  /** Si alguno de `holes` se cruza con otro: con una sola unión, sin mirar par por par. Fuera del tope: se pide una vez por parte. */
  anyCross(holes: readonly number[]): boolean {
    const touching = this.withSharedBox(holes);
    if (touching.length < 2) return false;
    const union = volumeOf((own) => own(this.wasm.Manifold.union(touching.map((h) => this.fill(h)))));
    const sum = touching.reduce((s, h) => s + Math.abs(this.volumes[h]), 0);
    const smallest = touching.reduce((s, h) => Math.min(s, Math.abs(this.volumes[h])), Infinity);
    return sum - union > crossingTolerance(smallest, smallest);
  }

  dispose(): void {
    for (const m of this.fills.values()) m.delete();
  }
}

function groupByHost(host: Int32Array, holes: readonly number[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const h of holes) {
    if (host[h] === h) continue;
    const group = out.get(host[h]);
    if (group) group.push(h);
    else out.set(host[h], [h]);
  }
  return out;
}

/** Huecos ligados a `seed` por las partes que los podrían llevar, con esas partes. `null` sobre algún tope. */
function linkedHoles(seed: readonly number[], byHost: Map<number, number[]>, options: (h: number) => number[] | null): Map<number, number[]> | null {
  const found = new Map<number, number[]>();
  const queue = [...seed];
  while (queue.length > 0) {
    const h = queue.pop()!;
    if (found.has(h)) continue;
    if (found.size === MAX_LINKED_HOLES) return null;
    const hosts = options(h);
    if (!hosts) return null;
    found.set(h, hosts);
    for (const i of hosts) for (const k of byHost.get(i) ?? []) if (!found.has(k)) queue.push(k);
  }
  return found;
}

/** Reparte los huecos de `options` sin que dos que se cruzan compartan parte. `null` si no hay cómo (o sobre el tope). */
function shareOut(options: Map<number, number[]>, cross: (h: number, k: number) => boolean | null): Map<number, number> | null {
  const order = [...options.keys()].sort((p, q) => options.get(p)!.length - options.get(q)!.length || p - q);
  const chosen = new Map<number, number>();
  let steps = 0;
  const place = (n: number): boolean => {
    if (n === order.length) return true;
    const h = order[n];
    for (const i of options.get(h)!) {
      if (++steps > MAX_SEARCH_STEPS) return false;
      // Sobre el tope de comprobaciones (`null`) se toma como cruce: antes sin decidir que mal repartido.
      if ([...chosen].some(([k, at]) => at === i && cross(h, k) !== false)) continue;
      chosen.set(h, i);
      if (place(n + 1)) return true;
      chosen.delete(h);
    }
    return false;
  };
  return place(0) ? chosen : null;
}

/** Reparto de los huecos de `comps` (de `decompose()`) entre los cuerpos que los encierran (ver cabecera). No libera `comps`. */
export function assignCavities(
  wasm: ManifoldToplevel, comps: readonly Manifold[], volumes: readonly number[] = comps.map((c) => c.volume()),
): CavityAssignment {
  const host = cavityHosts(comps, volumes);
  const holes = comps.map((_, i) => i).filter((i) => volumes[i] < 0);
  if (holes.length === 0) return { host, undecided: 0 };
  const sharing = new Sharing(wasm, comps, volumes);
  try {
    const undecided = new Set<number>();
    const doubtful = holes.filter((h) => host[h] !== h && sharing.byBox(h).length > 1);
    for (const [first, together] of groupByHost(host, doubtful)) {
      for (const h of together) {
        // La más chica que lo contiene entero; `null` si se llega al tope antes de encontrarla.
        const others = sharing.byBox(h).filter((i) => i !== first).sort((p, q) => volumes[p] - volumes[q]);
        let fits = sharing.contains(first, h, together);
        for (let n = 0; fits === false && n < others.length; n++) if ((fits = sharing.contains(others[n], h))) host[h] = others[n];
        if (!fits) undecided.add(h);
      }
    }
    const settled = new Set<number>();
    let groups = groupByHost(host, holes);
    for (const part of [...groups.keys()]) {
      // Los de ahora: un reparto anterior pudo traer o llevarse huecos de esta parte.
      const together = groups.get(part) ?? [];
      if (together.some((h) => settled.has(h)) || !sharing.anyCross(together)) continue;
      const options = linkedHoles(together, groups, (h) => sharing.hostsFor(h, holes));
      for (const h of options?.keys() ?? together) settled.add(h);
      const found = options && shareOut(options, (h, k) => sharing.cross(h, k));
      if (found) {
        for (const [h, i] of found) host[h] = i;
        groups = groupByHost(host, holes);
      } else {
        // Se sabe que alguno se cruza (`anyCross`): nunca queda en 0, aunque cada par por separado sea ruido.
        const crossed = together.filter((h) => together.some((k) => k !== h && sharing.cross(h, k) !== false));
        for (const h of crossed.length > 0 ? crossed : together.slice(0, 1)) undecided.add(h);
      }
    }
    return { host, undecided: undecided.size };
  } finally {
    sharing.dispose();
  }
}
