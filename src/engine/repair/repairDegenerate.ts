/**
 * @file src/engine/repair/repairDegenerate.ts
 * @description Etapa de Reparar que quita los triángulos colapsados o de área menor que `degenerateAreaMm2` y las caras
 * repetidas (dos opuestas forman una aleta sin espesor: se van ambas).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { faceKey, triangleArea } from './meshDiagnose';
import { compactWork, type RepairWork } from './repairShells';

/**
 * Quita triángulos colapsados o de área menor que `minArea` (`degenerateAreaMm2`) y caras repetidas (dos opuestas =
 * aleta: se van ambas).
 */
export function removeDegenerateAndDuplicates(w: RepairWork, minArea: number): { degenerate: number; duplicate: number } {
  const nT = w.src.length;
  const drop = new Uint8Array(nT);
  const firstOf = new Map<string, number>();
  let degenerate = 0;
  let duplicate = 0;
  for (let t = 0; t < nT; t++) {
    const a = w.tris[t * 3];
    const b = w.tris[t * 3 + 1];
    const c = w.tris[t * 3 + 2];
    if (a === b || b === c || a === c || triangleArea(w.p, a, b, c) < minArea) {
      drop[t] = 1;
      degenerate++;
      continue;
    }
    const key = faceKey(a, b, c);
    const prev = firstOf.get(key);
    if (prev === undefined) {
      firstOf.set(key, t);
      continue;
    }
    drop[t] = 1;
    duplicate++;
    // Mismo sentido de giro: copia exacta. Sentido opuesto: lámina sin espesor, se quitan ambas.
    const pa = w.tris[prev * 3];
    const pb = w.tris[prev * 3 + 1];
    const same = (pa === a && pb === b) || (pa === b && pb === c) || (pa === c && pb === a);
    if (!same && !drop[prev]) {
      drop[prev] = 1;
      duplicate++;
    }
  }
  compactWork(w, drop);
  return { degenerate, duplicate };
}
