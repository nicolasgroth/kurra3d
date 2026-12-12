/**
 * @file src/engine/__tests__/simplifyToleranceFloor.test.ts
 * @description Piso de «Por tolerancia» con el motor real sobre una caja generada con pliegues de volumen casi cero
 * (`foldedBox`): a 0,05 mm no hay resultado y el informe trae `tolerance_floor` con la tolerancia mínima (sin
 * `tolerance_stalled`), en a lo más 3 intentos de meshoptimizer; pedir exactamente esa tolerancia entrega un sólido
 * cerrado con la desviación medida en o bajo ella y las medidas de la caja; la salida del comando trae el campo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { computeMeshStats } from '../index';
import { simplifyMeshDetailed } from '../simplify';
import { simplifyReportToUser } from '../../core/bus/simplifySchema';
import { makeObject } from './geometryTestUtils';
import { foldedBox } from './simplifyFloorMeshes';
import { expectSolid } from './simplifyToleranceSweep';

/** Corre Simplificar contando los intentos de meshoptimizer por el progreso `simplify:<i>/<n>` (sin ráfagas que se pierdan). */
async function runCounting(obj: ReturnType<typeof makeObject>, toleranceMm: number) {
  let attempts = 0;
  let clock = 0;
  const res = await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm }, {
    now: () => (clock += 1000),
    onProgress: (phase) => {
      const m = /^simplify:(\d+)\//.exec(phase);
      if (m) attempts = Math.max(attempts, Number(m[1]));
    },
  });
  return { ...res, attempts };
}

describe('«Por tolerancia»: piso con pliegues de volumen casi cero', () => {
  it('la caja generada es un sólido de una pieza con su volumen', () => {
    const stats = computeMeshStats(foldedBox());
    expect(stats.isManifold).toBe(true);
    expect(stats.volumeMm3).toBeCloseTo(48 * 12 * 6, 0);
  });

  it('a 0,05 mm: sin resultado, avisa el piso (no tolerance_stalled) en a lo más 3 intentos', async () => {
    const obj = makeObject('f', foldedBox());
    const { report: r, attempts } = await runCounting(obj, 0.05);
    expect(r.applied).toBe(false);
    expect(r.warnings).toContain('no_reduction');
    expect(r.warnings).toContain('tolerance_floor');
    expect(r.warnings).not.toContain('tolerance_stalled');
    expect(attempts).toBeLessThanOrEqual(3);
    // Los pliegues sobresalen 0,095 mm: el piso es esa desviación, redondeada hacia arriba a 0,01 mm.
    expect(r.toleranceFloorMm).toBeCloseTo(0.1, 6);
    expect(simplifyReportToUser(r)).toMatchObject({ checks: expect.arrayContaining(['tolerance_floor']), toleranceFloorMm: r.toleranceFloorMm });
  });

  it('pedir exactamente el piso entrega un resultado con la desviación en o bajo lo pedido', async () => {
    const obj = makeObject('f', foldedBox());
    const floor = (await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm: 0.05 })).report.toleranceFloorMm!;
    const { mesh, report: r } = await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm: floor });
    expect(r.applied).toBe(true);
    expect(r.maxDeviationMm).toBeLessThanOrEqual(floor);
    expect(r.trianglesAfter).toBeLessThan(r.trianglesBefore);
    expect(r.warnings).not.toContain('tolerance_floor');
    expect(r.toleranceFloorMm).toBeUndefined();
    expectSolid(mesh!);
    const stats = computeMeshStats(mesh!);
    expect(stats.volumeMm3).toBeCloseTo(48 * 12 * 6, 0);
    expect(stats.dimensionsMm[0]).toBeCloseTo(48, 2);
    expect(stats.dimensionsMm[1]).toBeCloseTo(12, 2);
    expect(stats.dimensionsMm[2]).toBeCloseTo(6, 2);
  });
});
