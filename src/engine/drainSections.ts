/**
 * @file src/engine/drainSections.ts
 * @description ¿Qué queda de la pieza alrededor del orificio de drenaje? Se mira su sección horizontal a todo lo largo del
 * orificio, no solo en la cama: una columna sobre una base o un cuello entre dos bulbos se cortan más arriba, y ni la
 * altura ni la cantidad de cuerpos lo delatan si otras partes los sostienen.
 * A cada altura, cada parte de la sección que el orificio toca tiene que conservar al menos el 40 % de lo
 * que tenía, o de las paredes del hueco si son menos: un tubo que se abre por abajo queda tan firme como era.
 * Si pierde más, depende de lo que se conserve debajo:
 * - una sección igual o mayor: es una columna o un cuello, y no se corta;
 * - nada, o algo más angosto: es una punta (el fondo de una esfera, un cono, una pata). Se puede acortar hasta un
 *   espesor de pared, salvo que sea una pata y la pieza tenga otras.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';

/** Separación entre las alturas que se miran (mm), y cuántas como máximo. */
const LEVEL_STEP_MM = 0.25;
const MAX_LEVELS = 60;
/** Altura sobre la cama (mm) donde se mide un apoyo, y también lo que dos apoyos pueden diferir. */
const FOOT_LEVEL_MM = 0.2;
/** Parte de la sección que tiene que quedar. */
const MIN_LEFT = 0.4;
/** Con menos que esto se da por perdida entera. */
const GONE_LEFT = 0.05;
/**
 * Una punta es pareja si a media altura ya tiene esta parte de su sección (tallo: 1; esfera: 0,5; cono: 0,25). De esas no
 * basta con dejar una lonja: de una esfera o un cono queda un anillo que crece hacia arriba.
 */
const EVEN_SHAPE = 0.65;
/** Diferencia relativa con que dos secciones cuentan como la misma. */
const SAME_AREA_REL = 0.01;
/** Secciones menores (mm²) son ruido de la malla. */
const MIN_PART_MM2 = 0.05;

/** Orificio vertical (marco de impresión): de `startZ` hasta `topZ`, ya dentro del hueco. */
export interface DrainBore { at: [number, number]; radiusMm: number; startZ: number; topZ: number }

/** Una parte de la sección a cierta altura, con lo que se vio de ella más abajo. */
interface Part {
  region: CrossSection;
  z: number;
  /** Su área, y la que le deja el orificio (mm²). */
  area: number;
  left: number;
  /** Dónde empieza por abajo (mm). */
  fromZ: number;
  /** Alturas revisadas hasta esta, con su área en cada una (mm²). */
  profile: Array<{ z: number; area: number }>;
  /** La mayor sección que se conserva más abajo (mm²); 0 si el orificio se las lleva todas. */
  keptBelow: number;
}

/** Si el orificio se lleva más de lo admitido de esa parte. `walls`: sección de las paredes del hueco. */
const isLost = ({ area, left }: Part, walls: number): boolean => left < MIN_LEFT * Math.min(area, walls);

/** Si dos regiones comparten área. */
function overlap(a: CrossSection, b: CrossSection): boolean {
  const p = a.bounds(), q = b.bounds();
  if ([0, 1].some((k) => p.max[k] <= q.min[k] || q.max[k] <= p.min[k])) return false;
  const common = a.intersect(b);
  try {
    return common.area() > 0;
  } finally {
    common.delete();
  }
}

/**
 * Alturas a mirar, de abajo hacia arriba; incluye la de los apoyos. Siguen un espesor más allá del orificio: lo que está
 * justo encima y cabe entero en él quedaría sostenido solo por una lámina.
 */
