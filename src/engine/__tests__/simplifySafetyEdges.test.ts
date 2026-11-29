/**
 * @file src/engine/__tests__/simplifySafetyEdges.test.ts
 * @description Bordes de la búsqueda de alternativa segura de Simplificar (`findSafeOnLevels`, bisección sobre
 * los niveles de la escala fija): si ni el más fino es seguro devuelve null, se queda con el nivel más alto que pasa
 * la regla en pocos intentos y «Por tolerancia» a su tolerancia da el mismo resultado; y una «versión segura»
 * que reduce menos de `SIMPLIFY_SAFE_MIN_REDUCTION_REL` no se ofrece.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { errorLevelMm, isUsefulSafeReduction, reproducingToleranceMm, SIMPLIFY_SAFE_MIN_REDUCTION_REL, SIMPLIFY_WARN_LIMITS } from '../simplify';
import type { Candidate, CandidatePool } from '../simplify/simplifyCandidates';
import { findSafeOnLevels, searchByTolerance } from '../simplify/simplifySearch';

/** Escala simulada: el nivel k deja 1000 − 10·k triángulos y desvía errorLevelMm(k)·3 (como meshoptimizer medido). */
function fakePool() {
  const asked: number[] = [];
  const pool = {
    phase: 'attempt',
    evaluations: 0,
    byLevel: (k: number): Candidate => {
      asked.push(k);
      return { indices: new Uint32Array(), resultErrorMm: 0, triangles: 1000 - 10 * k, volume: 1, genus: 0, bodies: 1, deviationMm: errorLevelMm(k) * 3 };
    },
    deviation: (c: Candidate) => c.deviationMm!,
    within: (c: Candidate, t: number) => c.deviationMm! <= t,
    exceeds: (c: Candidate, t: number) => (c.denseMm ?? c.deviationMm!) > t,
    dense: (c: Candidate) => c.denseMm ?? c.deviationMm!,
    cached: (): Candidate[] => [],
    withoutBudget: <T,>(run: () => T) => run(),
    overTime: () => false,
    exhausted: false,
  };
  return { pool: pool as unknown as CandidatePool, asked };
}
const repro = (dev: number) => reproducingToleranceMm(dev);

describe('findSafeOnLevels: bordes', () => {
  it('ni el nivel más fino es seguro: null tras un solo intento', () => {
    const { pool, asked } = fakePool();
    expect(findSafeOnLevels(pool, 68, 2000, () => true, () => Infinity, repro)).toBeNull();
    expect(asked).toEqual([0]);
  });

  it('elige el nivel más alto que no es destructivo en pocos intentos, y «Por tolerancia» a su tolerancia da lo mismo', () => {
    const { pool, asked } = fakePool();
    // Destructivo si desvía más de 2 mm.
    const found = findSafeOnLevels(pool, 68, 1000, () => false, () => 2, repro)!;
    expect(found.candidate.deviationMm!).toBeLessThanOrEqual(2);
    expect(found.toleranceMm).toBeGreaterThanOrEqual(found.candidate.deviationMm!);
    const again = searchByTolerance(fakePool().pool, found.toleranceMm).best!;
    expect(again.triangles).toBe(found.candidate.triangles);
    // Bisección (8) + la búsqueda que lo reproduce: muy por debajo de los 32 de antes.
    expect(new Set(asked).size).toBeLessThanOrEqual(SIMPLIFY_WARN_LIMITS.safeSearchSteps + 12);
  });
});

