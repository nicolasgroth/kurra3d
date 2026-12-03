/**
 * @file src/engine/zones/__tests__/zonesRefine.test.ts
 * @description Criterio 11 de «Dividir por zonas» (lote 2), afinado del plano: con una simulación conocida, el afinado
 * llega al plano mejor dentro de su búsqueda y no cambia el plano si todo candidato baja la pureza o la completitud;
 * y en el muñeco y en una rama unida al cuerpo en ángulo de 30°, el plano de cada frontera nunca simula menos pureza
 * ni menos completitud que el plano de PCA del que parte. La parte con modelos reales (más fronteras limpias que la
 * tabla del diseño) está en `zonesCut.perf.test.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { initManifoldEngine, manifoldToMeshData } from '../../manifoldKernel';
import type { Plane } from '../zoneLinalg';
import { ZONE_REFINE_GOOD } from '../zonePlaneRefine';
import { resolveZonesForMesh } from '../resolveZones';
import type { CutSimulation } from '../zoneSimulate';
import { coarseMannequinMesh, toInternal } from './zoneFixtures';

/** Cada afinado del plan: lo que simulaba el plano de PCA y lo que devolvió. */
const calls: Array<{ base: CutSimulation; out: CutSimulation & { refined: boolean } }> = [];
vi.mock('../zonePlaneRefine', async (original) => {
  const mod = await original<typeof import('../zonePlaneRefine')>();
  return {
    ...mod,
    refineZonePlane: (plane: Plane, center: Vec3, size: number, simulate: (p: Plane) => CutSimulation) => {
      const out = mod.refineZonePlane(plane, center, size, simulate);
      calls.push({ base: simulate(plane), out });
      return out;
    },
  };
});

// El afinado sin el envoltorio de la prueba (el módulo está simulado para registrar las llamadas del plan).
const { refineZonePlane } = await vi.importActual<typeof import('../zonePlaneRefine')>('../zonePlaneRefine');

describe('afinado del plano con una simulación conocida', () => {
  const pca: Plane = { normal: [0, 1, 0], offset: 0 };
  it('llega al desplazamiento mejor de su búsqueda', () => {
    // Óptimo en offset = 2 (10 % de un lazo de 20 mm: el primer paso lo alcanza justo).
    const simulate = (p: Plane): CutSimulation => ({ purity: 1 - Math.abs(p.offset - 2) / 10, completeness: 1 - Math.abs(p.offset - 2) / 20 });
    const out = refineZonePlane(pca, [0, 0, 0], 20, simulate);
    expect(out.refined).toBe(true);
    expect(out.plane.offset).toBeCloseTo(2, 9);
    expect(out.purity).toBeCloseTo(1, 9);
  });

  it('no cambia el plano si todo candidato baja una de las dos', () => {
    const simulate = (p: Plane): CutSimulation => ({ purity: 0.8 + p.offset / 100, completeness: 0.8 - p.offset / 100 - (1 - p.normal[1]) });
    const out = refineZonePlane(pca, [0, 0, 0], 20, simulate);
    expect(out.refined).toBe(false);
    expect(out.plane).toBe(pca);
  });

  it('un plano de PCA ya casi perfecto no se afina', () => {
    let n = 0;
    const out = refineZonePlane(pca, [0, 0, 0], 20, () => (n++, { purity: ZONE_REFINE_GOOD, completeness: 1 }));
    expect(out.refined).toBe(false);
    expect(n).toBe(1);
  });
});

/** Caja con una rama cilíndrica unida en la cara de arriba, inclinada 30° respecto de la vertical (ejes internos). */
async function angledBranchMesh(): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const box = wasm.Manifold.cube([60, 40, 40], true);
  const arm = wasm.Manifold.cylinder(60, 8, 8, 48, false).rotate([0, 30, 0]).translate([0, 0, 15]);
  const body = box.add(arm);
  const fine = body.refineToLength(3);
  const mesh = manifoldToMeshData(fine);
  for (const m of [box, arm, body, fine]) m.delete();
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 3) [p[i], p[i + 1], p[i + 2]] = toInternal([p[i], p[i + 1], p[i + 2]]);
  return { positions: p, indices: mesh.indices };
}

describe('el afinado nunca baja la pureza ni la completitud del plano de PCA', () => {
  it.each([
    ['el muñeco', coarseMannequinMesh],
    ['una rama en ángulo de 30°', angledBranchMesh],
  ])('%s', async (_name, make) => {
    calls.length = 0;
    const result = await resolveZonesForMesh(await make(), { method: 'branches', sensitivity: 0.1, edits: [] });
    expect(result.boundaries.length).toBeGreaterThan(0);
    expect(calls.length).toBe(result.boundaries.filter((b) => b.status !== 'cycle' && b.planeSource !== 'cut').length);
    for (const { base, out } of calls) {
      expect(out.purity).toBeGreaterThanOrEqual(base.purity - 1e-12);
      expect(out.completeness).toBeGreaterThanOrEqual(base.completeness - 1e-12);
    }
  }, 60_000);
});
