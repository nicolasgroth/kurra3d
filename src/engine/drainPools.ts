/**
 * @file src/engine/drainPools.ts
 * @description Qué parte de un hueco no se vacía por su orificio de drenaje: si el hueco baja por varias patas, lo que hay en
 * las otras no puede llegar a él. Se sube por el hueco de sección en sección: una zona se vacía si el orificio la toca o si
 * descansa sobre una que se vacía; las que solo se juntan con él más arriba son charcos, llenos hasta esa altura.
 * Una rendija más delgada que `MIN_PASSAGE_MM` no une nada, en cualquier dirección: el hueco se mira por donde pasa una
 * bola de ese diámetro, no por el área de cada sección.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import type { DrainBore } from './drainSections';
import type { Pt } from './drainSpot';
import { scopedHandles } from './scopedHandles';
import { overlap, partsOf, releaseParts, type SectionPart } from './sectionParts';

/** Separación entre secciones (mm; en un hueco alto, más), y cuántas a lo más. */
const LEVEL_STEP_MM = 0.5;
const MAX_LEVELS = 80;
/** Separación a la altura del orificio (mm): el hueco de una base delgada mide menos de 1 mm de alto y une todo lo demás. */
const FINE_STEP_MM = 0.1;
/**
 * Repaso cuando parece quedar algo: un hueco delgado e inclinado (la base de una copa apoyada de canto) corre de una sección
 * a la otra más que su propio ancho, y con secciones separadas parece cortado.
 */
const REVIEW_STEP_MM = 0.3;
const MAX_REVIEW_LEVELS = 300;
/**
 * Espesor (mm) bajo el que un paso cuenta como cerrado: por una rendija más delgada que una pared mínima no salen ni la
 * resina ni el polvo.
 */
export const MIN_PASSAGE_MM = 0.8;
/**
 * La bola con que se mide, en discos a estas alturas y con estos radios (en radios de la bola): los vértices del octógono
 * que la rodea. Vertical, horizontal y a 45° mide justo; entre medio, hasta un 8 % más (cierra pasos de hasta 0,87 mm).
 * Primero los de los extremos: descartan casi todo un hueco bajo, y los otros dos se miran solo donde queda algo.
 */
const TAN_22 = Math.SQRT2 - 1;
const BALL_DISCS = [[1, TAN_22], [-1, TAN_22], [TAN_22, 1], [-TAN_22, 1]] as const;
const BALL_RADIUS_MM = MIN_PASSAGE_MM / 2;
const BALL_SEGMENTS = 16;
/** Con cuánto se simplifica el contorno de cada sección (mm): el ahuecado lo deja con muchos vértices de más. */
const OUTLINE_MM = 0.01;
/**
 * Separación (mm) hasta la que dos partes de una sección son la misma, y a lo más esta fracción del espesor: en un hueco de
 * menos de 1 mm la rejilla deja columnitas que lo muestran como una fila de islas.
 */
const SAME_PART_MM = 1.2;
const SAME_PART_WALLS = 0.6;
/** Un charco menor que esto (mm³, cerca de una gota) no se cuenta. */
export const MIN_POOL_MM3 = 50;
/** En la primera pasada, que no mide lo que la bola no alcanza, basta esta parte de un charco para repasar. */
const REVIEW_SHARE = 0.25;
/** Pedazos de sección más chicos que esto (mm²) son ruido. */
const MIN_AREA_MM2 = 0.05;

/** Lo que no se vacía: cuántas zonas y cuánto suman (mm³). */
export interface Pools { count: number; volumeMm3: number }

/** Lo que no se vacía de un hueco. `under`: el centro de la parte más baja de la zona mayor. */
export interface PoolsLeft extends Pools { under: Pt | null }

/**
 * Una zona del hueco a cierta altura, sin sus rendijas. `volume`: lo que junta hasta ahí si no se vacía, desde `bottom`.
 * `into`: la de más arriba que ya lo sumó.
 */
interface Zone { part: SectionPart; drained: boolean; volume: number; counted: boolean; bottom: Pt; into: Zone | null }

/**
 * Un pedazo de sección donde la bola no cabe: la capa junto a un piso o un techo, o una rendija. `owner`: la zona de más
 * abajo a la que pertenece; sin ella, `volume` espera a la que venga arriba.
 */
interface Loose { part: SectionPart; volume: number; owner: Zone | null }

/** La zona que lleva la cuenta de `zone`. */
function holderOf(zone: Zone): Zone {
  let holder = zone;
  while (holder.into) holder = holder.into;
  return holder;
}

