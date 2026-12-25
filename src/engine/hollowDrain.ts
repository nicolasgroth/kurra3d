/**
 * @file src/engine/hollowDrain.ts
 * @description Orificios de drenaje del ahuecado: uno por cavidad, vertical y hacia la cama según el giro de la pieza.
 * Todo se calcula en el marco de impresión (Z de Manifold = altura sobre la cama). La zona más baja de la cavidad es su
 * sección horizontal a ras del fondo (`slice`), y el orificio va en su centro; si el centroide no sirve (piso en L, en
 * anillo, en islas) va en el punto con más espacio libre (centro del mayor círculo inscrito, por erosión de la sección).
 * Si ahí el radio no cabe entre las paredes, se corre lo justo hacia donde sí cabe, sin dejar de cubrir el fondo.
 * Un orificio que se llevaría algo más que la pared (`drainClearance.ts`), que cortaría una pata, una columna, un tallo o un
 * cuello, también huecos (`drainSections.ts`), que cambiaría la cantidad de cuerpos o que acortaría la pieza no se hace ahí: se prueba en otro punto despejado del piso y,
 * si no hay cerca del fondo, más arriba, y se informa que lo de abajo no se vacía. Si no cabe en ninguna parte, el hueco
 * queda sin orificio y se informa qué radio sí cabría.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { CrossSection, Manifold, ManifoldToplevel, Mat4, Mesh } from 'manifold-3d';
import type { Vec3 } from '../types/kura';
import { drainFloor, drainStart, lowestInDisc, type FloorSpot } from './drainClearance';
import { boreCutsPart } from './drainSections';

type Own = <T extends Manifold>(m: T) => T;
type Pt = [number, number];
type Polygons = Pt[][];

/** Segmentos del cilindro del orificio. */
const HOLE_SEGMENTS = 24;
/** Cuánto entra el orificio en la cavidad sobre su punto más bajo (mm), como máximo. */
const INTO_CAVITY_MM = 1;
/**
 * Alturas sobre el fondo (mm) donde se mira la sección. La primera define la zona más baja (por encima del ruido de la
 * grilla del offset); las demás, solo si el radio no cabe en ella (arista, piso inclinado).
 */
const SLICE_LEVELS_MM = [0.1, 0.2, 0.4, 0.7, INTO_CAVITY_MM] as const;
/** Aire entre el orificio y la pared al correrlo (mm): que no la roce por redondeo. */
const WALL_MARGIN_MM = 0.02;
/** Sin espacio para el radio, el centroide sirve si tiene al menos esta fracción del espacio libre máximo. */
const CENTROID_MIN_FREE = 0.8;
const EROSION_STEPS = 14;
const ARC_SEGMENTS = 64;

/** Volumen desde el que un pedazo cuenta como cuerpo (mm³, y fracción de la pieza): menos es una astilla de la resta. */
const MIN_BODY_MM3 = 1;
const MIN_BODY_REL = 1e-5;
/** Altura sobre el fondo del hueco (en espesores) donde se busca otro lugar antes de mirar todo el piso. */
const NEAR_FLOOR_WALLS = 2;
/** Altura (en espesores) desde la que un orificio corrido ya deja una parte del hueco sin vaciar, y se dice. */
const RAISED_WALLS = 1;
/** Otros lugares del piso que se prueban cuando el fondo no sirve, además del más despejado de todos. */
const MAX_ALTERNATIVES = 3;
/** Pasos de altura con que se comparan dos lugares del piso (mm): dentro del mismo, gana el más despejado. */
const FLOOR_STEP_MM = 0.25;
/** Radio menor que se ofrece como alternativa (mm): el mínimo del panel; uno menor no drena. */
const MIN_OFFERED_RADIUS_MM = 1;
const OFFER_TRIES = 4;
const OFFER_SHRINK = 0.85;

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

const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Centroide con los agujeros descontados (contornos con orientación opuesta). */
function centroid(polys: Polygons): Pt {
  const o = polys[0][0];
  let area = 0, x = 0, y = 0;
  for (const p of polys) {
    for (let i = 0; i < p.length; i++) {
      const a: Pt = [p[i][0] - o[0], p[i][1] - o[1]];
      const q = p[(i + 1) % p.length];
      const b: Pt = [q[0] - o[0], q[1] - o[1]];
      const c = cross(a, b);
      area += c;
      x += (a[0] + b[0]) * c;
      y += (a[1] + b[1]) * c;
    }
  }
  return Math.abs(area) < 1e-12 ? [o[0], o[1]] : [o[0] + x / (3 * area), o[1] + y / (3 * area)];
}

