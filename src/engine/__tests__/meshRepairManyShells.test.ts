/**
 * @file src/engine/__tests__/meshRepairManyShells.test.ts
 * @description Reparar y diagnosticar una malla con muchas partes cerradas (más de las 64 que antes cortaban la prueba
 * de anidamiento): un hueco real sigue siendo hueco con 64, 65, 100, 500 y 2 000 cáscaras y en varios órdenes de
 * triángulos, y lo dañado (un cubo suelto al revés, un cubo con hueco entero al revés) se sigue arreglando.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3 } from '../../types/kura';
import { initManifoldEngine } from '../manifoldKernel';
import { diagnoseMesh, repairMeshData, repairMeshVerified } from '../repair';
import { cubesMesh, expectedVolume, holeAmongLoose, holedCube, looseCubes, type CubeSpec } from './manyShellsFixtures';
import { reorder, signedVolume, triangleOrders, volumesByShell } from './shellOrderUtils';

beforeAll(async () => {
  await initManifoldEngine();
});

const negatives = (vols: number[]) => vols.filter((v) => v < 0).length;
const closeTo = (got: number, want: number) => expect(Math.abs(got - want) / Math.abs(want)).toBeLessThan(1e-4);

describe('Reparar con muchas partes: el hueco real se conserva', () => {
  it('las mallas de prueba tienen el volumen y las cáscaras esperadas', () => {
    const cubes = holeAmongLoose(65);
    const vols = volumesByShell(cubesMesh(cubes));
    expect(vols).toHaveLength(65);
    expect(negatives(vols)).toBe(1);
    closeTo(vols.reduce((a, b) => a + b, 0), expectedVolume(cubes));
  });

  it.each([65, 100])('criterio 1: %i cáscaras, diagnóstico y las dos reparaciones', async (n) => {
    const mesh = cubesMesh(holeAmongLoose(n));
    expect(diagnoseMesh(mesh).invertedShells).toBe(0);
    const plain = repairMeshData(mesh);
    const verified = await repairMeshVerified(mesh);
    for (const r of [plain, verified]) {
      expect(r.report.reorientedShells).toBe(0);
      expect(negatives(volumesByShell(r.mesh))).toBe(1);
    }
  });

  it.each([64, 65, 100, 500, 2000])('criterio 2: %i cáscaras, orden original', (n) => {
    const cubes = holeAmongLoose(n);
    const mesh = cubesMesh(cubes);
    const diag = diagnoseMesh(mesh);
    expect(diag.invertedShells).toBe(0);
    expect(diag.unverifiedShells).toBe(0);
    const { mesh: out, report } = repairMeshData(mesh);
    expect(report.reorientedShells).toBe(0);
    expect(negatives(volumesByShell(out))).toBe(1);
    closeTo(signedVolume(out), expectedVolume(cubes));
    expect(diagnoseMesh(out).invertedShells).toBe(0);
  });

  it.each([65, 500])('criterio 2: %i cáscaras en 5 órdenes de triángulos', (n) => {
    const cubes = holeAmongLoose(n);
    const mesh = cubesMesh(cubes);
    for (const order of triangleOrders(mesh.indices.length / 3, 5, 1312)) {
      const sample = reorder(mesh, order);
      expect(diagnoseMesh(sample).invertedShells).toBe(0);
      const { mesh: out, report } = repairMeshData(sample);
      expect(report.reorientedShells).toBe(0);
      expect(negatives(volumesByShell(out))).toBe(1);
      closeTo(signedVolume(out), expectedVolume(cubes));
    }
  });
});

describe('Reparar con muchas partes: lo dañado se sigue arreglando', () => {
  const fixed = (cubes: CubeSpec[]) => cubes.map((c, i) => ({ ...c, inward: i === 1 }));

  it.each([100, 500])('criterio 3a: %i cáscaras con un cubo suelto al revés', (n) => {
    const cubes = [...holedCube([0, 0, 0]), ...looseCubes(n - 2, (i) => i === 7)];
    const mesh = cubesMesh(cubes);
    expect(diagnoseMesh(mesh).invertedShells).toBe(1);
    const { mesh: out, report } = repairMeshData(mesh);
    expect(report.reorientedShells).toBe(1);
    expect(report.after.invertedShells).toBe(0);
    expect(negatives(volumesByShell(out))).toBe(1);
    closeTo(signedVolume(out), expectedVolume(fixed(cubes)));
  });

  it.each([100, 500])('criterio 3b: %i cáscaras con el cubo con hueco entero al revés', (n) => {
    const cubes = [...holedCube([0, 0, 0], true), ...looseCubes(n - 2)];
    const mesh = cubesMesh(cubes);
    expect(diagnoseMesh(mesh).invertedShells).toBe(2);
    const { mesh: out, report } = repairMeshData(mesh);
    expect(report.reorientedShells).toBe(2);
    const vols = volumesByShell(out);
    expect(vols[0]).toBeGreaterThan(0);
    expect(negatives(vols)).toBe(1);
    closeTo(signedVolume(out), expectedVolume(fixed(cubes)));
  });

  it.each([100, 500])('criterio 3c: %i cáscaras con 20 cubos con hueco', (n) => {
    const holed = Array.from({ length: 20 }, (_, i) => holedCube([-30 - 30 * (i % 5), 30 * Math.floor(i / 5), 0] as Vec3)).flat();
    const cubes = [...holed, ...looseCubes(n - holed.length)];
    const mesh = cubesMesh(cubes);
    expect(diagnoseMesh(mesh).invertedShells).toBe(0);
    const { mesh: out, report } = repairMeshData(mesh);
    expect(report.reorientedShells).toBe(0);
    expect(negatives(volumesByShell(out))).toBe(20);
    closeTo(signedVolume(out), expectedVolume(cubes));
  });
});
