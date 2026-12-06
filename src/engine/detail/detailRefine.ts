/**
 * @file src/engine/detail/detailRefine.ts
 * @description Escalera de subdivisión de «Detallar»: `refineToTolerance` parte con `DETAIL_LADDER_START` veces la
 * tolerancia pedida y la baja a la mitad en cada paso hasta llegar a ella. No lanza un paso cuya estimación (3 veces
 * los triángulos del anterior, o de la entrada en el primero) pase el tope; descarta el que igual salga sobre el tope y
 * se queda con el último que cupo. Cada paso parte del sólido con tangentes (no del paso anterior), así la malla final
 * no depende de los pasos previos. Libera todo lo que descarta, también si un paso lanza o se cancela.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { throwIfDetailAborted } from './detailOptions';

/** La escalera empieza en 8 veces la tolerancia pedida: 8t, 4t, 2t, t. */
export const DETAIL_LADDER_START = 8;
/** Estimación del crecimiento de un paso al siguiente (bajar la tolerancia a la mitad). */
export const DETAIL_STEP_GROWTH = 3;

export interface LadderOptions {
  toleranceMm: number;
  maxTriangles: number;
  signal?: AbortSignal;
  onProgress?: (phase: string) => void;
}

export interface LadderResult {
  /** Último paso que cupo (`null` si ninguno); quien llama lo libera. */
  refined: Manifold | null;
  /** Tolerancia de ese paso. */
  toleranceMm: number | null;
  /** El tope cortó la escalera antes de llegar a la tolerancia pedida. */
  budgetReached: boolean;
  /** El paso que quedó tiene más triángulos que el sólido de entrada (si no, no hubo nada que detallar). */
  subdivided: boolean;
}

/** Tolerancias de la escalera, de gruesa a fina. */
export function ladderTolerances(toleranceMm: number): number[] {
  const out: number[] = [];
  for (let f = DETAIL_LADDER_START; f >= 1; f /= 2) out.push(toleranceMm * f);
  return out;
}

/** Sube la escalera sobre `smoothed` (sólido con tangentes); no lo libera. */
export function refineLadder(smoothed: Manifold, inputTriangles: number, opts: LadderOptions): LadderResult {
  const tols = ladderTolerances(opts.toleranceMm);
  let kept: Manifold | null = null;
  let keptTol: number | null = null;
  let previous = inputTriangles;
  const done = (budgetReached: boolean): LadderResult =>
    ({ refined: kept, toleranceMm: keptTol, budgetReached, subdivided: kept !== null && kept.numTri() > smoothed.numTri() });
  try {
    for (let i = 0; i < tols.length; i++) {
      opts.onProgress?.(`detail:refine:${i + 1}/${tols.length}`);
      throwIfDetailAborted(opts.signal);
      if (previous * DETAIL_STEP_GROWTH > opts.maxTriangles) return done(true);
      const step = smoothed.refineToTolerance(tols[i]);
      const tris = step.numTri();
      if (tris > opts.maxTriangles) {
        step.delete();
        return done(true);
      }
      kept?.delete();
      kept = step;
      keptTol = tols[i];
      previous = tris;
    }
    return done(false);
  } catch (err) {
    kept?.delete();
    throw err;
  }
}
