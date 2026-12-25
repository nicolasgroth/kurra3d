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
 * Si a una columna o una pata le queda menos sección que antes pero no se corta, se dice cuánta (`leftShare`).
 * Las secciones se calculan una vez por altura y sirven para todos los lugares y radios que se prueban.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { locate, noiseAreaMm2, signedArea, type Polygons, type Pt } from './drainSpot';

/** Separación entre las alturas que se miran (mm; en un orificio largo se dobla), y cuántas como máximo. */
const LEVEL_STEP_MM = 0.25;
const MAX_LEVELS = 60;
/** Alturas guardadas desde las que se empieza de nuevo, para no acumular memoria. */
const MAX_KEPT_LEVELS = 240;
/** Altura sobre la cama (mm) donde se mide un apoyo, y también lo que dos apoyos pueden diferir. */
const FOOT_LEVEL_MM = 0.2;
/** Lo que hay sobre el orificio, dentro de esta parte de un espesor de pared, quedaría sostenido solo por una lámina. */
const THIN_PLATE_WALLS = 0.75;
/** Parte de la sección que tiene que quedar. */
const MIN_LEFT = 0.4;
/** Con menos que esto se da por perdida entera. */
const GONE_LEFT = 0.05;
/** Si a una columna o una pata le queda menos que esto, se avisa. */
const NOTICED_LEFT = 0.95;
/**
 * Una punta es pareja si a media altura ya tiene esta parte de su sección (tallo: 1; esfera: 0,5; cono: 0,25). De esas no
 * basta con dejar una lonja: de una esfera o un cono queda un anillo que crece hacia arriba.
 */
const EVEN_SHAPE = 0.65;
/**
 * Alto (en espesores) en que se mira si una parte es una columna o una pata: se ensancha menos que eso. Una más baja es un
 * relieve de la pared, y una que se abre más es la cáscara de un fondo curvo, que el orificio solo cruza.
 */
const COLUMN_WALLS = 0.75;
/** Diferencia relativa con que dos secciones cuentan como la misma. */
const SAME_AREA_REL = 0.01;
/** Secciones menores (mm²) son ruido de la malla. */
const MIN_PART_MM2 = 0.05;

/** Orificio vertical (marco de impresión): de `startZ` hasta `topZ`, ya dentro del hueco, que ahí parte en `floorZ`. */
export interface DrainBore { at: Pt; radiusMm: number; startZ: number; floorZ: number; topZ: number }

export interface BoreEffect {
  /** Cortaría una columna, un cuello, una pata o un tallo. */
  cuts: boolean;
  /** La menor parte de su sección (sin contar el hueco) que le queda a una columna o una pata; 1 si ninguna pierde. */
  leftShare: number;
}

/** Una parte de la sección a cierta altura. */
interface Section {
  region: CrossSection;
  area: number;
  min: Pt;
  max: Pt;
  /** Las partes sobre las que está, por altura de abajo. */
  under: Map<number, Section[]>;
}

/** Lo que medía una parte a cierta altura. */
interface Level { z: number; area: number; width: number }

/** Una parte de la sección vista con un orificio: lo que le deja, y lo que se vio de ella más abajo. */
interface Part {
  z: number;
  /** Su área, y la que le deja el orificio (mm²). */
  area: number;
  left: number;
  /** Dónde empieza por abajo (mm). */
  fromZ: number;
  /** Alturas revisadas hasta esta, con su área (mm²) y su ancho (mm) en cada una. */
  profile: Level[];
  /** La mayor sección que se conserva más abajo (mm²); 0 si el orificio se las lleva todas. */
  keptBelow: number;
}

/** La sección que importa de una parte: la suya, o la de las paredes del hueco (`walls`) si es menos. */
const firmArea = ({ area }: Part, walls: number): number => Math.min(area, walls);

/** Si el orificio se lleva más de lo admitido de esa parte. */
const isLost = (part: Part, walls: number): boolean => part.left < MIN_LEFT * firmArea(part, walls);

const apart = (a: { min: Pt; max: Pt }, b: { min: Pt; max: Pt }): boolean =>
  a.max[0] <= b.min[0] || b.max[0] <= a.min[0] || a.max[1] <= b.min[1] || b.max[1] <= a.min[1];

