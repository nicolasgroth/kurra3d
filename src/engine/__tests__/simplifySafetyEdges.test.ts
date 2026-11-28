/**
 * @file src/engine/__tests__/simplifySafetyEdges.test.ts
 * @description Bordes de la búsqueda de alternativa segura de Simplificar (`findSafeByTolerance`, bisección sobre
 * las tolerancias de la escala fija): si ni la menor es segura devuelve null, se queda con la tolerancia más alta
 * cuyo resultado pasa la regla y «Por tolerancia» a esa tolerancia da el mismo resultado; y una «versión segura»
 * que reduce menos de `SIMPLIFY_SAFE_MIN_REDUCTION_REL` no se ofrece.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { errorLevelMm, isUsefulSafeReduction, SIMPLIFY_SAFE_MIN_REDUCTION_REL } from '../simplify';
import type { Candidate, CandidatePool } from '../simplify/simplifyCandidates';
import { findSafeByTolerance, safeToleranceSteps, searchByTolerance } from '../simplify/simplifySearch';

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
  };
  return { pool: pool as unknown as CandidatePool, asked };
}

describe('findSafeByTolerance: bordes', () => {
  it('ni la menor tolerancia es segura: null', () => {
    const { pool } = fakePool();
    expect(findSafeByTolerance(pool, safeToleranceSteps(0.01, Infinity), 1000, () => true)).toBeNull();
    expect(findSafeByTolerance(pool, [], 1000, () => false)).toBeNull();
  });

  it('elige la tolerancia más alta cuyo resultado no es destructivo, y «Por tolerancia» a ella da lo mismo', () => {
    const steps = safeToleranceSteps(0.01, 5);
    expect(steps[0]).toBeGreaterThanOrEqual(0.01);
    expect(steps.at(-1)!).toBeLessThan(5);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
    const { pool } = fakePool();
    // Destructivo si desvía más de 2 mm.
    const found = findSafeByTolerance(pool, steps, 1000, (_c, dev) => (dev ?? 0) > 2)!;
    expect(found.candidate.deviationMm!).toBeLessThanOrEqual(2);
    const again = searchByTolerance(fakePool().pool, found.toleranceMm).best!;
    expect(again.triangles).toBe(found.candidate.triangles);
    // El siguiente nivel ya era destructivo: es el más alto posible.
    expect(errorLevelMm((1000 - found.candidate.triangles) / 10 + 1) * 3).toBeGreaterThan(2);
  });
});

describe('versión segura: solo ofrece una reducción apreciable', () => {
  it('la regla: menos de SIMPLIFY_SAFE_MIN_REDUCTION_REL de reducción no es una versión segura útil', () => {
    expect(SIMPLIFY_SAFE_MIN_REDUCTION_REL).toBe(0.1);
    expect(isUsefulSafeReduction(181_348, 183_306)).toBe(false); // tinker: −1,1 %
    expect(isUsefulSafeReduction(160_000, 183_306)).toBe(true);
    expect(isUsefulSafeReduction(95, 100, 0.05)).toBe(true);
    expect(isUsefulSafeReduction(96, 100, 0.05)).toBe(false);
  });
});
