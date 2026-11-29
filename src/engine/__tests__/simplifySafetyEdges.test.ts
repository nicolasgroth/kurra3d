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
    exceeds: (c: Candidate, t: number) => c.deviationMm! > t,
    dense: (c: Candidate) => c.deviationMm!,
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
    expect(findSafeOnLevels(pool, 68, 2000, () => true, repro)).toBeNull();
    expect(asked).toEqual([0]);
  });

  it('elige el nivel más alto que no es destructivo en pocos intentos, y «Por tolerancia» a su tolerancia da lo mismo', () => {
    const { pool, asked } = fakePool();
    // Destructivo si desvía más de 2 mm.
    const found = findSafeOnLevels(pool, 68, 1000, (_c: Candidate, dev: number | null) => (dev ?? 0) > 2, repro)!;
    expect(found.candidate.deviationMm!).toBeLessThanOrEqual(2);
    expect(found.toleranceMm).toBeGreaterThanOrEqual(found.candidate.deviationMm!);
    const again = searchByTolerance(fakePool().pool, found.toleranceMm).best!;
    expect(again.triangles).toBe(found.candidate.triangles);
    // Bisección (8) + la búsqueda que lo reproduce: muy por debajo de los 32 de antes.
    expect(new Set(asked).size).toBeLessThanOrEqual(SIMPLIFY_WARN_LIMITS.safeSearchSteps + 12);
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
