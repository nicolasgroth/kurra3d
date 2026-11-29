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

/**
 * «Por tolerancia»: `asked` en mm de mundo. La búsqueda mide rápido (muestra rala, que subestima) y apunta bajo la
 * tolerancia; el elegido se verifica con la desviación densa. Si la densa se pasa, la meta de la búsqueda se ajusta
 * en la proporción medida (densa / rala) y se repite: los niveles ya medidos salen de la caché, así que cada ronda
 * cuesta poco más que una verificación. Tras `SIMPLIFY_DENSE.adjustRounds` rondas, se baja de a un nivel.
 */
export function searchByTolerance(pool: CandidatePool, asked: number): ToleranceSearchResult {
  let searchTol = asked * SIMPLIFY_DENSE.searchMargin;
  let last: ToleranceSearchResult = { best: null, level: -1 };
  for (let round = 0; round < SIMPLIFY_DENSE.adjustRounds; round++) {
    last = searchSampled(pool, searchTol);
    if (!last.best) return last;
    const best = last.best;
    const dense = pool.withoutBudget(() => pool.dense(best));
    if (dense <= asked) return last;
    searchTol *= Math.min(SIMPLIFY_DENSE.searchMargin, (asked / dense) * 0.95);
  }
  return verifyDense(pool, last.best, last.level, searchTol, asked);
}

/** Galope y bisección en la escala con la medición rala: el de menos triángulos con desviación ≤ `toleranceMm`. */
function searchSampled(pool: CandidatePool, toleranceMm: number): ToleranceSearchResult {
  const K = SIMPLIFY_ERROR_GRID.levels - 1;
  let best: Candidate | null = null;
  let bestLevel = -1;
  const feasible = (k: number): boolean => {
    const c = pool.byLevel(k, toleranceMm);
    // Medida con corte en la tolerancia (rápida): basta saber si se pasa; la exacta se mide para el elegido.
    if (!c || !pool.within(c, toleranceMm)) return false;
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
 * Verifica el elegido con la desviación densa (`CandidatePool.dense`): si pasa de `asked`, baja un nivel y repite
 * (hasta `SIMPLIFY_DENSE.verifyRetries`). Sin tope de presupuesto: acotada por sí misma.
 */
function verifyDense(pool: CandidatePool, best: Candidate | null, level: number, searchTol: number, asked: number): ToleranceSearchResult {
  if (!best) return { best: null, level: -1 };
  return pool.withoutBudget(() => {
    let c: Candidate | null = best;
    for (let k = level, tries = 0; k >= 0 && tries <= SIMPLIFY_DENSE.verifyRetries; k--, tries++) {
      c = k === level ? best : pool.byLevel(k, searchTol);
      if (c && pool.dense(c) <= asked) return { best: c, level: k };
      // Con el tiempo agotado, a lo más dos niveles más: mejor sin reducción (y el aviso) que seguir sin fin.
      if (pool.overTime() && tries >= 2) {
        pool.exhausted = true;
        break;
      }
    }
    return { best: null, level: -1 };
  });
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
    for (let i = 0; i < L.safeSearchSteps && hi - lo > 1; i++) {
      // Primero el nivel 0: si ni el más fino sirve, no hay segura.
      const mid = lo < 0 ? 0 : (lo + hi) >> 1;
      if (ok(mid)) lo = mid;
      else if (mid === 0) return null;
      else hi = mid;
    }
    const found = best as Candidate | null;
    if (!found) return null;
    // La búsqueda apunta al `searchMargin` de la tolerancia: se pide la que deja la del hallado dentro de ese margen.
    const toleranceMm = toleranceOf(pool.dense(found) / SIMPLIFY_DENSE.searchMargin);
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
