/**
 * @file src/engine/simplify/simplifyFloor.ts
 * @description Piso de «Por tolerancia»: cuándo la malla no admite la tolerancia pedida ni en el nivel de error más
 * fino (pliegues de volumen ~0 que meshoptimizer quita con error 0 aunque la superficie se mueva) y cuál es la
 * tolerancia mínima que sí da resultado. Se decide con lo que la búsqueda igual mide (el intento base del nivel de
 * partida) para que el piso salga en pocos intentos y lo que hoy se entrega no cambie ni tarde más.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { SIMPLIFY_LOCK_RETRY, type Candidate, type CandidatePool } from './simplifyCandidates';

/** Desviación `mm` redondeada hacia arriba a 0,01 mm, sin que el error de coma flotante suba un 0,12 exacto a 0,13. */
export function ceilToHundredthMm(mm: number): number {
  return Math.ceil(mm * 100 - 1e-9) / 100;
}

/** ¿Se pasó de `asked` por poco (regla del reintento con vértices fijos: muestreada ≤ `closeMissRel` · tolerancia)? */
function closeMiss(c: Candidate, asked: number): boolean {
  return c.deviationMm! <= SIMPLIFY_LOCK_RETRY.closeMissRel * asked;
}

/**
 * Piso a partir del intento base del nivel 0 (de la caché, o un intento más si falta): su desviación densa exacta hacia
 * arriba a 0,01 mm, si se pasa de `asked` y quita triángulos; undefined si no. Pedir esa cifra hace que ese mismo
 * intento cumpla (la cifra es cierta).
 */
export function floorFromFinest(pool: CandidatePool, asked: number, trianglesBefore: number): number | undefined {
  const base = pool.byLevel(0, asked, 'none');
  if (!base || !(base.triangles < trianglesBefore) || !pool.exceeds(base, asked)) return undefined;
  return ceilToHundredthMm(pool.dense(base));
}

/**
 * Piso temprano, con el nivel de partida `k0` ya elegido. Devuelve la cifra si hay que terminar ahí; undefined si la
 * búsqueda sigue como siempre (y, si termina sin nada, quien llama informa el piso con `floorFromFinest`).
 * - El base de `k0` cumple: sigue la búsqueda (1 intento, el mismo de siempre).
 * - Se pasa por menos de `closeMissRel`: puede ser el piso. Se sondea el nivel 0 con a lo más un reintento con vértices
 *   fijos que no gasta el cupo (`probe`); la malla y el BVH de su base se arman una vez para el reintento y la cifra
 *   (`holdSolids`). Si no cumple: piso en a lo más 3 intentos, 1 con vértices fijos.
 * - Se pasa por `closeMissRel` o más (o la limpieza lo rechaza): el nivel de partida es demasiado agresivo, no es señal
 *   de piso. Primero el base de `k0 − 1`: si cumple, sigue la búsqueda sin intentos extra. Si no, el base del nivel 0:
 *   si se pasa por `closeMissRel` o más, piso en 3 intentos sin vértices fijos; si se pasa por poco, sigue la búsqueda
 *   de siempre (que podrá reintentar donde siempre lo hizo) y el piso se informa al final: es el único rincón en que el
 *   piso puede costar más de 3 intentos.
 */
export function earlyFloor(pool: CandidatePool, asked: number, k0: number, trianglesBefore: number): number | undefined {
  const start = pool.byLevel(k0, asked, 'none');
  if (start && !pool.exceeds(start, asked)) return undefined;
  if (start && closeMiss(start, asked)) {
    return pool.holdSolids(() => {
      const fine = pool.byLevel(0, asked, 'probe');
      if (fine && !pool.exceeds(fine, asked)) return undefined;
      return floorFromFinest(pool, asked, trianglesBefore);
    });
  }
  if (k0 > 0) {
    const below = pool.byLevel(k0 - 1, asked, 'none');
    if (below && !pool.exceeds(below, asked)) return undefined;
  }
  const finest = pool.byLevel(0, asked, 'none');
  if (!finest || !pool.exceeds(finest, asked) || closeMiss(finest, asked)) return undefined;
  return floorFromFinest(pool, asked, trianglesBefore);
}
