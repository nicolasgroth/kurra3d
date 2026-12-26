/**
 * @file src/engine/drainDrill.ts
 * @description Busca dónde perforar cada hueco y hace el orificio. Primero en el punto más bajo (`drainSpot.ts`); si ahí se
 * llevaría algo más que la pared (`drainClearance.ts`), cortaría una pata, una columna, un tallo o un cuello, también
 * huecos (`drainSections.ts`), cambiaría la cantidad de cuerpos, acortaría la pieza o no abriría el hueco, prueba al lado,
 * y si tampoco, más arriba en su piso. Si el punto más bajo solo da a una rendija (una base delgada), prueba también bajo
 * lo que por ahí no se vaciaría. Lo que se descarta se libera en el momento.
 * La búsqueda de otros lugares y radios tiene un tope por pieza (`MAX_SEARCH_CHECKS`): el resultado no depende de la
 * velocidad del equipo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel, Mat4, Mesh } from 'manifold-3d';
import { drainStart, FloorMap, lowestInDisc, type FloorSpot } from './drainClearance';
import { barLeft } from './drainBars';
import { MIN_PASSAGE_MM, poolsLeft, type PoolsLeft } from './drainPools';
import { MIN_LEFT, PieceSections, type DrainBore } from './drainSections';
import { scopedHandles } from './scopedHandles';
import { CavityFloor, dist, WALL_MARGIN_MM, type Pt, type Spot } from './drainSpot';

/** Segmentos del cilindro del orificio. */
const HOLE_SEGMENTS = 24;
/** Con cuánto se simplifica la malla que se entrega (mm). */
export const FINAL_SIMPLIFY_MM = 1e-4;
/** Radio menor que se considera (mm): el mínimo del panel; uno menor no drena. */
export const MIN_RADIUS_MM = 1;
/** Volumen desde el que un pedazo cuenta como cuerpo (mm³, y fracción de la pieza): menos es una astilla de la resta. */
const MIN_BODY_MM3 = 1;
const MIN_BODY_REL = 1e-5;
export const minBodyVolume = (m: Manifold): number => Math.max(MIN_BODY_MM3, MIN_BODY_REL * Math.abs(m.volume()));
/** Altura sobre el fondo del hueco (en espesores) hasta la que un orificio corrido lo vacía casi entero. */
const BESIDE_WALLS = 1;
/** Lugares del piso que se prueban a cada altura cuando el fondo no sirve, además del más despejado. */
const MAX_ALTERNATIVES = 3;
/** Pasos de altura con que se comparan dos lugares del piso (mm): dentro del mismo, gana el más despejado. */
const FLOOR_STEP_MM = 0.25;
/** Con menos boca que esto (mm²) sobre la rendija donde parte, el orificio no da a nada más que a ella. */
const MIN_MOUTH_MM2 = 0.5;
/** Entrada corta (mm), para no comerse el techo de un hueco bajo; vale si la boca queda al menos de esta parte. */
const SHALLOW_INTO_MM = 0.3;
const SHALLOW_MIN_MOUTH = 0.8;
/** Lugares que se prueban a lo más en una pieza, contando todos los radios; y los que se agregan por cada hueco más. */
export const MAX_SEARCH_CHECKS = 400;
const CHECKS_PER_CAVITY = 8;

/** Lo que hace falta para perforar. `closed`: la pieza ahuecada sin orificios (espacio escalado sin girar). */
export interface DrillInput {
  wasm: ManifoldToplevel;
  closed: Manifold;
  cavities: readonly Manifold[];
  /** Al marco de impresión (Z = altura sobre la cama) y de vuelta. */
  toPrint: Mat4;
  fromPrint: Mat4;
  /** Espesor de pared esperado (mm), con lo que engrosa la rejilla en piezas grandes. */
  wallMm: number;
  /** Tope de la búsqueda; sin él, `MAX_SEARCH_CHECKS`. */
  maxChecks?: number;
}