function levelsOf(bore: DrainBore, bottomZ: number, wallMm: number): number[] {
  const from = Math.max(bore.startZ, bottomZ), to = bore.topZ + wallMm;
  const step = Math.max(LEVEL_STEP_MM, (to - from) / MAX_LEVELS);
  const out: number[] = [];
  for (let z = from + step / 2; z < to; z += step) out.push(z);
  const foot = bottomZ + FOOT_LEVEL_MM;
  if (foot > from && foot < to) out.push(foot);
  return out.sort((p, q) => p - q);
}

/** Sección de las paredes del hueco donde termina el orificio: la parte más chica que lo rodea. */
function wallArea(parts: readonly CrossSection[], at: [number, number]): number {
  let best = Infinity;
  for (const part of parts) {
    const { min, max } = part.bounds();
    if (at[0] > min[0] && at[0] < max[0] && at[1] > min[1] && at[1] < max[1]) best = Math.min(best, part.area());
  }
  return best;
}

/** La parte `region` a la altura `z`, continuando las de la altura anterior (`below`) sobre las que está. */
function partOn(below: readonly Part[], region: CrossSection, left: number, z: number, walls: number): Part {
  const under = below.filter((p) => overlap(p.region, region));
  const area = region.area();
  const profile = new Map<number, number>();
  for (const p of under) for (const at of p.profile) profile.set(at.z, (profile.get(at.z) ?? 0) + at.area);
  return {
    region, z, area, left,
    fromZ: under.reduce((low, p) => Math.min(low, p.fromZ), z),
    profile: [...[...profile].map(([height, sum]) => ({ z: height, area: sum })), { z, area }],
    keptBelow: under.reduce((most, p) => Math.max(most, p.keptBelow, isLost(p, walls) ? 0 : p.area), 0),
  };
}

/** Si una punta que se pierde a esta altura ya se acortó más de lo que mide la pared (o es pareja, y se partiría). */
function shortensTooMuch({ z, fromZ, area, left, profile }: Part, wallMm: number): boolean {
  if (z - fromZ <= wallMm) return false;
  const middle = profile.findLast((at) => at.z <= (z + fromZ) / 2) ?? profile[0];
  return middle.area >= EVEN_SHAPE * area || left < GONE_LEFT * area;
}

/**
 * Si el orificio corta una columna, un cuello, una pata o un tallo de `body` (la pieza sin orificios, en el marco de
 * impresión, con su punto más bajo en `bottomZ`).
 */
export function boreCutsPart(wasm: ManifoldToplevel, body: Manifold, bore: DrainBore, bottomZ: number, wallMm: number): boolean {
  const temps: CrossSection[] = [];
  const own = (c: CrossSection): CrossSection => {
    temps.push(c);
    return c;
  };
  const partsAt = (z: number): CrossSection[] => own(body.slice(z)).decompose().map(own).filter((p) => p.area() >= MIN_PART_MM2);
  try {
    const disc = own(own(wasm.CrossSection.circle(bore.radiusMm, 64)).translate(bore.at));
    const walls = wallArea(partsAt(bore.topZ), bore.at);
    let below: Part[] = [];
    for (const z of levelsOf(bore, bottomZ, wallMm)) {
      const now = partsAt(z).map((region) => partOn(below, region, own(region.subtract(disc)).area(), z, walls));
      const total = now.reduce((sum, p) => sum + p.area, 0);
      const cut = now.some((part) => {
        if (!isLost(part, walls)) return false;
        // Más abajo sigue una sección igual o mayor: es una columna o un cuello.
        if (part.keptBelow >= part.area * (1 - SAME_AREA_REL)) return true;
        const isFoot = part.fromZ - bottomZ <= FOOT_LEVEL_MM && z - bottomZ <= 2 * FOOT_LEVEL_MM;
        const hasOtherFeet = total - part.area > SAME_AREA_REL * part.area;
        return (isFoot && hasOtherFeet) || shortensTooMuch(part, wallMm);
      });
      if (cut) return true;
      below = now;
    }
    return false;
  } finally {
    for (const c of temps) c.delete();
  }
}
