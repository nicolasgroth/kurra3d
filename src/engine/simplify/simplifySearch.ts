/**
 * @file src/engine/simplify/simplifySearch.ts
 * @description Búsquedas de Simplificar sobre los candidatos de meshoptimizer (`CandidatePool`):
 * - «Por cantidad» (`searchByCount`): pide la cantidad a meshoptimizer (llega ±2) y corrige lo que la limpieza
 *   quita; si la limpieza rechaza el intento, prueba con más triángulos. «Alcanzada» solo si quedó en el objetivo o
 *   hasta `targetSlackRel` debajo. Si el más cercano pierde agujeros pasantes, busca el menor que los conserva dentro
 *   de `genusSlackRel` sobre el objetivo.
 * - «Por tolerancia» (`searchByTolerance`): en la escala fija de error (`SIMPLIFY_ERROR_GRID`) busca el nivel más
 *   alto cuya desviación MEDIDA (`sampledDeviation`) queda en o bajo la tolerancia (galope desde tolerancia/3 y
 *   bisección: la desviación crece con el nivel). El `result_error` de meshoptimizer no se usa para decidir.
 * - Versión segura (`findSafeByTolerance`): la tolerancia más alta (de los niveles de la misma escala) cuyo resultado
 *   de «Por tolerancia» no es destructivo (bisección); así su `toleranceMm` la reproduce exactamente.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { SIMPLIFY_ERROR_GRID, errorLevelMm, nearestErrorLevel, type Candidate, type CandidatePool } from './simplifyCandidates';
import { SIMPLIFY_WARN_LIMITS as L, type SimplifyTargetInfo, type SimplifyTargetStop } from './simplifyTypes';

/** true si `c` mejora a `best` para el objetivo `target` (lo más cercano sin pasarse; si nadie llega, el menor). */
export function improvesTarget(c: Candidate, best: Candidate | null, target: number): boolean {
  if (!best) return true;
  if (c.triangles <= target) return best.triangles > target || c.triangles > best.triangles;
  return best.triangles > target && c.triangles < best.triangles;
}

export interface CountSearchResult {
  /** Elegido, o null si ningún intento pasó la limpieza (no hay reducción válida). */
  best: Candidate | null;
  info: SimplifyTargetInfo;
}

/**
 * «Por cantidad». `before`: triángulos de la original; `genusBefore`: su género (los agujeros que se cuidan).
 * @param now Reloj (pruebas).
 */
export function searchByCount(pool: CandidatePool, target: number, before: number, genusBefore: number, now: () => number): CountSearchResult {
  const t0 = now();
  const floor = Math.floor(target * (1 - L.targetSlackRel));
  const within = (c: Candidate | null) => c !== null && c.triangles <= target && c.triangles >= floor;
  let best: Candidate | null = null;
  let stoppedBy: SimplifyTargetStop = 'reached';
  const over = (): SimplifyTargetStop | null => {
    if (pool.evaluations >= L.targetMaxIterations) return 'iterations';
    if (now() - t0 > L.targetMaxMs) return 'time';
    return null;
  };
  // 1) La cantidad pedida, corrigiendo lo que la limpieza quitó o lo que meshoptimizer no pudo bajar.
  let ask = target;
  let prevTris = Infinity;
  while (!within(best)) {
    const c = pool.byCount(ask);
    if (!c) {
      // La limpieza rechazó el intento (colapso o malla no manifold): uno menos agresivo.
      if (ask >= before - 1) { stoppedBy = 'range'; break; }
      ask = Math.min(before - 1, Math.ceil(ask * 1.5) + 1);
    } else {
      if (improvesTarget(c, best, target)) best = c;
      if (within(c)) break;
      if (c.triangles > target) {
        // meshoptimizer no bajó más (topología): pedir menos no sirve si no cambió nada.
        if (c.triangles >= prevTris || ask <= 4) { stoppedBy = 'range'; break; }
        ask = Math.max(4, ask - (c.triangles - target));
      } else {
        ask = Math.min(before - 1, ask + (target - c.triangles));
      }
      prevTris = c.triangles;
    }
    const reason = over();
    if (reason) { stoppedBy = reason; break; }
  }
  // 2) El más cercano pierde agujeros: el menor que los conserva dentro de la holgura (bisección en la cantidad).
  let genusPreserved = false;
  if (best && best.genus < genusBefore) {
    const ceil = Math.min(before - 1, Math.ceil(target * (1 + L.genusSlackRel)));
    let keep: Candidate | null = null;
    const top = ceil > best.triangles ? pool.byCount(ceil) : null;
    if (top && top.genus >= genusBefore) {
      keep = top;
      let lo = best.triangles, hi = ceil;
      for (let i = 0; i < L.genusExtraIterations && hi - lo > Math.max(1, target * 0.01); i++) {
        const mid = Math.round((lo + hi) / 2);
        const c = pool.byCount(mid);
        if (c && c.genus >= genusBefore) { hi = mid; if (c.triangles < keep.triangles) keep = c; } else lo = mid;
      }
    }
    if (keep) { best = keep; genusPreserved = true; stoppedBy = 'genus'; }
  }
  const reached = within(best);
  if (reached) stoppedBy = 'reached';
  const info: SimplifyTargetInfo = {
    triangles: target, reached, iterations: pool.evaluations, stoppedBy, ...(genusPreserved ? { genusPreserved: true } : {}),
  };
  return { best, info };
}