/** Cuerpos y huecos (sin astillas) y altura más baja de la pieza en el marco de impresión. */
interface Shape { bodies: number; voids: number; bottomZ: number }

/** La pieza con los orificios hechos hasta ahora. */
interface Piece { solid: Manifold; shape: Shape; bores: readonly DrainBore[] }

/** Un orificio hecho. `solid` y `hole` son de quien lo recibe. */
export interface Placement {
  /** En el punto más bajo, al lado, o más arriba (bajo él el hueco no se vacía). */
  where: 'bottom' | 'beside' | 'raised';
  /** Cuánto sobre el punto más bajo del hueco parte (mm). */
  raisedMm: number;
  /** La menor parte de su sección que le queda a una columna, una pata o una barra; 1 si ninguna pierde. */
  leftShare: number;
  /** Lo que pierde esa sección es el piso de la pieza, no una parte angosta. */
  thinsFloor: boolean;
  bore: DrainBore;
  hole: Manifold;
  piece: Piece;
}

/** Un orificio hecho, sin decir todavía a qué altura del piso quedó. */
type Bored = Pick<Placement, 'leftShare' | 'thinsFloor' | 'bore' | 'hole' | 'piece'>;

function releaseBored({ hole, piece }: Bored): void {
  hole.delete();
  piece.solid.delete();
}

/** Un hueco por drenar, en el marco de impresión. */
interface Cavity { solid: Manifold; floor: CavityFloor; map: FloorMap | null }

export class DrainDrill {
  private readonly placed: Manifold;
  private readonly body: Mesh;
  private readonly sections: PieceSections;
  private readonly cavities: Cavity[] = [];
  readonly whole: Piece;
  private checks = 0;
  /** Lo que no vacía cada orificio ya medido. */
  private readonly pools = new WeakMap<DrainBore, PoolsLeft>();

  constructor(private readonly q: DrillInput) {
    try {
      this.placed = q.closed.transform(q.toPrint);
      this.body = this.placed.getMesh();
      this.whole = { solid: q.closed, shape: this.shapeOf(q.closed), bores: [] };
      for (const cavity of q.cavities) {
        this.cavities.push(scopedHandles((_, hand) => {
          const solid = hand(cavity.transform(q.toPrint));
          return { solid, floor: new CavityFloor(q.wasm, solid, q.wallMm), map: null };
        }));
      }
      this.sections = new PieceSections(q.wasm, this.placed, this.cavities.map((c) => c.solid), this.whole.shape.bottomZ, q.wallMm);
    } catch (err) {
      this.dispose();
      throw err;
    }
  }

  /** Se llegó al tope de la búsqueda: lo que no se encontró puede existir. */
  get exhausted(): boolean {
    return this.checks >= (this.q.maxChecks ?? MAX_SEARCH_CHECKS + CHECKS_PER_CAVITY * (this.cavities.length - 1));
  }

  /** Si el hueco `index` tiene un piso que medir; si no, no se sabe si admite un orificio. */
  hasFloor(index: number): boolean {
    const cavity = this.cavities[index];
    return cavity.floor.spot(MIN_RADIUS_MM) !== null || this.mapOf(cavity).spots(Infinity).length > 0;
  }

  /** Huecos cerrados de `solid` tal como se entrega: al simplificar, un hueco muy bajo puede partirse en varios. */
  closedIn(solid: Manifold): number {
    return scopedHandles((own) => this.shapeOf(own(solid.simplify(FINAL_SIMPLIFY_MM))).voids);
  }

  /** Lo que ese orificio no vacía de su hueco. */
  poolsOf(index: number, { bore }: Pick<Placement, 'bore'>): PoolsLeft {
    let found = this.pools.get(bore);
    if (!found) this.pools.set(bore, found = poolsLeft(this.q.wasm, this.cavities[index].solid, bore, this.q.wallMm));
    return found;
  }

  /** Lo que mide el hueco `index` (mm³). */
  volumeOf(index: number): number {
    return this.cavities[index].solid.volume();
  }

