/**
 * @file src/engine/zones/zonePlaneRefine.ts
 * @description Afinado del plano de una frontera (diseño, sección 5, desde el lote 2): búsqueda acotada alrededor del
 * plano de mejor ajuste (PCA) que maximiza la pureza y la completitud simuladas del corte. Dos pasadas de 27
 * candidatos: desplazamiento a lo largo de la normal en {−p, 0, +p} y dos inclinaciones alrededor del centro del lazo
 * en {−q, 0, +q}; la primera con p = 10 % del lazo y q = 6°, la segunda con la mitad alrededor del mejor. Un candidato
 * solo reemplaza al vigente si no baja ni la pureza ni la completitud del plano de PCA y suma más entre las dos; a
 * igualdad queda el anterior (el de PCA va primero), así el afinado nunca empeora el plan y es determinista. Si el
 * plano de PCA ya da 99 % de pureza y de completitud, no se afina (lo que queda por ganar no paga las simulaciones).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { dot3, normalize3, type Plane } from './zoneLinalg';
import type { CutSimulation } from './zoneSimulate';

/** Desplazamiento máximo de la primera pasada, relativo al tamaño del lazo. */
export const ZONE_REFINE_SHIFT_REL = 0.1;
/** Inclinación máxima de la primera pasada (grados). */
export const ZONE_REFINE_TILT_DEG = 6;
const PASSES = 2;
const EPS = 1e-12;
/** Pureza y completitud desde las que el plano de PCA no se afina. */
export const ZONE_REFINE_GOOD = 0.99;

/** Dos direcciones unitarias perpendiculares a `n` y entre sí (estables: parten del eje menos alineado). */
function tangents(n: Vec3): [Vec3, Vec3] {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  const seed: Vec3 = ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1];
  const d = dot3(seed, n);
  const u = normalize3([seed[0] - d * n[0], seed[1] - d * n[1], seed[2] - d * n[2]]);
  const v: Vec3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  return [u, v];
}

export interface RefinedPlane extends CutSimulation {
  plane: Plane;
  /** El plano cambió respecto del de PCA. */
  refined: boolean;
}

/**
 * Afinado de `plane` (el de PCA) para una frontera cuyo lazo mide `loopSizeMm` y tiene centro `center`. `simulate`
 * corre el corte simulado con un plano dado.
 */
export function refineZonePlane(
  plane: Plane, center: Vec3, loopSizeMm: number, simulate: (p: Plane) => CutSimulation,
): RefinedPlane {
  const base = simulate(plane);
  let best: RefinedPlane = { plane, ...base, refined: false };
  // Sin lazo, o con un corte ya casi perfecto (lo que queda por ganar no vale las 52 simulaciones), queda el de PCA.
  if (!(loopSizeMm > 0) || (base.purity >= ZONE_REFINE_GOOD && base.completeness >= ZONE_REFINE_GOOD)) return best;
  let shift = ZONE_REFINE_SHIFT_REL * loopSizeMm;
  let tilt = Math.tan((ZONE_REFINE_TILT_DEG * Math.PI) / 180);
  for (let pass = 0; pass < PASSES; pass++) {
    const around = best.plane;
    const [u, v] = tangents(around.normal);
    // Centro del lazo llevado al plano vigente: las inclinaciones giran alrededor de él.
    const h = dot3(around.normal, center) - around.offset;
    const pivot: Vec3 = [center[0] - h * around.normal[0], center[1] - h * around.normal[1], center[2] - h * around.normal[2]];
    for (const a of [0, -1, 1]) {
      for (const b of [0, -1, 1]) {
        const n = normalize3([
          around.normal[0] + tilt * (a * u[0] + b * v[0]),
          around.normal[1] + tilt * (a * u[1] + b * v[1]),
          around.normal[2] + tilt * (a * u[2] + b * v[2]),
        ]);
        for (const d of [0, -1, 1]) {
          if (a === 0 && b === 0 && d === 0) continue;
          const candidate: Plane = { normal: n, offset: dot3(n, pivot) + d * shift };
          const sim = simulate(candidate);
          if (sim.purity < base.purity - EPS || sim.completeness < base.completeness - EPS) continue;
          if (sim.purity + sim.completeness <= best.purity + best.completeness + EPS) continue;
          best = { plane: candidate, ...sim, refined: true };
        }
      }
    }
    shift /= 2;
    tilt = Math.tan(Math.atan(tilt) / 2);
  }
  return best;
}
