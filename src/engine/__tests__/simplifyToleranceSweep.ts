/**
 * @file src/engine/__tests__/simplifyToleranceSweep.ts
 * @description Barrido «Por tolerancia» de Simplificar, compartido por `simplifyMeshopt.test.ts` (toro de 32 segmentos,
 * en `npm test`) y `simplifyMeshoptTolerance.perf.test.ts` (64 segmentos, proyecto `perf`), con su aserción de sólido.
 * Vive aparte de `geometryTestUtils.ts` para que las muchas pruebas que usan esas utilidades no carguen Simplificar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { expect } from 'vitest';
import type { MeshData } from '../../types/kura';
import { computeMeshStats, createPrimitiveMesh } from '../primitives';
import { isMeshClosed } from '../repair/meshTopology';
import { simplifyMeshDetailed } from '../simplify';
import { makeObject } from './geometryTestUtils';

/** Exige que la malla sea un sólido cerrado, manifold y con volumen positivo. */
export function expectSolid(mesh: MeshData): void {
  expect(isMeshClosed(mesh.positions, mesh.indices)).toBe(true);
  const stats = computeMeshStats(mesh);
  expect(stats.isManifold).toBe(true);
  expect(stats.volumeMm3).toBeGreaterThan(0);
}

/**
 * Barrido «Por tolerancia» de Simplificar sobre un toro (radio mayor 14, tubo 4) de `segments` segmentos. Para cada
 * tolerancia, en orden creciente: la desviación medida queda en o bajo ella, los triángulos no suben respecto de la
 * tolerancia anterior, el genus se conserva (1), la tolerancia reduce de verdad, hay malla y es un sólido. Al final,
 * menos de un cuarto de los triángulos iniciales y al menos 4 cantidades distintas de triángulos.
 */
export async function expectToleranceSweep(segments: number, tolerancesMm: readonly number[]): Promise<void> {
  const torus = await createPrimitiveMesh('torus', { outerRadius: 14, tubeRadius: 4, segments });
  const obj = makeObject('t', torus);
  const before = torus.indices.length / 3;
  let prev = Infinity;
  const counts = new Set<number>();
  for (const toleranceMm of tolerancesMm) {
    const { mesh, report: r } = await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm, onDestructive: 'force' });
    expect(r.maxDeviationMm).toBeLessThanOrEqual(toleranceMm);
    expect(r.trianglesAfter).toBeLessThanOrEqual(prev);
    expect(r.genusAfter).toBe(1);
    expect(r.trianglesAfter).toBeLessThan(r.trianglesBefore);
    expect(r.maxDeviationMm).toBeGreaterThan(0);
    expect(mesh).toBeDefined();
    expectSolid(mesh!);
    counts.add(r.trianglesAfter);
    prev = r.trianglesAfter;
  }
  expect(prev).toBeLessThan(before / 4);
  expect(counts.size).toBeGreaterThanOrEqual(4);
}