/** Si `p` está dentro (paridad de cruces) y el punto del borde más cercano a él. */
function locate(polys: Polygons, p: Pt): { inside: boolean; nearest: Pt } {
  let inside = false;
  let nearest: Pt = polys[0][0];
  let best = Infinity;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
      const q: Pt = [a[0] + t * dx, a[1] + t * dy];
      const d = dist(p, q);
      if (d < best) {
        best = d;
        nearest = q;
      }
    }
  }
  return { inside, nearest };
}

/** `p` si está dentro de la región; si no, el punto de la región más cercano a él. */
function closestInside(polys: Polygons, p: Pt): Pt {
  const { inside, nearest } = locate(polys, p);
  return inside ? p : nearest;
}

/** Contornos de `region` encogida `by` mm: los centros posibles de un círculo de ese radio. Vacío si no cabe. */
function eroded(region: CrossSection, by: number): Polygons {
  const inner = region.offset(-by, 'Round', 2, ARC_SEGMENTS);
  try {
    return inner.isEmpty() ? [] : (inner.toPolygons() as Polygons);
  } finally {
    inner.delete();
  }
}

/** Centro del mayor círculo que cabe en la región, y su radio. */
function widestSpot(region: CrossSection): { at: Pt; free: number } {
  const b = region.bounds();
  let lo = 0, hi = Math.min(b.max[0] - b.min[0], b.max[1] - b.min[1]) / 2;
  let left = region.toPolygons() as Polygons;
  for (let i = 0; i < EROSION_STEPS; i++) {
    const mid = (lo + hi) / 2;
    const next = eroded(region, mid);
    if (next.length > 0) {
      lo = mid;
      left = next;
    } else {
      hi = mid;
    }
  }
  // Lo que queda puede ser un punto por pata o un anillo delgado: se toma un punto que esté en uno de sus pedazos.
  return { at: closestInside(left, centroid(left)), free: lo };
}

/** Centro de la zona más baja: el centroide de la región si tiene espacio libre; si no, su punto más amplio. */
function regionCenter(region: CrossSection, radiusMm: number): Pt {
  const polys = region.toPolygons() as Polygons;
  const c = centroid(polys);
  const { inside, nearest } = locate(polys, c);
  const free = inside ? dist(c, nearest) : 0;
  if (free >= radiusMm) return c;
  const widest = widestSpot(region);
  return free >= Math.min(radiusMm, CENTROID_MIN_FREE * widest.free) ? c : widest.at;
}

/**
 * Dónde va el orificio de una cavidad (marco de impresión): centro [x, y], altura hasta donde entra y cuánto es eso sobre
 * el fondo. `null` si no hay cavidad que drenar.
 */
function drainSpot(cavity: Manifold, radiusMm: number): { at: Pt; topZ: number; intoMm: number } | null {
  const box = cavity.boundingBox();
  const low = box.min[2];
  const into = Math.min(INTO_CAVITY_MM, (box.max[2] - low) * 0.5);
  let target: Pt | null = null;
  for (const level of SLICE_LEVELS_MM) {
    const region = cavity.slice(low + Math.min(level, into));
    try {
      if (region.isEmpty()) continue;
      target ??= regionCenter(region, radiusMm);
      const centers = eroded(region, radiusMm + WALL_MARGIN_MM);
      if (centers.length > 0) {
        const at = closestInside(centers, target);
        // Más lejos que su radio dejaría de cubrir el fondo: mejor rozar la pared que no drenar.
        if (dist(at, target) <= radiusMm) return { at, topZ: low + into, intoMm: into };
      }
    } finally {
      region.delete();
    }
    if (level >= into) break;
  }
  return target && { at: target, topZ: low + into, intoMm: into };
}

type Spot = NonNullable<ReturnType<typeof drainSpot>>;

/** Lo que hace falta para perforar. `closed`: la pieza ahuecada sin orificios (espacio escalado sin girar). */
export interface DrainRequest {
  wasm: ManifoldToplevel;
  closed: Manifold;
  cavities: readonly Manifold[];
  frame: PrintFrame;
  radiusMm: number;
  /** Espesor de pared esperado (mm), con lo que engrosa la rejilla en piezas grandes. */
  wallMm: number;
  own: Own;
}

/** Orificios que quedaron más arriba del fondo de su hueco. */
export interface RaisedDrains {
  count: number;
  /** Cuánto sobre el punto más bajo de su hueco quedó el más alto (mm). */
  heightMm: number;
  /** Radio (mm) con el que todos cabrían abajo; 0 si en alguno no cabe ninguno. */
  maxRadiusMm: number;
}