/** Reparte `volume` entre las zonas de una misma sección, según su área. Si una se vacía, por ahí sale: no se cuenta. */
function share(volume: number, zones: readonly Zone[]): void {
  if (zones.some((zone) => zone.drained)) return;
  const area = zones.reduce((sum, { part }) => sum + part.area, 0);
  for (const zone of zones) zone.volume += (volume * zone.part.area) / area;
}

/**
 * Suma a cada zona lo que la bola no alcanza: decide por dónde se vacía el hueco, pero lo que queda lo llena entero. En uno
 * bajo son dos capas de casi medio milímetro. `parts`: la sección completa; `now` y `below`: las zonas de ahí y de más
 * abajo; `under`: los pedazos sueltos de más abajo. Devuelve los de esta altura; `parts` sigue siendo de quien la dio.
 */
function addLoose(parts: readonly SectionPart[], height: number, now: readonly Zone[], below: readonly Zone[], under: readonly Loose[]): Loose[] {
  const out: Loose[] = [];
  const taken = new Set<Loose>();
  for (const part of parts) {
    const inside = now.filter((zone) => overlap(zone.part, part));
    const waiting = under.filter((loose) => overlap(loose.part, part));
    let volume = part.area * height;
    for (const loose of waiting) {
      if (!loose.owner && !taken.has(loose)) volume += loose.volume;
      taken.add(loose);
    }
    if (inside.length > 0) {
      share(Math.max(0, volume - inside.reduce((sum, zone) => sum + zone.part.area, 0) * height), inside);
      continue;
    }
    const owners = [...below.filter((zone) => overlap(zone.part, part)), ...waiting.flatMap(({ owner }) => (owner ? [owner] : []))].map(holderOf);
    // Si por ahí también se llega a una que se vacía, no se cuenta.
    const owner = owners.find((zone) => zone.drained) ?? owners[0] ?? null;
    if (owner && !owner.drained) owner.volume += volume;
    out.push({ part, volume, owner });
  }
  return out;
}

/** Los charcos que deja `bore` en `cavity` (los dos en el marco de impresión). */
export function poolsLeft(wasm: ManifoldToplevel, cavity: Manifold, bore: DrainBore, wallMm: number): PoolsLeft {
  const { min, max } = cavity.boundingBox();
  const tall = max[2] - min[2];
  const step = Math.max(LEVEL_STEP_MM, tall / MAX_LEVELS), fine = Math.max(REVIEW_STEP_MM, tall / MAX_REVIEW_LEVELS);
  const reach = Math.min(SAME_PART_MM, SAME_PART_WALLS * wallMm) / 2;
  const found = poolsAt(wasm, cavity, bore, step, reach, false);
  return found.count > 0 ? poolsAt(wasm, cavity, bore, fine, reach, true) : found;
}

/** Lo que cambia una sección al medir la bola y juntar sus partes no llega más lejos que esto (mm). */
const CLIP_MARGIN_MM = 4 * SAME_PART_MM;

/** `outline` con sus partes juntas donde las separa menos de dos veces `reach`. */
const joinedParts = (outline: CrossSection, reach: number): CrossSection =>
  scopedHandles((own, hand) => {
    const joined = hand(own(outline.offset(reach, 'Square')).offset(-reach, 'Square'));
    if (joined.area() >= outline.area()) return joined;
    // Juntar nunca quita: si `offset` perdió una parte (pasa con algunos contornos girados), se le devuelve.
    const whole = hand(joined.add(outline));
    joined.delete();
    return whole;
  });

/**
 * El contorno de `cavity` a la altura `z`, juntas las partes que separa menos de dos veces `reach`. Con `within` da solo lo
 * que hay cerca de esa zona, que es más rápido.
 */
const sectionAt = (wasm: ManifoldToplevel, cavity: Manifold, z: number, reach: number, within: CrossSection | null): CrossSection =>
  scopedHandles((own, hand) => {
    let slice = own(cavity.slice(z));
    if (within) {
      const { min, max } = within.bounds();
      const size: Pt = [max[0] - min[0] + 2 * CLIP_MARGIN_MM, max[1] - min[1] + 2 * CLIP_MARGIN_MM];
      const near = own(own(wasm.CrossSection.square(size)).translate([min[0] - CLIP_MARGIN_MM, min[1] - CLIP_MARGIN_MM]));
      slice = own(slice.intersect(near));
    }
    const outline = hand(slice.simplify(OUTLINE_MM));
    if (outline.numContour() < 2) return outline;
    const joined = joinedParts(outline, reach);
    outline.delete();
    return joined;
  });

