/**
 * @file src/engine/screwGrip.ts
 * @description Mide en las mallas si dos roscas armadas se agarran: si se pueden separar tirando de una, sin girarla, no
 * agarran. Sirve para piezas de las que no se conocen las medidas (un agujero ya restado, una tuerca escalada, un
 * recipiente y su tapa). También dice si las piezas no están una dentro de la otra o si se pidieron al revés.
 * Eje de la rosca: Z por el origen.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { THREAD_MIN_GRIP } from './threadGrip';
import { useThenDelete } from './wasmScope';

/** `apart`: ninguna rodea a la otra. `swapped`: el «macho» es el que rodea. `loose`: casi no agarran. */
export type ScrewGrip = 'grips' | 'loose' | 'swapped' | 'apart';

/** Direcciones alrededor del eje donde se mide. */
const RAYS = 36;
/** Parte de la vuelta en que la hembra tiene que rodear al macho: con menos, se sale de lado. */
const MIN_AROUND_TURN = 0.75;
/**
 * Parte de la vuelta en que tiene que agarrarlo. La tapa de paso más fino y una sola vuelta que ofrece el asistente agarra
 * en 0,39 de vuelta, y tirando sin girarla no sale ni apoyada a un lado.
 */
const MIN_GRIP_TURN = 1 / 3;
/**
 * Alturas medidas por avance. No es un número entero para caer en otro punto del filete en cada vuelta: con mucha holgura
 * la cresta de la tuerca es casi un filo, y midiendo siempre igual se pasaría de largo en todas.
 */
const LEVELS_PER_LEAD = 24.3;
/** En piezas largas se mide por tramos de tantos avances, repartidos en el largo común. */
const STRETCH_LEADS = 4;
const MAX_STRETCHES = 6;
/** Engrane básico de una rosca ISO respecto de la altura de filete de su perno (5/8·H contra 17/24·H). */
const BASIC_PER_BOLT_DEPTH = 15 / 17;
/**
 * Cuánto puede quedar sin explicar (en partes del engrane) al describir el agarre alrededor del eje como una pieza corrida y
 * ovalada. Medido: 0,007 en agujeros corridos hasta 0,4 mm; 0,03 a 0,05 en tapas de una vuelta, que no son eso.
 */
const SMOOTH_AROUND = 0.02;
/** Dos caras a menos de esto (mm) se tocan. */
const TOUCH_MM = 1e-3;

type Span = readonly [from: number, to: number];
/** Por altura y dirección: radio exterior del macho y radio donde empieza la hembra que lo rodea (NaN si no hay). */
interface Profile { readonly z: number[]; readonly outer: number[][]; readonly inner: number[][] }

/** Radios donde el contorno de `solid` a la altura `z` cruza cada dirección. */
function crossings(solid: Manifold, z: number): number[][] {
  const out: number[][] = Array.from({ length: RAYS }, () => []);
  const polygons = useThenDelete(solid.slice(z), (section) => section.toPolygons());
  for (let k = 0; k < RAYS; k++) {
    // Corrida para no pasar justo por los vértices de una rosca generada.
    const angle = (2 * Math.PI * (k + 0.37)) / RAYS;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    for (const polygon of polygons) {
      let [px, py] = polygon[polygon.length - 1];
      let before = c * py - s * px;
      for (const [x, y] of polygon) {
        const side = c * y - s * x;
        if (before < 0 !== side < 0) {
          const t = before / (before - side);
          const r = c * (px + t * (x - px)) + s * (py + t * (y - py));
          if (r > 0) out[k].push(r);
        }
        [px, py, before] = [x, y, side];
      }
    }
  }
  return out;
}

function profileOf(male: Manifold, female: Manifold, [from, to]: Span, step: number): Profile {
  const profile: Profile = { z: [], outer: [], inner: [] };
  for (let z = from + step / 2; z < to; z += step) {
    const outer = crossings(male, z).map((radii) => (radii.length > 0 ? Math.max(...radii) : NaN));
    const inner = crossings(female, z).map((radii, k) => {
      const around = radii.filter((r) => r >= outer[k] - TOUCH_MM);
      return around.length > 0 ? Math.min(...around) : NaN;
    });
    profile.z.push(z);
    profile.outer.push(outer);
    profile.inner.push(inner);
  }
  return profile;
}

/**
 * Cuánto agarra en la dirección `k`, respecto del engrane básico: la hembra queda trabada donde el macho sobresale más que
 * ella por arriba y por abajo, a menos de un avance. Un tope de un solo lado (la cabeza del perno) no cuenta. Negativo: lo
 * que falta para que se alcancen.
 */