export interface DrainOutcome {
  /** La pieza con sus orificios; `null` si no se hizo ninguno. */
  drained: Manifold | null;
  /** Orificios que no van en el punto más bajo de su hueco para no cortar la pieza, pero sí junto a él. */
  moved: number;
  /** Orificios que solo cabían más arriba: bajo ellos el hueco no se vacía. `null` si no hay. */
  raised: RaisedDrains | null;
  /** Huecos sin orificio: en ninguna parte del piso atravesaría solo la pared. */
  skipped: number;
  /** Radio (mm) con el que cabría un orificio en cada hueco sin él; 0 si en alguno no cabe ninguno. */
  maxRadiusMm: number;
}

/** Cuerpos (sin huecos ni astillas) y altura más baja de la pieza en el marco de impresión. */
function shapeOf(m: Manifold, frame: PrintFrame): { bodies: number; bottomZ: number } {
  const minVolume = Math.max(MIN_BODY_MM3, MIN_BODY_REL * Math.abs(m.volume()));
  const parts = m.decompose();
  let bodies = 0;
  for (const p of parts) {
    if (p.volume() > minVolume) bodies++;
    p.delete();
  }
  const placed = m.transform(frame.toPrint);
  const bottomZ = placed.boundingBox().min[2];
  placed.delete();
  return { bodies, bottomZ };
}

/** Piso de un hueco: su malla (marco de impresión) y dónde podría ir el orificio. */
interface Floor { mesh: Mesh; spots: FloorSpot[] }

/**
 * Los puntos más bajos y despejados del piso donde cabe `radiusMm`, separados entre sí al menos un radio, y al final el más
 * despejado de todo el piso: los más bajos pueden estar todos sobre patas.
 */
function clearSpots({ mesh, spots: floor }: Floor, radiusMm: number, intoMm: number): Spot[] {
  const level = (f: FloorSpot) => Math.round(f.floorZ / FLOOR_STEP_MM);
  const fitting = floor.filter((f) => f.freeMm >= radiusMm + WALL_MARGIN_MM).sort((p, q) => level(p) - level(q) || q.freeMm - p.freeMm);
  const out: Spot[] = [];
  const add = ({ at }: FloorSpot) => {
    if (out.some((s) => dist(s.at, at) < radiusMm)) return;
    out.push({ at, topZ: lowestInDisc(mesh, at, radiusMm) + intoMm, intoMm });
  };
  for (const spot of fitting) {
    if (out.length === MAX_ALTERNATIVES) break;
    add(spot);
  }
  if (fitting.length > 0) add(fitting.reduce((best, f) => (f.freeMm > best.freeMm ? f : best)));
  return out;
}

/** Perfora un hueco tras otro, revisando cada orificio contra la pieza con los anteriores. */
class Drill {
  private readonly body: Mesh;
  private readonly placed: Manifold;
  private readonly before: ReturnType<typeof shapeOf>;
  readonly holes: Manifold[] = [];
  current: Manifold;

  constructor(private readonly q: DrainRequest) {
    this.placed = q.own(q.closed.transform(q.frame.toPrint));
    this.body = this.placed.getMesh();
    this.before = shapeOf(q.closed, q.frame);
    this.current = q.closed;
  }

  /** Cilindro (marco de impresión) desde `startZ`, o desde debajo de la pieza, hasta dentro de la cavidad. */
  private cylinder({ at, topZ }: Spot, radiusMm: number, startZ = -Infinity): Manifold {
    const { wasm, own } = this.q;
    const from = Math.max(startZ, this.before.bottomZ - 1);
    return own(own(wasm.Manifold.cylinder(topZ - from, radiusMm, radiusMm, HOLE_SEGMENTS, false)).translate([at[0], at[1], from]));
  }

  /** La pieza con el orificio, o `null` si se llevaría algo más que la pared. */
  attempt(spot: Spot, radiusMm: number): { hole: Manifold; result: Manifold } | null {
    const startZ = drainStart(this.body, { ...spot, radiusMm }, this.q.wallMm);
    if (startZ === null) return null;
    const { wasm, own, frame, wallMm } = this.q;
    if (boreCutsPart(wasm, this.placed, { at: spot.at, radiusMm, startZ, topZ: spot.topZ }, this.before.bottomZ, wallMm)) return null;
    const hole = own(this.cylinder(spot, radiusMm, startZ).transform(frame.fromPrint));
    const result = own(this.current.subtract(hole));
    const after = shapeOf(result, frame);
    // En un fondo curvo se lleva el casquete: a lo más, lo que mide la pared.
    return after.bodies === this.before.bodies && after.bottomZ - this.before.bottomZ <= wallMm ? { hole, result } : null;
  }

