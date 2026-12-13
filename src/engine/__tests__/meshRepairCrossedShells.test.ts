/**
 * @file src/engine/__tests__/meshRepairCrossedShells.test.ts
 * @description Reparar y diagnosticar mallas con cáscaras cerradas que se cruzan (consulta 39): dos partes válidas que
 * se solapan no son una cavidad una de la otra, así que Reparar no da vuelta ninguna y el diagnóstico no las marca
 * invertidas, sin importar el orden de los triángulos. Las cavidades reales (esfera ahuecada, sólido dentro de una
 * cavidad, cavidad descentrada) siguen negativas bajo giros rígidos y órdenes distintos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { initManifoldEngine } from '../manifoldKernel';
import { diagnoseMesh, isMeshClosed, repairMeshData, repairMeshVerified } from '../repair';
import {
  disposeShells, hollowSphere, hollowSpheres, meshOfShells, separateSpheres, spheresWithBars, twoSpheres, type ShellSpec,
} from '../split/__tests__/crossedShellsFixtures';
import { randomRigid, reorder, seeded, signedVolume, triangleOrders, volumesByShell } from './shellOrderUtils';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

/** La malla de un caso, liberando sus sólidos. */
function caseMesh(make: (w: ManifoldToplevel) => ShellSpec[]): MeshData {
  const shells = make(w);
  const m = meshOfShells(shells);
  disposeShells(shells);
  return m;
}

/** Volumen real de dos esferas de radio 30 mm (48 segmentos) sumadas por separado. */
const TWO_SPHERES_SUM = 223_930;

describe('Reparar con cáscaras que se cruzan', () => {
  it('criterio 1: dos esferas cruzadas válidas, orden original: no se da vuelta ninguna', () => {
    const { mesh, report } = repairMeshData(caseMesh(twoSpheres));
    expect(report.reorientedShells).toBe(0);
    const vols = volumesByShell(mesh);
    expect(vols).toHaveLength(2);
    for (const v of vols) expect(v).toBeGreaterThan(0);
    expect(Math.abs(vols[0] + vols[1] - TWO_SPHERES_SUM) / TWO_SPHERES_SUM).toBeLessThan(0.001);
  });
});

/** Sólido dentro de una cavidad: esfera de 30 mm con cavidad de 22 y una esfera de 10 suelta en el hueco. */
const solidInCavity = (m: ManifoldToplevel): ShellSpec[] => [...hollowSphere(m), { solid: m.Manifold.sphere(10, 48) }];
/** Cavidad descentrada: esfera de 30 mm con un hueco de 10 a 17 mm del centro (pared de 3 mm). */
const offCenterCavity = (m: ManifoldToplevel): ShellSpec[] => [{ solid: m.Manifold.sphere(30, 48), cavity: m.Manifold.sphere(10, 48).translate([17, 0, 0]) }];

/** Cubo de 20 mm con un hueco cúbico de 10 mm (caras planas y aristas: donde un rayo puede rozar). */
const boxCavity = (m: ManifoldToplevel): ShellSpec[] => [{ solid: m.Manifold.cube([20, 20, 20], true), cavity: m.Manifold.cube([10, 10, 10], true).translate([3, 0, 0]) }];