function gripAt({ z, outer, inner }: Profile, k: number, leadMm: number): number {
  let best = -Infinity;
  for (let i = 0; i < z.length; i++) {
    if (Number.isNaN(inner[i][k])) continue;
    let [below, above, root] = [-Infinity, -Infinity, Infinity];
    for (let j = 0; j < z.length; j++) {
      const r = outer[j][k];
      if (Number.isNaN(r) || Math.abs(z[j] - z[i]) > leadMm) continue;
      if (j <= i) below = Math.max(below, r);
      if (j >= i) above = Math.max(above, r);
      root = Math.min(root, r);
    }
    const crest = Math.min(below, above);
    if (crest - root > TOUCH_MM) best = Math.max(best, (crest - inner[i][k]) / (BASIC_PER_BOLT_DEPTH * (crest - root)));
  }
  return best;
}

/**
 * Quita del agarre en cada dirección lo que se debe a que la hembra está corrida hacia un lado: ahí parece agarrar más y al
 * frente menos, pero centrada (o al soltarla) no es así. El corrimiento es una onda por vuelta. Solo se puede separar si el
 * resto es liso, a lo más ovalado (una tuerca estirada); en una rosca que no da la vuelta completa se deja como está.
 */
function centered(grips: readonly number[]): readonly number[] {
  if (!grips.every(Number.isFinite)) return grips;
  const wave = (turns: number) => {
    const angle = (k: number) => (2 * Math.PI * turns * k) / RAYS;
    const sum = (f: (a: number) => number) => (2 / RAYS) * grips.reduce((acc, g, k) => acc + g * f(angle(k)), 0);
    const [c, s] = [sum(Math.cos), sum(Math.sin)];
    return grips.map((_, k) => c * Math.cos(angle(k)) + s * Math.sin(angle(k)));
  };
  const mean = grips.reduce((acc, g) => acc + g, 0) / RAYS;
  const [offset, oval] = [wave(1), wave(2)];
  const rest = Math.sqrt(grips.reduce((acc, g, k) => acc + (g - mean - offset[k] - oval[k]) ** 2, 0) / RAYS);
  return rest < SMOOTH_AROUND ? grips.map((g, k) => g - offset[k]) : grips;
}

/** Tramos del largo común de las dos piezas donde se mide; ninguno si no se alcanzan. */
function stretchesOf(male: Manifold, female: Manifold, leadMm: number): Span[] {
  const [m, f] = [male.boundingBox(), female.boundingBox()];
  const [from, to] = [Math.max(m.min[2], f.min[2]), Math.min(m.max[2], f.max[2])];
  const length = to - from;
  if (length < leadMm / 2) return [];
  const size = Math.min(length, STRETCH_LEADS * leadMm);
  const count = Math.min(MAX_STRETCHES, Math.ceil(length / size));
  return Array.from({ length: count }, (_, i) => {
    const start = from + (count > 1 ? (i * (length - size)) / (count - 1) : 0);
    return [start, start + size] as const;
  });
}

const allRays = Array.from({ length: RAYS }, (_, k) => k);

/** Si `female` rodea a `male`, si lo agarra; `apart` si no lo rodea. */
function gripAround(male: Manifold, female: Manifold, leadMm: number, minGrip: number): Exclude<ScrewGrip, 'swapped'> {
  const step = leadMm / LEVELS_PER_LEAD;
  let isAround = false;
  for (const [from, to] of stretchesOf(male, female, leadMm)) {
    // Un avance más por lado: la última cresta de la hembra se traba con la del macho que asoma.
    const profile = profileOf(male, female, [from - leadMm, to + leadMm], step);
    const levelsAround = (k: number) => profile.inner.filter((row) => !Number.isNaN(row[k])).length;
    if (allRays.filter((k) => levelsAround(k) * step >= leadMm / 3).length < MIN_AROUND_TURN * RAYS) continue;
    isAround = true;
    if (centered(allRays.map((k) => gripAt(profile, k, leadMm))).filter((g) => g >= minGrip).length >= MIN_GRIP_TURN * RAYS) return 'grips';
  }
  return isAround ? 'loose' : 'apart';
}

/**
 * Agarre de `female` sobre `male` donde están, con `leadMm` de avance por vuelta. La malla da el agarre hasta 0,01 mm por
 * debajo del real, nunca por encima. No libera las entradas.
 */
export function screwGrip(male: Manifold, female: Manifold, leadMm: number, minGrip = THREAD_MIN_GRIP): ScrewGrip {
  const grip = gripAround(male, female, leadMm, minGrip);
  return grip === 'apart' && gripAround(female, male, leadMm, minGrip) !== 'apart' ? 'swapped' : grip;
}
