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
 * - Versión segura (`findSafeOnLevels`): el nivel más alto de la misma escala que no es destructivo (bisección,
 *   reutilizando la caché) y luego «Por tolerancia» a la tolerancia que lo reproduce.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { SIMPLIFY_ERROR_GRID, nearestErrorLevel, type Candidate, type CandidatePool } from './simplifyCandidates';
import { SIMPLIFY_DENSE } from './simplifyDenseDeviation';
import { SIMPLIFY_SAFE_MIN_REDUCTION_REL, SIMPLIFY_WARN_LIMITS as L, type SimplifyTargetInfo, type SimplifyTargetStop } from './simplifyTypes';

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

/**
 * «Por tolerancia»: `asked` en mm de mundo. Decide con la desviación DENSA (`CandidatePool.exceeds`: corte en el límite,
 * barata) y parte del lado seguro: el nivel de error de `asked · startRel`; desde ahí galopa hacia niveles más
 * agresivos y biseca, guardando siempre el mejor verificado. Si el inicial ya se pasa, baja hasta hallar uno que
 * cumpla. Si el presupuesto se agota, los intentos que faltan cuentan como «se pasa» y queda el mejor verificado
 * (con el aviso `search_budget` que agrega quien llama): nunca «sin reducción» si alguna se verificó.
 */
export function searchByTolerance(pool: CandidatePool, asked: number): ToleranceSearchResult {
  const K = SIMPLIFY_ERROR_GRID.levels - 1;
  let best: Candidate | null = null;
  let bestLevel = -1;
  const feasible = (k: number): boolean => {
    const c = pool.byLevel(k, asked);
    if (!c || pool.exceeds(c, asked)) return false;
    if (!best || c.triangles < best.triangles || (c.triangles === best.triangles && k < bestLevel)) { best = c; bestLevel = k; }
    return true;
  };
  const k0 = nearestErrorLevel(asked * SIMPLIFY_DENSE.startRel);
  let lo: number, hi: number;
  if (feasible(k0)) {
    lo = k0; hi = K + 1;
    for (let step = 1; lo < K; step *= 2) {
      const next = Math.min(K, lo + step);
      if (feasible(next)) lo = next;
      else { hi = next; break; }
    }
  } else {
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

export interface SafeSearchResult {
  candidate: Candidate;
  /** Tolerancia de «Por tolerancia» que la reproduce. */
  toleranceMm: number;
}

/**
 * Versión segura en `SIMPLIFY_WARN_LIMITS.safeSearchSteps` intentos: bisección sobre los niveles de la escala (bajo
 * `belowLevel`) por el más alto que no es destructivo según `isDestructive` (mide lo barato antes que la
 * desviación); los niveles ya medidos por la búsqueda principal salen de la caché. Después, «Por tolerancia» a la
 * tolerancia que lo reproduce (`toleranceOf`): si ese resultado tampoco es destructivo, ésa es la segura (pedir
 * «Por tolerancia» con su `toleranceMm` da exactamente la misma malla). null si ni el nivel más fino sirve.
 */
export function findSafeOnLevels(
  pool: CandidatePool,
  belowLevel: number,
  trianglesBefore: number,
  isDestructive: (c: Candidate, deviationMm: number | null) => boolean,
  toleranceOf: (deviationMm: number) => number,
): SafeSearchResult | null {
  // Sin presupuesto no hay búsqueda de la segura: se informa sin ella (y el aviso del tope).
  if (pool.overTime()) {
    pool.exhausted = true;
    return null;
  }
  pool.phase = 'safe';
  try {
    let best: Candidate | null = null;
    const ok = (k: number): boolean => {
      const c = pool.byLevel(k, Infinity);
      if (!c || c.triangles >= trianglesBefore) return true;
      if (isDestructive(c, null) || isDestructive(c, pool.deviation(c))) return false;
      if (!best || c.triangles < best.triangles) best = c;
      return true;
    };
    let lo = -1, hi = Math.min(belowLevel, SIMPLIFY_ERROR_GRID.levels);
    let fails = 0;
    for (let i = 0; i < L.safeSearchSteps && hi - lo > 1; i++) {
      // Primero el nivel 0: si ni el más fino sirve, no hay segura.
      const mid = lo < 0 ? 0 : (lo + hi) >> 1;
      if (ok(mid)) { lo = mid; fails = 0; continue; }
      if (mid === 0) return null;
      hi = mid;
      // Dos niveles seguidos destructivos sin una segura útil hasta ahora (tinker: todo lo que reduce pierde agujeros):
      // no se gasta el presupuesto buscando una que no hay.
      const useful = best !== null && (best as Candidate).triangles <= trianglesBefore * (1 - SIMPLIFY_SAFE_MIN_REDUCTION_REL);
      if (++fails >= 2 && !useful) break;
    }
    const found = best as Candidate | null;
    if (!found) return null;
    const toleranceMm = toleranceOf(pool.dense(found));
    const again = searchByTolerance(pool, toleranceMm).best;
    // Se usa lo que da «Por tolerancia» a esa tolerancia (reproducible) salvo que deje más triángulos o sea destructivo.
    if (again && again.triangles <= found.triangles && !isDestructive(again, null) && !isDestructive(again, pool.dense(again))) {
      return { candidate: again, toleranceMm };
    }
    return { candidate: found, toleranceMm };
  } finally {
    pool.phase = 'attempt';
  }
}