/** Si dos partes comparten área. */
function overlap(a: Section, b: Section): boolean {
  if (apart(a, b)) return false;
  const common = a.region.intersect(b.region);
  try {
    return common.area() > 0;
  } finally {
    common.delete();
  }
}

/** Si la parte mide casi lo mismo a media altura que aquí. */
function isEven({ z, fromZ, area, profile }: Part): boolean {
  const middle = profile.findLast((at) => at.z <= (z + fromZ) / 2) ?? profile[0];
  return middle.area >= EVEN_SHAPE * area;
}

/** Si una punta que se pierde a esta altura ya se acortó más de lo que mide la pared (o es pareja, y se partiría). */
const shortensTooMuch = (part: Part, wallMm: number): boolean =>
  part.z - part.fromZ > wallMm && (isEven(part) || part.left < GONE_LEFT * part.area);

/** Si más abajo se conserva una sección igual o mayor: es una columna o un cuello. */
const standsOnSame = ({ keptBelow, area }: Part): boolean => keptBelow >= area * (1 - SAME_AREA_REL);

/** Secciones de la pieza ahuecada y sin orificios (`body`, marco de impresión, con su punto más bajo en `bottomZ`). */
export class PieceSections {
  private readonly levels = new Map<number, Section[]>();

  constructor(
    private readonly wasm: ManifoldToplevel, private readonly body: Manifold, private readonly cavities: readonly Manifold[],
    private readonly bottomZ: number, private readonly wallMm: number,
  ) {}

  /** La sección a la altura `z`, sin los pedazos de ruido que quedan rodeados por un hueco. */
  private sliceAt(z: number): CrossSection {
    const raw = this.body.slice(z);
    const polys = raw.toPolygons() as Polygons;
    const small = new Set(polys.filter((p) => signedArea(p) > 0 && signedArea(p) < noiseAreaMm2(this.wallMm)));
    if (small.size === 0) return raw;
    const hollow: Polygons = [];
    for (const cavity of this.cavities) {
      const { min, max } = cavity.boundingBox();
      if (z <= min[2] || z >= max[2]) continue;
      const section = cavity.slice(z);
      hollow.push(...(section.toPolygons() as Polygons).filter((p) => signedArea(p) > 0));
      section.delete();
    }
    const kept = polys.filter((p) => !small.has(p) || !hollow.some((outline) => locate([outline], p[0]).inside));
    if (kept.length === polys.length) return raw;
    raw.delete();
    return new this.wasm.CrossSection(kept, 'Positive');
  }

  /** Partes de la sección a la altura `z`. */
  private at(z: number): Section[] {
    const known = this.levels.get(z);
    if (known) return known;
    const whole = this.sliceAt(z);
    const out: Section[] = [];
    for (const region of whole.decompose()) {
      const area = region.area();
      if (area < MIN_PART_MM2) {
        region.delete();
        continue;
      }
      const { min, max } = region.bounds();
      out.push({ region, area, min: [min[0], min[1]], max: [max[0], max[1]], under: new Map() });
    }
    whole.delete();
    this.levels.set(z, out);
    return out;
  }

  private under(section: Section, belowZ: number): Section[] {
    let found = section.under.get(belowZ);
    if (!found) section.under.set(belowZ, found = this.at(belowZ).filter((s) => overlap(s, section)));
    return found;
  }

  /** Alturas a mirar, de abajo hacia arriba; incluye la de los apoyos. Son las mismas para todos los orificios del mismo largo. */
  private levelsOf(bore: DrainBore): number[] {
    const from = Math.max(bore.startZ, this.bottomZ), to = bore.topZ + THIN_PLATE_WALLS * this.wallMm;
    let step = LEVEL_STEP_MM;
    while ((to - from) / step > MAX_LEVELS) step *= 2;
    const out: number[] = [];
    for (let k = Math.max(0, Math.floor((from - this.bottomZ) / step - 0.5)); ; k++) {
      const z = this.bottomZ + (k + 0.5) * step;
      if (z >= to) break;
      if (z > from) out.push(z);
    }
    const foot = this.bottomZ + FOOT_LEVEL_MM;
    if (foot > from && foot < to) out.push(foot);
    return out.sort((p, q) => p - q);
  }