  private mapOf(cavity: Cavity): FloorMap {
    return cavity.map ??= new FloorMap(this.body, cavity.solid.getMesh(), cavity.solid.boundingBox(), this.q.wallMm);
  }

  /** Hace el orificio del hueco `index` en `piece`; `null` si no encontró dónde. */
  place(piece: Piece, index: number, radiusMm: number): Placement | null {
    const cavity = this.cavities[index];
    const { lowZ } = cavity.floor;
    const bottom = cavity.floor.spot(radiusMm);
    const atBottom = bottom && this.attempt(piece, cavity, bottom, radiusMm);
    if (atBottom) return { where: 'bottom', raisedMm: 0, ...this.outOfSlit(piece, index, radiusMm, atBottom) };
    const lowTop = lowZ + BESIDE_WALLS * this.q.wallMm;
    for (const topZ of [lowTop, Infinity]) {
      for (const spot of this.clearSpots(cavity, topZ, radiusMm)) {
        if (this.exhausted) return null;
        const made = this.attempt(piece, cavity, spot, radiusMm);
        if (made) return { where: spot.floorZ <= lowTop ? 'beside' : 'raised', raisedMm: spot.floorZ - lowZ, ...made };
      }
    }
    return null;
  }

  /**
   * `made`, o uno al mismo nivel que vacía más si ese solo da a una rendija: en una base delgada todo el piso es igual de
   * bajo, y solo bajo la columna o el tallo llega a lo que hay arriba. Libera el que descarta.
   */
  private outOfSlit(piece: Piece, index: number, radiusMm: number, made: Bored): Bored {
    const cavity = this.cavities[index];
    const { at, floorZ } = made.bore;
    let other: Bored | null = null;
    try {
      if (this.mouthAt(cavity, at, radiusMm, floorZ + MIN_PASSAGE_MM) >= MIN_MOUTH_MM2) return made;
      const { volumeMm3, under } = this.poolsOf(index, made);
      if (!under) return made;
      const low = lowestInDisc(this.mapOf(cavity).cavity, under, radiusMm);
      if (low - floorZ > FLOOR_STEP_MM) return made;
      other = this.attempt(piece, cavity, { at: under, floorZ: low, topZ: low + cavity.floor.intoMm }, radiusMm);
      if (!other || this.poolsOf(index, other).volumeMm3 >= volumeMm3) return made;
      [made, other] = [other, made];
      return made;
    } catch (err) {
      releaseBored(made);
      throw err;
    } finally {
      if (other) releaseBored(other);
    }
  }

  /**
   * Los puntos más bajos y despejados del piso hasta `topZ` donde cabe `radiusMm`, separados entre sí al menos un radio, y
   * al final el más despejado de todos: los más bajos pueden estar todos sobre patas.
   */
  private clearSpots(cavity: Cavity, topZ: number, radiusMm: number): Spot[] {
    const map = this.mapOf(cavity);
    const level = (f: FloorSpot) => Math.round(f.floorZ / FLOOR_STEP_MM);
    const wide = (slackMm: number) => map.spots(topZ).filter((f) => f.freeMm + slackMm >= radiusMm + WALL_MARGIN_MM);
    const lowFirst = (p: FloorSpot, q: FloorSpot) => level(p) - level(q) || q.freeMm - p.freeMm;
    // Si según el mapa no cabe en ninguna parte, se prueban los que podrían: el mapa se queda corto y `attempt` mide de verdad.
    const sure = wide(0).sort(lowFirst);
    const fitting = sure.length > 0 ? sure : wide(map.slackMm).sort((p, q) => q.freeMm - p.freeMm);
    const out: Spot[] = [];
    const add = ({ at }: FloorSpot) => {
      if (out.some((s) => dist(s.at, at) < radiusMm)) return;
      const floorZ = lowestInDisc(map.cavity, at, radiusMm);
      out.push({ at, floorZ, topZ: floorZ + cavity.floor.intoMm });
    };
    for (const spot of fitting) {
      if (out.length === MAX_ALTERNATIVES) break;
      add(spot);
    }
    if (fitting.length > 0) add(fitting.reduce((best, f) => (f.freeMm > best.freeMm ? f : best)));
    return out;
  }

