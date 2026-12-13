/**
 * @file src/engine/__tests__/meshRepairNestingBudget.test.ts
 * @description Tope de trabajo del anidamiento agotado (achicado en la prueba con `nestingLimits`): las partes que no
 * se alcanzaron a probar quedan sin verificar, no cambian de signo, no cuentan como invertidas, el diagnóstico no da la
 * malla por limpia y Reparar dos veces da lo mismo. Las que sí se decidieron siguen la regla de siempre. El presupuesto
 * nunca es menor que un par completo de la malla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import { diagnoseMesh, repairMeshData } from '../repair';
import { nestingLimits } from '../repair/shellContainers';
import { cubesMesh, holedCube, looseCubes, type CubeSpec } from './manyShellsFixtures';
import { volumesByShell } from './shellOrderUtils';

const DEFAULT_BUDGET = nestingLimits.workBudget;
const DEFAULT_PER_TRIANGLE = nestingLimits.workPerTriangle;
afterEach(() => {
  nestingLimits.workBudget = DEFAULT_BUDGET;
  nestingLimits.workPerTriangle = DEFAULT_PER_TRIANGLE;
});

/** Volúmenes con signo de menor a mayor, redondeados a 0,001 mm³: para comparar cáscara por cáscara. */
const sorted = (vols: number[]) => [...vols].sort((a, b) => a - b).map((v) => Math.round(v * 1000) / 1000);

describe('Tope de trabajo del anidamiento agotado', () => {
  it('el hueco sin probar queda sin verificar y la parte suelta al revés se endereza igual', () => {
    // El hueco cuesta 8 puntos × 3 rayos × 12 triángulos = 288 pruebas; con 100 no se alcanza.
    nestingLimits.workBudget = 100;
    nestingLimits.workPerTriangle = 0;
    const cubes = [...holedCube([0, 0, 0]), ...looseCubes(10, (i) => i === 3)];
    const mesh = cubesMesh(cubes);
    const diag = diagnoseMesh(mesh);
    expect(diag.closed).toBe(true);
    expect(diag.invertedShells).toBe(1);
    expect(diag.unverifiedShells).toBe(1);
    expect(diag.clean).toBe(false);
    const first = repairMeshData(mesh);
    expect(first.report.reorientedShells).toBe(1);
    expect(first.report.unverifiedShells).toBe(1);
    expect(first.report.after.unverifiedShells).toBe(1);
    expect(first.report.after.invertedShells).toBe(0);
    expect(first.report.after.clean).toBe(false);
    // El hueco sigue negativo (no se tocó); la suelta al revés quedó positiva.
    expect(sorted(volumesByShell(first.mesh))).toEqual(sorted([8000, -1000, ...Array<number>(10).fill(1000)]));
    const second = repairMeshData(first.mesh);
    expect(second.report.reorientedShells).toBe(0);
    expect(second.report.unverifiedShells).toBe(1);
    expect(sorted(volumesByShell(second.mesh))).toEqual(sorted(volumesByShell(first.mesh)));
  });

  it('sin presupuesto, lo que está dentro de algo no se juzga ni cuenta como invertido', () => {
    nestingLimits.workBudget = 0;
    nestingLimits.workPerTriangle = 0;
    // Sólido al revés dentro del hueco: con presupuesto se daría vuelta; sin él, queda tal cual.
    const cubes: CubeSpec[] = [...holedCube([0, 0, 0]), { center: [0, 0, 0], size: 4, inward: true }, ...looseCubes(5)];
    const mesh = cubesMesh(cubes);
    const diag = diagnoseMesh(mesh);
    expect(diag.invertedShells).toBe(0);
    expect(diag.unverifiedShells).toBe(2);
    expect(diag.clean).toBe(false);
    const { mesh: out, report } = repairMeshData(mesh);
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(2);
    expect(sorted(volumesByShell(out))).toEqual(sorted(volumesByShell(mesh)));
  });

  it('con presupuesto para el hueco pero no para lo que tiene dentro, el hueco se decide y lo de dentro no', () => {
    // Hueco: 288 pruebas. Sólido de dentro: 8 × 3 × (12 + 12) = 576. Con 300 solo entra el hueco.
    nestingLimits.workBudget = 300;
    nestingLimits.workPerTriangle = 0;
    const cubes: CubeSpec[] = [...holedCube([0, 0, 0]), { center: [0, 0, 0], size: 4, inward: true }];
    const mesh = cubesMesh(cubes);
    const diag = diagnoseMesh(mesh);
    expect(diag.invertedShells).toBe(0);
    expect(diag.unverifiedShells).toBe(1);
    const { mesh: out, report } = repairMeshData(mesh);
    expect(report.reorientedShells).toBe(0);
    expect(sorted(volumesByShell(out))).toEqual(sorted([8000, -1000, -64]));
    // Con el presupuesto normal, el sólido al revés dentro del hueco se endereza (regla vigente).
    nestingLimits.workBudget = DEFAULT_BUDGET;
    nestingLimits.workPerTriangle = DEFAULT_PER_TRIANGLE;
    const full = repairMeshData(mesh);
    expect(full.report.reorientedShells).toBe(1);
    expect(full.report.unverifiedShells).toBe(0);
    expect(sorted(volumesByShell(full.mesh))).toEqual(sorted([8000, -1000, 64]));
  });

  it('el presupuesto escala con la malla: aunque la constante no alcance, un par completo siempre se decide', () => {
    // El hueco cuesta 288 pruebas; la constante (100) no alcanza, pero 24 × 24 triángulos = 576 sí.
    nestingLimits.workBudget = 100;
    const mesh = cubesMesh(holedCube([0, 0, 0]));
    const diag = diagnoseMesh(mesh);
    expect(diag.unverifiedShells).toBe(0);
    expect(diag.invertedShells).toBe(0);
    expect(diag.clean).toBe(true);
    const { mesh: out, report } = repairMeshData(mesh);
    expect(report.reorientedShells).toBe(0);
    expect(sorted(volumesByShell(out))).toEqual(sorted([8000, -1000]));
  });
});
