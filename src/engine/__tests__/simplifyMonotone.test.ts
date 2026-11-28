/**
 * @file src/engine/__tests__/simplifyMonotone.test.ts
 * @description «Por tolerancia» es monótono: más tolerancia nunca deja más triángulos que una menor sobre la misma
 * malla, y la desviación medida queda en o bajo la pedida. `Manifold.simplify` por sí solo no era monótono (en una
 * esfera ondulada de 12 800 triángulos, 10 mm deja 232 y 20 mm 656), por eso el motor pasó a meshoptimizer, que sí lo
 * es, con la búsqueda en una escala fija de error. Se prueba con lo pedido (`force`), con la versión segura (por
 * defecto) y que el resultado siga cerrado y con el volumen informado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { computeMeshStats } from '../index';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { isMeshClosed } from '../repair/meshTopology';
import { errorLevelMm, nearestErrorLevel, SIMPLIFY_ERROR_GRID, simplifyMeshDetailed } from '../simplify';
import { makeObject } from './geometryTestUtils';
import type { MeshData } from '../../types/kura';

const TOLERANCES = [0.05, 0.3, 0.5, 1, 1.5, 2, 4, 5, 8, 10, 15, 20];

/** Esfera r30 de 12 800 triángulos con ondas de ±6 % del radio: `simplify` crudo no es monótono en ella. */
async function rippledSphere(): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const m = wasm.Manifold.sphere(30, 160).warp((v) => {
    const k = 1 + 0.06 * Math.sin(v[0] * 0.8) * Math.sin(v[1] * 0.8) * Math.sin(v[2] * 0.8);
    v[0] *= k; v[1] *= k; v[2] *= k;
  });
  try {
    return manifoldToMeshData(m);
  } finally {
    m.delete();
  }
}

describe('Simplificar «Por tolerancia»: monotonía', () => {
  it('Manifold.simplify crudo no es monótono en la malla de prueba (por eso el motor ya no lo usa aquí)', async () => {
    const wasm = await initManifoldEngine();
    const m = wasm.Manifold.sphere(30, 160).warp((v) => {
      const k = 1 + 0.06 * Math.sin(v[0] * 0.8) * Math.sin(v[1] * 0.8) * Math.sin(v[2] * 0.8);
      v[0] *= k; v[1] *= k; v[2] *= k;
    });
    const a = m.simplify(10);
    const b = m.simplify(20);
    try {
      expect(b.numTri()).toBeGreaterThan(a.numTri());
    } finally {
      a.delete(); b.delete(); m.delete();
    }
  });

  it('la escala de error es fija y creciente (0,001 mm · 2^(k/4)) y el nivel más cercano es estable', () => {
    expect(errorLevelMm(0)).toBe(SIMPLIFY_ERROR_GRID.minMm);
    for (let k = 1; k < SIMPLIFY_ERROR_GRID.levels; k++) expect(errorLevelMm(k)).toBeGreaterThan(errorLevelMm(k - 1));
    expect(errorLevelMm(SIMPLIFY_ERROR_GRID.levels - 1)).toBeGreaterThanOrEqual(100);
    expect(nearestErrorLevel(errorLevelMm(17))).toBe(17);
    expect(nearestErrorLevel(1e-9)).toBe(0);
    expect(nearestErrorLevel(1e9)).toBe(SIMPLIFY_ERROR_GRID.levels - 1);
  });

  it('con lo pedido aplicado (force), más tolerancia nunca deja más triángulos; queda cerrado', async () => {
    const obj = makeObject('ondas', await rippledSphere());
    let prev = Infinity;
    for (const toleranceMm of TOLERANCES) {
      const { mesh, report } = await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm, onDestructive: 'force' });
      expect(report.applied).toBe(true);
      expect(report.trianglesAfter).toBeLessThanOrEqual(prev);
      // La desviación MEDIDA queda en o bajo la tolerancia pedida (no la estimación de meshoptimizer).
      expect(report.maxDeviationMm).toBeLessThanOrEqual(toleranceMm + 1e-9);
      expect(report.toleranceMm).toBeLessThanOrEqual(toleranceMm + 1e-9);
      expect(report.askedToleranceMm).toBe(toleranceMm);
      expect(isMeshClosed(mesh!.positions, mesh!.indices)).toBe(true);
      const stats = computeMeshStats(mesh!);
      expect(stats.isManifold).toBe(true);
      expect(mesh!.indices.length / 3).toBe(report.trianglesAfter);
      expect(stats.volumeMm3).toBeCloseTo(report.volumeAfterMm3, 0);
      prev = report.trianglesAfter;
    }
  }, 120_000);

  it('con la versión segura (por defecto), lo aplicado tampoco crece con la tolerancia', async () => {
    const obj = makeObject('ondas', await rippledSphere());
    let prev = Infinity;
    const variants: string[] = [];
    for (const toleranceMm of TOLERANCES) {
      const { mesh, report } = await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm });
      variants.push(report.appliedVariant);
      if (!report.applied) continue;
      expect(report.trianglesAfter).toBeLessThanOrEqual(prev);
      expect(mesh!.indices.length / 3).toBe(report.trianglesAfter);
      expect(isMeshClosed(mesh!.positions, mesh!.indices)).toBe(true);
      prev = report.trianglesAfter;
    }
    // A tolerancias altas lo pedido aplasta la esfera: se aplica la segura (de la misma escalera).
    expect(variants).toContain('safe');
  }, 180_000);
  it('una pieza chica: la tolerancia que la vaciaría no da error ni más triángulos que una menor', async () => {
    const wasm = await initManifoldEngine();
    const m = wasm.Manifold.sphere(2, 32);
    const mesh = manifoldToMeshData(m);
    m.delete();
    const counts: number[] = [];
    for (const toleranceMm of [0.5, 2, 5, 50, 100]) {
      const { mesh: out, report } = await simplifyMeshDetailed(makeObject('chica', mesh), { mode: 'tolerance', toleranceMm, onDestructive: 'force' });
      if (out) expect(isMeshClosed(out.positions, out.indices)).toBe(true);
      counts.push(report.applied ? report.trianglesAfter : report.trianglesBefore);
    }
    for (let k = 1; k < counts.length; k++) expect(counts[k]).toBeLessThanOrEqual(counts[k - 1]);
  });
});
