/**
 * @file src/engine/screwGrip.ts
 * @description Mide en las mallas si dos roscas armadas se agarran: si se pueden separar tirando de una, sin girarla, no
 * agarran. Sirve para piezas de las que no se conocen las medidas (un agujero ya restado, una tuerca escalada, un
 * recipiente y su tapa). También dice si las piezas no están una dentro de la otra o si se pidieron al revés. Los contornos los
 * lee `screwProfile.ts`.
 * Eje de la rosca: Z por el origen.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { THREAD_MIN_GRIP } from './threadGrip';
import { aroundTurn, commonSpan, fitRing, fitSmoothRing, isAround, levelsBetween, OFF_CENTER_MM, RAYS, screwProfile, TOUCH_MM, type ScrewProfile, type Span } from './screwProfile';

/** `apart`: ninguna rodea a la otra. `swapped`: el «macho» es el que rodea. `loose`: casi no agarran. `uneven`: agarra solo a un lado y no se sabe si es porque está corrida. */
export type ScrewGrip = 'grips' | 'loose' | 'swapped' | 'apart' | 'uneven';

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
/**
 * Cuánto agarra en la dirección `k`, respecto del engrane básico: la hembra queda trabada donde el macho sobresale más que
 * ella por arriba y por abajo, a menos de un avance. Un tope de un solo lado (la cabeza del perno) no cuenta. Negativo: lo
 * que falta para que se alcancen.
 */
function gripAt({ z, outer, inner }: ScrewProfile, k: number, leadMm: number): number {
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
 * Si agarra en suficiente parte de la vuelta. Una hembra corrida hacia un lado parece agarrar más ahí y menos al frente, pero
 * centrada (o al soltarla) no es así: el corrimiento es una onda por vuelta y se descuenta. Solo se puede separar si el resto
 * es liso, a lo más ovalado (una tuerca estirada); una ranura deja unas pocas direcciones fuera de la cuenta. En una rosca que
 * no da la vuelta completa no se puede separar: vale solo si la hembra está centrada, medida del fondo de una rosca al de la otra.
 */
function gripAroundTurn(profile: ScrewProfile, leadMm: number, minGrip: number): 'grips' | 'loose' | 'uneven' {
  const grips = Array.from({ length: RAYS }, (_, k) => gripAt(profile, k, leadMm));
  const holds = (values: readonly number[]) => values.filter((g) => g >= minGrip).length >= MIN_GRIP_TURN * RAYS;
  const ring = fitSmoothRing(grips, SMOOTH_AROUND);
  if (ring) return holds(ring.kept.map((g, k) => g - ring.offset[k])) ? 'grips' : 'loose';
  if (!holds(grips)) return 'loose';
  const boltRoot = aroundTurn(profile, 'outer', Math.min);
  const rootToRoot = fitRing(aroundTurn(profile, 'inner', Math.max).map((r, k) => r - boltRoot[k]));
  return rootToRoot !== null && rootToRoot.offsetSize <= OFF_CENTER_MM ? 'grips' : 'uneven';
}

/** Tramos del largo común de las dos piezas donde se mide; ninguno si no se alcanzan. */
function stretchesOf(male: Manifold, female: Manifold, leadMm: number): Span[] {
  const [from, to] = commonSpan(male, female);
  const length = to - from;
  if (length < leadMm / 2) return [];
  const size = Math.min(length, STRETCH_LEADS * leadMm);
  const count = Math.min(MAX_STRETCHES, Math.ceil(length / size));
  return Array.from({ length: count }, (_, i) => {
    const start = from + (count > 1 ? (i * (length - size)) / (count - 1) : 0);
    return [start, start + size] as const;
  });
}

/** Si `female` rodea a `male`, si lo agarra; `apart` si no lo rodea. */
function gripAround(male: Manifold, female: Manifold, leadMm: number, minGrip: number): Exclude<ScrewGrip, 'swapped'> {
  const step = leadMm / LEVELS_PER_LEAD;
  let worst: 'apart' | 'loose' | 'uneven' = 'apart';
  for (const [from, to] of stretchesOf(male, female, leadMm)) {
    // Un avance más por lado: la última cresta de la hembra se traba con la del macho que asoma.
    const profile = screwProfile(male, female, levelsBetween([from - leadMm, to + leadMm], step));
    if (!isAround(profile, step, leadMm / 3)) continue;
    const grip = gripAroundTurn(profile, leadMm, minGrip);
    if (grip === 'grips') return grip;
    if (worst !== 'uneven') worst = grip;
  }
  return worst;
}

/**
 * Agarre de `female` sobre `male` donde están, con `leadMm` de avance por vuelta. La malla da el agarre hasta 0,01 mm por
 * debajo del real, nunca por encima. No libera las entradas.
 */
export function screwGrip(male: Manifold, female: Manifold, leadMm: number, minGrip = THREAD_MIN_GRIP): ScrewGrip {
  const grip = gripAround(male, female, leadMm, minGrip);
  if (grip === 'grips') return grip;
  const reverse = gripAround(female, male, leadMm, minGrip);
  return reverse === 'grips' || (grip === 'apart' && reverse !== 'apart') ? 'swapped' : grip;
}
