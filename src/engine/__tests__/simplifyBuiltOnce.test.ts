/**
 * @file src/engine/__tests__/simplifyBuiltOnce.test.ts
 * @description Rendimiento de «Por tolerancia» sin cálculos repetidos: el BVH de cada resultado se arma una sola vez
 * por intento (la desviación muestreada y el chequeo denso lo comparten) y, en la sonda del piso, el del nivel 0 sirve
 * también al reintento con vértices fijos y a la densa exacta de la cifra. Se cuenta `bvhOf` con el motor real.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';

const counter = vi.hoisted(() => ({ bvh: 0 }));
vi.mock('../simplify/simplifyDeviation', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../simplify/simplifyDeviation')>();
  return { ...mod, bvhOf: (...args: Parameters<typeof mod.bvhOf>) => { counter.bvh++; return mod.bvhOf(...args); } };
});

import { simplifyMeshDetailed } from '../simplify';
import { makeObject } from './geometryTestUtils';
import { foldedBox } from './simplifyFloorMeshes';

describe('«Por tolerancia»: malla y BVH una vez por intento', () => {
  it('con piso: un BVH por intento más el de la original (antes 2 por intento, más el reintento y la densa)', async () => {
    let attempts = 0;
    let clock = 0;
    counter.bvh = 0;
    const { report } = await simplifyMeshDetailed(makeObject('f', foldedBox()), { mode: 'tolerance', toleranceMm: 0.05 }, {
      now: () => (clock += 1000),
      onProgress: (phase) => {
        const m = /^simplify:(\d+)\//.exec(phase);
        if (m) attempts = Math.max(attempts, Number(m[1]));
      },
    });
    expect(report.warnings).toContain('tolerance_floor');
    expect(attempts).toBeGreaterThan(0);
    expect(counter.bvh).toBe(attempts + 1);
  });
});