  /** Sección de las paredes del hueco donde entra el orificio, a media entrada y donde termina: la parte más chica que lo rodea. */
  private wallArea({ at, floorZ, topZ }: DrainBore): number {
    const around = [(floorZ + topZ) / 2, topZ].flatMap((z) => this.at(z)).filter(({ min, max }) => at[0] > min[0] && at[0] < max[0] && at[1] > min[1] && at[1] < max[1]);
    return around.reduce((least, s) => Math.min(least, s.area), Infinity);
  }

  /** Lo que ese orificio le haría a las columnas, cuellos, patas y tallos de la pieza. */
  effectOf(bore: DrainBore): BoreEffect {
    if (this.levels.size > MAX_KEPT_LEVELS) this.dispose();
    const [x, y] = bore.at, r = bore.radiusMm;
    const reach = { min: [x - r, y - r] as Pt, max: [x + r, y + r] as Pt };
    const circle = this.wasm.CrossSection.circle(r, 64);
    const disc = circle.translate(bore.at);
    const walls = this.wallArea(bore);
    const levels = this.levelsOf(bore);
    const seen = new Map<Section, Part>();
    const leftOf = (s: Section): number => {
      if (apart(s, reach)) return s.area;
      const rest = s.region.subtract(disc);
      const area = rest.area();
      rest.delete();
      return area;
    };
    /** La parte `s` del nivel `i`, continuando las del nivel anterior sobre las que está. */
    const partOf = (s: Section, i: number): Part => {
      const known = seen.get(s);
      if (known) return known;
      const z = levels[i];
      const below = i === 0 ? [] : this.under(s, levels[i - 1]).map((u) => partOf(u, i - 1));
      const profile = new Map<number, Level>();
      for (const p of below) {
        for (const at of p.profile) {
          const sum = profile.get(at.z);
          profile.set(at.z, { z: at.z, area: at.area + (sum?.area ?? 0), width: Math.max(at.width, sum?.width ?? 0) });
        }
      }
      profile.set(z, { z, area: s.area, width: Math.min(s.max[0] - s.min[0], s.max[1] - s.min[1]) });
      const part: Part = {
        z, area: s.area, left: leftOf(s),
        fromZ: below.reduce((low, p) => Math.min(low, p.fromZ), z),
        profile: [...profile.values()],
        keptBelow: below.reduce((most, p) => Math.max(most, p.keptBelow, isLost(p, walls) ? 0 : p.area), 0),
      };
      seen.set(s, part);
      return part;
    };
    try {
      let leftShare = 1;
      for (let i = 0; i < levels.length; i++) {
        const now = this.at(levels[i]);
        for (const s of now) {
          if (apart(s, reach)) continue;
          const part = partOf(s, i);
          if (isLost(part, walls)) {
            if (this.breaks(part, now)) return { cuts: true, leftShare: 0 };
          } else if (part.z <= bore.topZ && this.isColumn(part)) {
            leftShare = Math.min(leftShare, part.left / firmArea(part, walls));
          }
        }
      }
      return { cuts: false, leftShare: leftShare < NOTICED_LEFT ? leftShare : 1 };
    } finally {
      circle.delete();
      disc.delete();
    }
  }

  /** Si esa parte es una columna, una pata, un tallo o un cuello: tiene alto, y hacia arriba no se abre. */
  private isColumn(part: Part): boolean {
    const tall = COLUMN_WALLS * this.wallMm;
    const lower = part.profile.findLast((at) => at.z <= part.z - tall);
    return lower !== undefined && part.profile.at(-1)!.width - lower.width <= tall && (standsOnSame(part) || isEven(part));
  }

  /** Si perder esa parte rompe la pieza. `now`: todas las de su altura. */
  private breaks(part: Part, now: readonly Section[]): boolean {
    if (standsOnSame(part)) return true;
    const isFoot = part.fromZ - this.bottomZ <= FOOT_LEVEL_MM && part.z - this.bottomZ <= 2 * FOOT_LEVEL_MM;
    const others = now.reduce((sum, s) => sum + s.area, 0) - part.area;
    return (isFoot && others > SAME_AREA_REL * part.area) || shortensTooMuch(part, this.wallMm);
  }

  dispose(): void {
    for (const sections of this.levels.values()) for (const { region } of sections) region.delete();
    this.levels.clear();
  }
}