  /** Hace el orificio en el primer lugar que sirve, y dice cuál fue. */
  drill(spots: readonly Spot[]): Spot | null {
    for (const spot of spots) {
      const made = this.attempt(spot, this.q.radiusMm);
      if (!made) continue;
      this.holes.push(made.hole);
      this.current = made.result;
      return spot;
    }
    return null;
  }

  /** Piso del hueco hasta `reachMm` sobre su fondo. */
  floorOf(cavity: Manifold, reachMm: number): Floor {
    const mesh = cavity.getMesh();
    return { mesh, spots: drainFloor(this.body, mesh, cavity.boundingBox(), this.q.wallMm, reachMm) };
  }

  /** Mayor radio (décimas de mm) con el que un orificio pasaría la misma revisión; 0 si ninguno útil. */
  largestRadius(cavity: Manifold, floor: Floor, intoMm: number): number {
    return Math.max(this.largestAtBottom(cavity), this.largestOnFloor(floor, intoMm));
  }

  /** El mayor en el punto más bajo del hueco, que puede rozar sus paredes: por mitades, y siempre uno ya comprobado. */
  private largestAtBottom(cavity: Manifold): number {
    let fits = MIN_OFFERED_RADIUS_MM * 10 - 1, tooWide = Math.round(this.q.radiusMm * 10);
    while (tooWide - fits > 1) {
      const mid = Math.floor((fits + tooWide) / 2);
      const spot = drainSpot(cavity, mid / 10);
      if (spot && this.attempt(spot, mid / 10)) fits = mid;
      else tooWide = mid;
    }
    return fits < MIN_OFFERED_RADIUS_MM * 10 ? 0 : fits / 10;
  }

  /** El mayor en los lugares despejados de ese piso. */
  largestOnFloor(floor: Floor, intoMm: number): number {
    let radius = floor.spots.reduce((r, f) => Math.max(r, f.freeMm), 0) - WALL_MARGIN_MM;
    radius = Math.min(radius, this.q.radiusMm - 0.1);
    for (let i = 0; i < OFFER_TRIES; i++, radius *= OFFER_SHRINK) {
      const offered = Math.floor(radius * 10 + 1e-6) / 10;
      if (offered < MIN_OFFERED_RADIUS_MM) return 0;
      if (clearSpots(floor, offered, intoMm).some((spot) => this.attempt(spot, offered))) return offered;
    }
    return 0;
  }
}

/**
 * La pieza con un orificio por cavidad (ver cabecera). Las componentes de volumen negativo no son huecos sino material
 * dentro de uno: no llevan orificio.
 */
export function drillDrains(request: DrainRequest): DrainOutcome {
  const { wasm, closed, cavities, frame, radiusMm, wallMm, own } = request;
  const drill = new Drill(request);
  const outcome: DrainOutcome = { drained: null, moved: 0, raised: null, skipped: 0, maxRadiusMm: Infinity };
  for (const cavity of cavities) {
    if (!(cavity.volume() > 0)) continue;
    const placed = own(cavity.transform(frame.toPrint));
    const spot = drainSpot(placed, radiusMm);
    if (!spot || drill.drill([spot])) continue;
    const near = drill.floorOf(placed, NEAR_FLOOR_WALLS * wallMm);
    const beside = drill.drill(clearSpots(near, radiusMm, spot.intoMm));
    const whole = beside ? near : drill.floorOf(placed, Infinity);
    const other = beside ?? drill.drill(clearSpots(whole, radiusMm, spot.intoMm));
    const raisedMm = other ? other.topZ - spot.topZ : 0;
    if (other && raisedMm <= RAISED_WALLS * wallMm) {
      outcome.moved++;
      continue;
    }
    const fitsBelow = drill.largestRadius(placed, near, spot.intoMm);
    if (other) {
      const { count, heightMm, maxRadiusMm } = outcome.raised ?? { count: 0, heightMm: 0, maxRadiusMm: Infinity };
      outcome.raised = { count: count + 1, heightMm: Math.max(heightMm, raisedMm), maxRadiusMm: Math.min(maxRadiusMm, fitsBelow) };
      continue;
    }
    outcome.skipped++;
    outcome.maxRadiusMm = Math.min(outcome.maxRadiusMm, fitsBelow || drill.largestOnFloor(whole, spot.intoMm));
  }
  if (outcome.skipped === 0) outcome.maxRadiusMm = 0;
  if (drill.holes.length === 0) return outcome;
  // Con varios orificios se restan juntos (menos cortes en la malla que uno tras otro).
  return { ...outcome, drained: drill.holes.length === 1 ? drill.current : own(closed.subtract(own(wasm.Manifold.union(drill.holes)))) };
}