/** Dos esferas cruzadas con la segunda dada vuelta (el modelo que dejaba la falla antigua). */
function damagedSpheres(): MeshData {
  const m = caseMesh(twoSpheres);
  const half = caseMesh((x) => twoSpheres(x).slice(0, 1)).indices.length;
  const idx = Uint32Array.from(m.indices);
  for (let i = half; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  return { positions: m.positions, indices: idx };
}

/** Signo esperado de cada cáscara, de mayor a menor volumen absoluto. */
const VALID: Array<{ name: string; make: (m: ManifoldToplevel) => ShellSpec[]; signs: number[] }> = [
  { name: 'dos esferas cruzadas', make: twoSpheres, signs: [1, 1] },
  { name: 'esferas con barras', make: spheresWithBars, signs: [1, 1, 1, 1, 1] },
  { name: 'dos esferas huecas solapadas', make: hollowSpheres, signs: [1, 1, -1, -1] },
  { name: 'esfera ahuecada', make: hollowSphere, signs: [1, -1] },
  { name: 'sólido dentro de una cavidad', make: solidInCavity, signs: [1, -1, 1] },
  { name: 'cavidad descentrada', make: offCenterCavity, signs: [1, -1] },
  { name: 'esferas separadas', make: separateSpheres, signs: [1, 1] },
];

/** Cáscaras cuyo signo no es el esperado. */
const wrongSigns = (m: Pick<MeshData, 'positions' | 'indices'>, signs: number[]) => {
  const vols = volumesByShell(m);
  expect(vols).toHaveLength(signs.length);
  return vols.filter((v, i) => Math.sign(v) !== signs[i]).length;
};

describe('anidamiento robusto: órdenes, giros y diagnóstico', () => {
  it.each(VALID)('criterios 2, 4 y 6: $name, 15 órdenes: ningún signo cambia y el diagnóstico es coherente', ({ make, signs }) => {
    const base = caseMesh(make);
    expect(wrongSigns(base, signs)).toBe(0);
    for (const order of triangleOrders(base.indices.length / 3)) {
      const m = reorder(base, order);
      expect(diagnoseMesh(m).invertedShells).toBe(0);
      const { mesh, report } = repairMeshData(m);
      expect(report.reorientedShells).toBe(0);
      expect(wrongSigns(mesh, signs)).toBe(0);
      expect(diagnoseMesh(mesh).invertedShells).toBe(0);
    }
  });

  it('criterio 3: dos esferas cruzadas sin el primer triángulo cierran positivas en todos los órdenes', async () => {
    const full = caseMesh(twoSpheres);
    const base: MeshData = { positions: full.positions, indices: full.indices.slice(3) };
    for (const order of triangleOrders(base.indices.length / 3)) {
      const { mesh } = await repairMeshVerified(reorder(base, order));
      expect(isMeshClosed(mesh.positions, mesh.indices)).toBe(true);
      expect(wrongSigns(mesh, [1, 1])).toBe(0);
      expect(Math.abs(signedVolume(mesh) - TWO_SPHERES_SUM) / TWO_SPHERES_SUM).toBeLessThan(0.01);
    }
  });

  it('criterios 4 y 6: el modelo dañado por la falla antigua vuelve a positivo y se informa', () => {
    const bad = damagedSpheres();
    expect(wrongSigns(bad, [1, 1])).toBe(1);
    for (const order of triangleOrders(bad.indices.length / 3)) {
      const m = reorder(bad, order);
      expect(diagnoseMesh(m).invertedShells).toBe(1);
      const { mesh, report } = repairMeshData(m);
      expect(report.reorientedShells).toBe(1);
      expect(wrongSigns(mesh, [1, 1])).toBe(0);
      expect(diagnoseMesh(mesh).invertedShells).toBe(0);
    }
  });

  it.each([
    { name: 'esfera ahuecada', make: hollowSphere, signs: [1, -1] },
    { name: 'sólido dentro de una cavidad', make: solidInCavity, signs: [1, -1, 1] },
    { name: 'cavidad descentrada', make: offCenterCavity, signs: [1, -1] },
    { name: 'cubo con hueco cúbico (caras planas)', make: boxCavity, signs: [1, -1] },
  ])('criterio 5: $name, 200 giros rígidos con órdenes distintos: 0 cambios de signo', ({ make, signs }) => {
    const base = caseMesh(make);
    const orders = triangleOrders(base.indices.length / 3, 15, 7);
    const rnd = seeded(39);
    let wrong = 0;
    for (let i = 0; i < 200; i++) {
      const m = randomRigid(reorder(base, orders[i % orders.length]), rnd);
      const { mesh, report } = repairMeshData(m);
      wrong += report.reorientedShells + wrongSigns(mesh, signs);
    }
    expect(wrong).toBe(0);
  });
});
