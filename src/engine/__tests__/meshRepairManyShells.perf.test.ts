/**
 * @file src/engine/__tests__/meshRepairManyShells.perf.test.ts
 * @description Costo de Reparar con muchas partes (lote fix/reparar-tope-partes, criterio 5b): 2 000 cubos sueltos y un
 * cubo con hueco se reparan en menos de 1 s (medido: unos 250 ms), con el hueco conservado y sin nada sin verificar. Un
 * hueco dentro de una esfera de 1,8 millones de triángulos se decide (el presupuesto escala con la malla): 0 invertidas,
 * 0 sin verificar y el hueco conservado (Reparar entero tarda unos 18 s, igual que en main; la decisión, 1 s).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { ManifoldToplevel } from 'manifold-3d';
import { initManifoldEngine } from '../manifoldKernel';
import { concat } from '../split/__tests__/crossedShellsFixtures';
import { diagnoseMesh, repairMeshData } from '../repair';
import { cubesMesh, holeAmongLoose } from './manyShellsFixtures';
import { volumesByShell } from './shellOrderUtils';

describe('Reparar con 2 000 partes', () => {
  it('2 000 cubos sueltos y un hueco: menos de 1 s', () => {
    const mesh = cubesMesh(holeAmongLoose(2002));
    repairMeshData(mesh);
    const t0 = performance.now();
    const { mesh: out, report } = repairMeshData(mesh);
    const ms = performance.now() - t0;
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(0);
    expect(volumesByShell(out).filter((v) => v < 0)).toHaveLength(1);
    expect(ms).toBeLessThan(1000);
  });
});

describe('Reparar un modelo hueco grande', () => {
  let w: ManifoldToplevel;
  beforeAll(async () => {
    w = await initManifoldEngine();
  });

  it('un hueco en una esfera de 1,8 millones de triángulos se decide y se conserva', () => {
    const body = w.Manifold.sphere(100, 1900);
    const hole = w.Manifold.sphere(50, 64);
    const mesh = concat([{ m: body }, { m: hole, flip: true }]);
    body.delete();
    hole.delete();
    expect(mesh.indices.length / 3).toBeGreaterThan(1_800_000);
    const diag = diagnoseMesh(mesh);
    expect(diag.invertedShells).toBe(0);
    expect(diag.unverifiedShells).toBe(0);
    const t0 = performance.now();
    const { mesh: out, report } = repairMeshData(mesh);
    const ms = performance.now() - t0;
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(0);
    expect(volumesByShell(out).filter((v) => v < 0)).toHaveLength(1);
    expect(ms).toBeLessThan(60_000);
  }, 300_000);
});
