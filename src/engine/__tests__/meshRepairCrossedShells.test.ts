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
import { repairMeshData } from '../repair';
import { disposeShells, meshOfShells, twoSpheres, type ShellSpec } from '../split/__tests__/crossedShellsFixtures';
import { volumesByShell } from './shellOrderUtils';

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