describe('findSafeOnLevels: decide con la desviación densa', () => {
  it('un candidato que la rala da bajo 0,2 mm pero la densa sobre 0,2 mm y pierde agujeros no es la segura', () => {
    // frieren al 10 %: la rala decía bajo el umbral, la densa (la que se informa) 0,263 mm con género 58 → 52.
    const lying: Candidate = { indices: new Uint32Array(), resultErrorMm: 0, triangles: 100, volume: 1, genus: 52, bodies: 1, deviationMm: 0.15, denseMm: 0.263 };
    const honest: Candidate = { indices: new Uint32Array(), resultErrorMm: 0, triangles: 400, volume: 1, genus: 58, bodies: 1, deviationMm: 0.1, denseMm: 0.12 };
    const { pool } = fakePool();
    (pool as unknown as { cached: () => Candidate[] }).cached = () => [lying, honest];
    const limit = (c: Candidate) => Math.min(5, c.genus < 58 ? 0.2 : Infinity);
    const found = findSafeOnLevels(pool, 68, 1000, () => false, limit, repro)!;
    expect(found.candidate).not.toBe(lying);
    expect(found.candidate.denseMm ?? found.candidate.deviationMm!).toBeLessThanOrEqual(limit(found.candidate));
  });

  it('lo seguro de la caché es el piso: aunque la bisección no halle nada, se ofrece', () => {
    const { pool } = fakePool();
    const ok: Candidate = { indices: new Uint32Array(), resultErrorMm: 0, triangles: 995, volume: 1, genus: 0, bodies: 1, deviationMm: 0.001, denseMm: 0.001 };
    (pool as unknown as { cached: () => Candidate[] }).cached = () => [ok];
    // Toda la escala simulada es destructiva (límite 0): solo queda el de la caché.
    const found = findSafeOnLevels(pool, 68, 1000, (c) => c !== ok, () => 0.01, repro)!;
    expect(found.candidate).toBe(ok);
  });
});

describe('lo aplicado por defecto no crece con la tolerancia (niveles gruesos que pierden agujeros)', () => {
  it('con la segura en su lugar, a mayor tolerancia igual o menos triángulos aplicados', () => {
    // Escala simulada tipo tinker: el nivel k deja 1000 − 2k triángulos, desvía errorLevelMm(k)·3 y desde el nivel 12
    // cierra un túnel (género 1 → 0). Destructivo: perder el túnel con más de 0,2 mm de desviación.
    const make = () => {
      const pool = fakePool().pool as unknown as Record<string, unknown>;
      pool.byLevel = (k: number): Candidate => ({
        indices: new Uint32Array(), resultErrorMm: 0, triangles: 1000 - 2 * k, volume: 1, genus: k >= 12 ? 0 : 1, bodies: 1,
        deviationMm: errorLevelMm(k) * 3,
      });
      return pool as unknown as CandidatePool;
    };
    const limit = (c: Candidate) => (c.genus < 1 ? 0.2 : 5);
    const destructive = (c: Candidate) => c.genus < 1 && c.deviationMm! > 0.2;
    let prev = Infinity;
    for (const t of [0.05, 0.1, 0.2, 0.5, 1, 2, 5]) {
      const pool = make();
      const asked = searchByTolerance(pool, t);
      let applied = 1000;
      if (asked.best && !destructive(asked.best)) applied = asked.best.triangles;
      else if (asked.best) {
        const safe = findSafeOnLevels(pool, asked.level, 1000, () => false, limit, repro);
        if (safe) applied = safe.candidate.triangles;
      }
      expect(applied).toBeLessThanOrEqual(prev);
      prev = applied;
    }
    expect(prev).toBeLessThan(1000);
  });
});

describe('versión segura: alguna reducción real', () => {
  it('la regla: menos de SIMPLIFY_SAFE_MIN_REDUCTION_REL (0,5 %) no es una versión segura', () => {
    expect(SIMPLIFY_SAFE_MIN_REDUCTION_REL).toBe(0.005);
    expect(isUsefulSafeReduction(181_348, 183_306)).toBe(true); // tinker: −1,1 % ahora sí se ofrece
    expect(isUsefulSafeReduction(182_800, 183_306)).toBe(false); // −0,28 %
    expect(isUsefulSafeReduction(160_000, 183_306)).toBe(true);
    expect(isUsefulSafeReduction(95, 100, 0.05)).toBe(true);
    expect(isUsefulSafeReduction(96, 100, 0.05)).toBe(false);
  });
});