  /** El orificio en ese lugar, o `null` si se llevaría algo más que la pared o no abriría el hueco. */
  private attempt(piece: Piece, cavity: Cavity, spot: Spot, radiusMm: number): Bored | null {
    this.checks++;
    const startZ = drainStart(this.body, spot, radiusMm, this.q.wallMm);
    if (startZ === null) return null;
    const bore = { ...spot, radiusMm, startZ };
    let effect = this.sections.effectOf(bore, piece.bores);
    if (effect.cuts && this.opensShallow(cavity, spot, radiusMm)) {
      bore.topZ = spot.floorZ + SHALLOW_INTO_MM;
      effect = this.sections.effectOf(bore, piece.bores);
    }
    if (effect.cuts) return null;
    const { wasm, fromPrint, wallMm } = this.q;
    const from = Math.max(startZ, this.whole.shape.bottomZ - 1);
    return scopedHandles((own, hand) => {
      const cylinder = own(wasm.Manifold.cylinder(bore.topZ - from, radiusMm, radiusMm, HOLE_SEGMENTS, false));
      const hole = hand(own(cylinder.translate([spot.at[0], spot.at[1], from])).transform(fromPrint));
      const solid = hand(piece.solid.subtract(hole));
      const shape = this.shapeOf(solid);
      const opens = shape.voids < piece.shape.voids || cavity.solid.volume() < MIN_BODY_MM3;
      // En un fondo curvo se lleva el casquete: a lo más, lo que mide la pared.
      if (opens && shape.bodies === piece.shape.bodies && shape.bottomZ - this.whole.shape.bottomZ <= wallMm) {
        const across = barLeft(wasm, this.placed, bore, piece.bores, this.whole.shape.bottomZ, wallMm);
        const leftShare = Math.min(effect.leftShare, across.leftShare);
        if (leftShare >= MIN_LEFT) {
          return { leftShare, thinsFloor: across.isFloor && across.leftShare < effect.leftShare, bore, hole, piece: { solid, shape, bores: [...piece.bores, bore] } };
        }
      }
      hole.delete();
      solid.delete();
      return null;
    });
  }

  /** Si entrando menos en el hueco la boca queda casi igual de abierta (un piso plano, no una punta). */
  private opensShallow(cavity: Cavity, { at, floorZ, topZ }: Spot, radiusMm: number): boolean {
    if (topZ - floorZ <= SHALLOW_INTO_MM) return false;
    return this.mouthAt(cavity, at, radiusMm, floorZ + SHALLOW_INTO_MM) >= SHALLOW_MIN_MOUTH * this.mouthAt(cavity, at, radiusMm, topZ);
  }

  /** Lo que el orificio abre del hueco (mm²) a la altura `z`. */
  private mouthAt({ solid }: Cavity, at: Pt, radiusMm: number, z: number): number {
    return scopedHandles((own) => {
      const disc = own(own(this.q.wasm.CrossSection.circle(radiusMm, HOLE_SEGMENTS)).translate(at));
      return own(own(solid.slice(z)).intersect(disc)).area();
    });
  }

  private shapeOf(m: Manifold): Shape {
    const minVolume = minBodyVolume(m);
    return scopedHandles((own) => {
      const volumes = m.decompose().map((part) => own(part)).map((part) => part.volume());
      return {
        bodies: volumes.filter((v) => v > minVolume).length,
        voids: volumes.filter((v) => v < -MIN_BODY_MM3).length,
        bottomZ: own(m.transform(this.q.toPrint)).boundingBox().min[2],
      };
    });
  }

  dispose(): void {
    this.sections?.dispose();
    for (const { solid, floor } of this.cavities) {
      floor.dispose();
      solid.delete();
    }
    this.placed?.delete();
  }
}