/** Las partes del hueco a la altura `z` por donde pasa la bola, cada una con todo lo que ella alcanza ahí. */
function roomyParts(section: (z: number, within: CrossSection | null) => CrossSection, z: number): SectionPart[] {
  return scopedHandles((own, hand) => {
    let centers: CrossSection | null = null;
    for (const [level, width] of BALL_DISCS) {
      const around: CrossSection = own(section(z + level * BALL_RADIUS_MM, centers));
      const shrunk: CrossSection = own(around.offset(-BALL_RADIUS_MM * width, 'Round', 2, BALL_SEGMENTS));
      const left: CrossSection = centers ? own(centers.intersect(shrunk)) : shrunk;
      if (left.isEmpty()) return [];
      centers = left;
    }
    return centers!.decompose().map((c) => own(c)).map((center) => {
      const region = hand(center.offset(BALL_RADIUS_MM, 'Round', 2, BALL_SEGMENTS));
      const { min, max } = region.bounds();
      return { region, area: region.area(), min: [min[0], min[1]], max: [max[0], max[1]] };
    });
  });
}

/** `whole`: mide también lo que la bola no alcanza; sin eso solo sirve para saber si queda algo. */
function poolsAt(wasm: ManifoldToplevel, cavity: Manifold, bore: DrainBore, step: number, reach: number, whole: boolean): PoolsLeft {
  const box = cavity.boundingBox();
  const closed: Zone[] = [];
  let below: Zone[] = [];
  let loose: Loose[] = [];
  const close = (zone: Zone) => {
    if (!zone.drained && !zone.counted) closed.push(zone);
    zone.counted = true;
  };
  try {
    scopedHandles((own) => {
      const disc = own(own(wasm.CrossSection.circle(bore.radiusMm, 32)).translate(bore.at));
      const [x, y] = bore.at, r = bore.radiusMm;
      const mouth = { region: disc, min: [x - r, y - r] as Pt, max: [x + r, y + r] as Pt };
      /** El hueco con lo que abre el orificio. */
      const opened = (z: number, within: CrossSection | null): CrossSection => {
        const section = sectionAt(wasm, cavity, z, reach, within);
        if (z <= bore.startZ || z >= bore.topZ) return section;
        return scopedHandles((mine, hand) => hand(mine(section).add(disc)));
      };
      const nearFrom = Math.max(box.min[2], bore.floorZ - LEVEL_STEP_MM), nearTo = bore.topZ + LEVEL_STEP_MM;
      let height = 0;
      for (let from = box.min[2]; from + 1e-6 < box.max[2]; from += height) {
        const isNear = from + 1e-6 >= nearFrom && from < nearTo;
        height = Math.min(isNear ? FINE_STEP_MM : step, (isNear || from >= nearTo ? box.max[2] : nearFrom) - from);
        const z = from + height / 2;
        const now: Zone[] = roomyParts(opened, z).map((part) => ({
          part, drained: false, volume: part.area * height, counted: false, into: null, bottom: [(part.min[0] + part.max[0]) / 2, (part.min[1] + part.max[1]) / 2],
        }));
        try {
          for (const zone of now) {
            const under = below.filter((b) => overlap(b.part, zone.part));
            zone.drained = under.some((b) => b.drained) || (z < bore.topZ + FINE_STEP_MM && overlap(zone.part, mouth));
            for (const b of under) {
              if (zone.drained) close(b);
              else if (!b.counted) {
                if (b.volume > zone.volume) zone.bottom = b.bottom;
                zone.volume += b.volume;
                b.counted = true;
                b.into = zone;
              }
            }
          }
          if (whole) {
            const under = loose;
            const parts = scopedHandles((mine) => partsOf(mine(opened(z, null)), MIN_AREA_MM2));
            try {
              loose = addLoose(parts, height, now, below, under);
            } finally {
              // Si falló, `loose` sigue siendo lo de abajo y lo libera el cierre de esta función.
              releaseParts(parts.filter((part) => !loose.some((l) => l.part === part)));
            }
            releaseParts(under.map((l) => l.part));
          }
          // Lo que no se vacía ni sigue hacia arriba queda ahí.
          below.forEach(close);
        } finally {
          releaseParts(below.map((b) => b.part));
          below = now;
        }
      }
    });
    below.forEach(close);
  } finally {
    releaseParts([...below, ...loose].map((b) => b.part));
  }
  const pools = closed.filter((zone) => zone.volume >= MIN_POOL_MM3 * (whole ? 1 : REVIEW_SHARE));
  return {
    count: pools.length,
    volumeMm3: pools.reduce((sum, zone) => sum + zone.volume, 0),
    under: pools.reduce<Zone | null>((most, zone) => (most && most.volume >= zone.volume ? most : zone), null)?.bottom ?? null,
  };
}
