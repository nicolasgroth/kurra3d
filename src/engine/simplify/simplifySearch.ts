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
import { earlyFloor, floorFromFinest } from './simplifyFloor';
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
 * «Por cantidad». `before`: triángulos de la original; `genusBefore`: su género (los agujeros que se cuidan). Se corta
 * por cantidad de intentos (`targetMaxIterations`), nunca por tiempo: el resultado es el mismo en cualquier máquina.
 */
export function searchByCount(pool: CandidatePool, target: number, before: number, genusBefore: number): CountSearchResult {
  const floor = Math.floor(target * (1 - L.targetSlackRel));
  const within = (c: Candidate | null) => c !== null && c.triangles <= target && c.triangles >= floor;
  let best: Candidate | null = null;
  let stoppedBy: SimplifyTargetStop = 'reached';
  const over = (): SimplifyTargetStop | null => {
    if (pool.evaluations >= L.targetMaxIterations) return 'iterations';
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
  /**
   * Solo si ni el nivel más fino cumple pero sí quita triángulos: la tolerancia mínima que da resultado (desviación
   * densa del intento base del nivel 0, hacia arriba a 0,01 mm). Pedirla hace que ese intento cumpla.
   */
  floorMm?: number;
}

/**
 * «Por tolerancia»: `asked` en mm de mundo. Decide con la desviación DENSA (`CandidatePool.exceeds`: corte en el límite,
 * barata) y parte del lado seguro: el nivel de error de `asked · startRel`; desde ahí galopa hacia niveles más
 * agresivos y biseca, guardando siempre el mejor verificado. Si el inicial ya se pasa, baja hasta hallar uno que
 * cumpla. Si el presupuesto se agota, los intentos que faltan cuentan como «se pasa» y queda el mejor verificado
 * (con el aviso `search_budget` que agrega quien llama): nunca «sin reducción» si alguna se verificó.
 * Con `floor` (la búsqueda principal; la versión segura no lo pasa y busca como siempre) detecta el piso de la malla:
 * temprano (`earlyFloor`, termina ahí) o, si la búsqueda termina sin nada, con el base del nivel 0
 * (`floorFromFinest`). `floor.trianglesBefore`: los de la original (sin piso si el nivel 0 no quita ninguno).
 */
export function searchByTolerance(pool: CandidatePool, asked: number, floor?: { trianglesBefore: number }): ToleranceSearchResult {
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
  if (floor) {
    const floorMm = earlyFloor(pool, asked, k0, floor.trianglesBefore);
    if (floorMm !== undefined) return { best: null, level: -1, floorMm };
  }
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
  // Sin nada verificado porque el presupuesto se agotó bajando: el nivel más fino, una vez, fuera del presupuesto. Así
  // el resultado no depende de cuánto tardó cada intento (tinker a 0,3 mm salía «sin reducción» o no según la carga).
  if (!best && pool.exhausted) pool.withoutBudget(() => feasible(0));
  // Sin resultado: el piso igual se informa (el base del nivel 0 ya está en la caché salvo rincones del presupuesto).
  const floorMm = !best && floor ? floorFromFinest(pool, asked, floor.trianglesBefore) : undefined;
  if (floorMm !== undefined) return { best: null, level: -1, floorMm };
  return { best, level: bestLevel };
}

export interface SafeSearchResult {
  candidate: Candidate;
  /** Tolerancia de «Por tolerancia» que la reproduce. */
  toleranceMm: number;
}

/**
 * Versión segura: la reducción no destructiva con menos triángulos. Parte de lo ya medido (caché de la búsqueda
 * principal: la mejor segura de ahí es el piso, así más tolerancia nunca entrega menos) y biseca sobre los niveles de la
 * escala (bajo `belowLevel`) en `SIMPLIFY_WARN_LIMITS.safeSearchSteps` intentos; corta tras dos niveles destructivos
 * seguidos si todavía no hay ninguna reducción segura. Si ningún nivel sirve, biseca por cantidad entre
 * `requestedTriangles` y la original. «No destructivo» se decide con los mismos números que se informan: lo barato (`cheapDestructive`)
 * y la desviación DENSA contra `deviationLimit(c)` (`CandidatePool.exceeds`). Después prueba «Por tolerancia» a la
 * tolerancia que lo reproduce (`toleranceOf`) y lo usa si deja igual o menos triángulos y tampoco es destructivo.
 * null si no hay ninguna reducción segura.
 */
/** Chequeos densos sobre candidatos de la caché al buscar la versión segura (cada uno rehace el sólido). */
const SAFE_CACHE_CHECKS = 6;

export function findSafeOnLevels(
  pool: CandidatePool,
  belowLevel: number,
  trianglesBefore: number,
  cheapDestructive: (c: Candidate) => boolean,
  deviationLimit: (c: Candidate) => number,
  toleranceOf: (deviationMm: number) => number,
  requestedTriangles?: number,
): SafeSearchResult | null {
  const isSafe = (c: Candidate) =>
    c.triangles < trianglesBefore && !cheapDestructive(c) && !pool.exceeds(c, deviationLimit(c));
  pool.phase = 'safe';
  try {
    let best: Candidate | null = null;
    const consider = (c: Candidate) => { if (isSafe(c) && (!best || c.triangles < best.triangles)) best = c; };
    // 1) Lo ya medido: la caché de la búsqueda principal, de menos a más triángulos, hasta el primero seguro.
    // Aun con el presupuesto agotado: son candidatos ya medidos (a lo más `SAFE_CACHE_CHECKS` chequeos densos), y es lo
    // que asegura que más tolerancia nunca entregue menos (tinker a 0,5 mm frente a 0,1 mm).
    let checks = 0;
    for (const c of pool.cached().sort((a, b) => a.triangles - b.triangles)) {
      if (best || checks >= SAFE_CACHE_CHECKS) break;
      if (c.triangles >= trianglesBefore || cheapDestructive(c)) continue;
      checks++;
      consider(c);
    }
    // 2) Con presupuesto: bisección sobre los niveles por una con menos triángulos (los niveles medidos salen de la caché).
    if (!pool.overTime()) {
      let lo = -1, hi = Math.min(belowLevel, SIMPLIFY_ERROR_GRID.levels);
      let fails = 0;
      for (let i = 0; i < L.safeSearchSteps && hi - lo > 1; i++) {
        const mid = lo < 0 ? 0 : (lo + hi) >> 1;
        const c = pool.byLevel(mid, Infinity);
        // Sin reducción también es «seguro» para la bisección (pero no es candidato).
        const ok = !c || c.triangles >= trianglesBefore || isSafe(c);
        if (c && ok) consider(c);
        if (ok) { lo = mid; fails = 0; continue; }
        if (mid === 0) break;
        hi = mid;
        // Dos niveles seguidos destructivos sin ninguna reducción segura hasta ahora: no se gasta el presupuesto.
        if (++fails >= 2 && !best) break;
      }
    } else {
      pool.exhausted = true;
    }
    // 3) Ningún nivel sirve (un defecto de la malla mueve la superficie ya desde el error más fino: el busto de 2,4 M
    //    triángulos pierde 2 agujeros con 0,85 mm en el nivel 0): bisección por CANTIDAD entre lo pedido y la original.
    //    meshoptimizer colapsa en orden de costo, así que con más triángulos solo hace los colapsos más baratos
    //    (2 000 000 de 2 375 142: 0,044 mm, sin agujeros perdidos que importen).
    let byCount = false;
    if (!best && requestedTriangles !== undefined && requestedTriangles < trianglesBefore) {
      byCount = true;
      let lo = requestedTriangles, hi = trianglesBefore;
      for (let i = 0; i < L.safeCountSteps && hi - lo > Math.max(1, trianglesBefore * 0.005); i++) {
        const mid = Math.round((lo + hi) / 2);
        const c = pool.byCount(mid);
        if (c && isSafe(c)) { hi = mid; consider(c); } else lo = mid;
      }
    }
    const found = best as Candidate | null;
    if (!found) return null;
    const toleranceMm = toleranceOf(pool.dense(found));
    // La de cantidad no sale de la escala de error: «Por tolerancia» no la reproduce y buscarla costaría una búsqueda
    // entera (minutos en mallas de millones). Su `toleranceMm` es solo la desviación que tiene.
    const again = pool.overTime() || byCount ? null : searchByTolerance(pool, toleranceMm).best;
    if (again && again.triangles <= found.triangles && isSafe(again)) return { candidate: again, toleranceMm };
    return { candidate: found, toleranceMm };
  } finally {
    pool.phase = 'attempt';
  }
}
