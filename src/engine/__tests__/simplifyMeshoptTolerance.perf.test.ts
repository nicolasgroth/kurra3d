/**
 * @file src/engine/__tests__/simplifyMeshoptTolerance.perf.test.ts
 * @description Variante pesada del caso «Por tolerancia» de `simplifyMeshopt.test.ts`: el mismo caso (seis tolerancias,
 * desviación medida ≤ tolerancia, monotonía de triángulos, genus 1, sólido cerrado y reducción final a menos de un cuarto)
 * sobre un toro de 64 segmentos. Sale del `npm test` porque tardaba 25 s con la suite completa (13 s aislado); el de 32
 * segmentos sigue en `npm test` con las mismas comprobaciones. Sin modelos externos.
 * Umbral de tiempo: 40 s, unas 3 veces lo medido aislado (13 s, 3 de dic de 2026); se mide con reloj de pared.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { expect, it } from 'vitest';
import { computeMeshStats, createPrimitiveMesh } from '../index';
import { isMeshClosed } from '../repair/meshTopology';
import { simplifyMeshDetailed } from '../simplify';
import { makeObject } from './geometryTestUtils';
import type { MeshData } from '../../types/kura';

/** Tiempo máximo del caso, en ms (unas 3 veces lo medido aislado, 13 s). */
const MAX_CASE_MS = 40_000;

function expectSolid(mesh: MeshData): void {
  expect(isMeshClosed(mesh.positions, mesh.indices)).toBe(true);
  const stats = computeMeshStats(mesh);
  expect(stats.isManifold).toBe(true);
  expect(stats.volumeMm3).toBeGreaterThan(0);
}

it('Por tolerancia (toro de 64 segmentos): la desviación medida queda en o bajo la tolerancia, más tolerancia nunca deja más triángulos y el caso dura menos de 40 s', async () => {
  const t0 = performance.now();
  const torus = await createPrimitiveMesh('torus', { outerRadius: 14, tubeRadius: 4, segments: 64 });
  const obj = makeObject('t', torus);
  let prev = Infinity;
  for (const toleranceMm of [0.02, 0.05, 0.1, 0.2, 0.5, 1]) {
    const { mesh, report: r } = await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm, onDestructive: 'force' });
    expect(r.maxDeviationMm).toBeLessThanOrEqual(toleranceMm);
    expect(r.trianglesAfter).toBeLessThanOrEqual(prev);
    expect(r.genusAfter).toBe(1);
    if (mesh) expectSolid(mesh);
    prev = r.trianglesAfter;
  }
  expect(prev).toBeLessThan(torus.indices.length / 3 / 4);
  expect(performance.now() - t0).toBeLessThan(MAX_CASE_MS);
});