export interface ToleranceSearchResult {
  /** El de menos triángulos cuya desviación medida ≤ tolerancia, o null si ninguno (sin reducción posible). */
  best: Candidate | null;
  /** Nivel de la escala del elegido (-1 si ninguno). */
  level: number;
}

/** «Por tolerancia»: `toleranceMm` en mm de mundo. */
export function searchByTolerance(pool: CandidatePool, toleranceMm: number): ToleranceSearchResult {
  const K = SIMPLIFY_ERROR_GRID.levels - 1;
  let best: Candidate | null = null;
  let bestLevel = -1;
  const feasible = (k: number): boolean => {
    const c = pool.byLevel(k, toleranceMm);
    // Medida con corte en la tolerancia (rápida): basta saber si se pasa; la exacta se mide para el elegido.
    if (!c || (c.deviationMm ?? pool.deviation(c)) > toleranceMm) return false;
    if (!best || c.triangles < best.triangles || (c.triangles === best.triangles && k < bestLevel)) { best = c; bestLevel = k; }
    return true;
  };
  // Medido: la desviación queda 2–4× sobre el error de meshoptimizer; se empieza en tolerancia/3.
  const k0 = nearestErrorLevel(toleranceMm / 3);
  let lo: number, hi: number;
  if (feasible(k0)) {
    // Galope hacia arriba hasta el primer nivel que se pasa (o el tope de la escala).
    lo = k0; hi = K + 1;
    for (let step = 1; lo < K; step *= 2) {
      const next = Math.min(K, lo + step);
      if (feasible(next)) lo = next;
      else { hi = next; break; }
    }
  } else {
    // Galope hacia abajo hasta el primer nivel que cumple (o ninguno: lo = -1).
    hi = k0; lo = -1;
    for (let step = 1; hi > 0; step *= 2) {
      const next = Math.max(0, hi - step);
      if (feasible(next)) { lo = next; break; }
      hi = next;
    }
  }
  while (hi - lo > 1 && lo >= 0) {
    const mid = (lo + hi) >> 1;
    if (feasible(mid)) lo = mid;
    else hi = mid;
  }
  return { best, level: bestLevel };
}

/**
 * Tolerancias en que se busca la versión segura (mm de mundo): los niveles de la escala de error redondeados a 3
 * cifras, desde la mínima de «Por tolerancia» (`minMm`) y bajo `belowMm`. Como la segura ES el resultado de
 * `searchByTolerance` a una de ellas (función determinista de la tolerancia), pedir «Por tolerancia» con su
 * `toleranceMm` reproduce exactamente la misma malla.
 */
export function safeToleranceSteps(minMm: number, belowMm: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < SIMPLIFY_ERROR_GRID.levels; k++) {
    const t = Number(errorLevelMm(k).toPrecision(3));
    if (t >= minMm && t < belowMm && t !== out.at(-1)) out.push(t);
  }
  return out;
}

export interface SafeSearchResult {
  candidate: Candidate;
  /** Tolerancia de «Por tolerancia» que la reproduce. */
  toleranceMm: number;
}

/**
 * Versión segura: la tolerancia más alta de `tolerances` (crecientes) cuyo resultado de «Por tolerancia» no es
 * destructivo según `isDestructive` (bisección; mide lo barato antes que la desviación). null si ni la menor sirve.
 * `trianglesBefore`: un resultado sin reducción es seguro pero no es candidato.
 */
export function findSafeByTolerance(
  pool: CandidatePool,
  tolerances: readonly number[],
  trianglesBefore: number,
  isDestructive: (c: Candidate, deviationMm: number | null) => boolean,
): SafeSearchResult | null {
  pool.phase = 'safe';
  let best: SafeSearchResult | null = null;
  const ok = (i: number): boolean => {
    const c = searchByTolerance(pool, tolerances[i]).best;
    if (!c || c.triangles >= trianglesBefore) return true;
    if (isDestructive(c, null) || isDestructive(c, pool.deviation(c))) return false;
    if (!best || c.triangles < best.candidate.triangles) best = { candidate: c, toleranceMm: tolerances[i] };
    return true;
  };
  try {
    let lo = -1, hi = tolerances.length;
    // Primero la menor: si ni ésa sirve, no hay segura.
    if (hi === 0 || !ok(0)) return null;
    lo = 0;
    for (let i = 0; i < L.safeSearchSteps && hi - lo > 1; i++) {
      const mid = (lo + hi) >> 1;
      if (ok(mid)) lo = mid;
      else hi = mid;
    }
    return best;
  } finally {
    pool.phase = 'attempt';
  }
}
