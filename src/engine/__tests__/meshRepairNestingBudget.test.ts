/**
 * @file src/engine/__tests__/meshRepairNestingBudget.test.ts
 * @description Tope de trabajo del anidamiento agotado (achicado con las opciones internas del anidamiento): las partes que no
 * se alcanzaron a probar quedan sin verificar, no cambian de signo, no cuentan como invertidas, el diagnóstico no da la
 * malla por limpia y Reparar dos veces da lo mismo. Las que sí se decidieron siguen la regla de siempre. El presupuesto
 * nunca es menor que un par completo de la malla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { diagnoseMesh, repairMeshData } from '../repair';
import type { NestingOptions } from '../repair/nestingDefaults';
import { cubesMesh, holedCube, looseCubes, type CubeSpec } from './manyShellsFixtures';
import { volumesByShell } from './shellOrderUtils';

/** Diagnóstico y reparación con opciones internas del anidamiento (solo pruebas). */
const diagnose = (mesh: Parameters<typeof diagnoseMesh>[0], nesting?: NestingOptions) => diagnoseMesh(mesh, undefined, nesting);
const repair = (mesh: Parameters<typeof repairMeshData>[0], nesting?: NestingOptions) => repairMeshData(mesh, {}, nesting);

/** Volúmenes con signo de menor a mayor, redondeados a 0,001 mm³: para comparar cáscara por cáscara. */
const sorted = (vols: number[]) => [...vols].sort((a, b) => a - b).map((v) => Math.round(v * 1000) / 1000);

describe('Tope de trabajo del anidamiento agotado', () => {
  it('el hueco sin probar queda sin verificar y la parte suelta al revés se endereza igual', () => {
    // El hueco cuesta 3 rayos × 12 triángulos = 36 pruebas por punto, 8 puntos: con 100 se agota al tercero.
    const N = { workBudget: 100, workPerTriangle: 0 };
    const cubes = [...holedCube([0, 0, 0]), ...looseCubes(10, (i) => i === 3)];
    const mesh = cubesMesh(cubes);
    const diag = diagnose(mesh, N);
    expect(diag.closed).toBe(true);
    expect(diag.invertedShells).toBe(1);
    expect(diag.unverifiedShells).toBe(1);
    expect(diag.clean).toBe(false);
    const first = repair(mesh, N);
    expect(first.report.reorientedShells).toBe(1);
    expect(first.report.unverifiedShells).toBe(1);
    expect(first.report.after.unverifiedShells).toBe(1);
    expect(first.report.after.invertedShells).toBe(0);
    expect(first.report.after.clean).toBe(false);
    // El hueco sigue negativo (no se tocó); la suelta al revés quedó positiva.
    expect(sorted(volumesByShell(first.mesh))).toEqual(sorted([8000, -1000, ...Array<number>(10).fill(1000)]));
    const second = repair(first.mesh, N);
    expect(second.report.reorientedShells).toBe(0);
    expect(second.report.unverifiedShells).toBe(1);
    expect(sorted(volumesByShell(second.mesh))).toEqual(sorted(volumesByShell(first.mesh)));
  });

  it('sin presupuesto, lo que está dentro de algo no se juzga ni cuenta como invertido', () => {
    const N = { workBudget: 0, workPerTriangle: 0 };
    // Sólido al revés dentro del hueco: con presupuesto se daría vuelta; sin él, queda tal cual.
    const cubes: CubeSpec[] = [...holedCube([0, 0, 0]), { center: [0, 0, 0], size: 4, inward: true }, ...looseCubes(5)];
    const mesh = cubesMesh(cubes);
    const diag = diagnose(mesh, N);
    expect(diag.invertedShells).toBe(0);
    expect(diag.unverifiedShells).toBe(2);
    expect(diag.clean).toBe(false);
    const { mesh: out, report } = repair(mesh, N);
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(2);
    expect(sorted(volumesByShell(out))).toEqual(sorted(volumesByShell(mesh)));
  });

  it('con presupuesto para el hueco pero no para lo que tiene dentro, el hueco se decide y lo de dentro no', () => {
    // El cubo exterior lo usan dos (hueco y sólido de dentro), así que se prueba con índice de rayos: armarlo más los
    // puntos del hueco caben en 600; el sólido de dentro ya no (medido: hace falta alrededor de 1 000).
    const N = { workBudget: 600, workPerTriangle: 0 };
    const cubes: CubeSpec[] = [...holedCube([0, 0, 0]), { center: [0, 0, 0], size: 4, inward: true }];
    const mesh = cubesMesh(cubes);
    const diag = diagnose(mesh, N);
    expect(diag.invertedShells).toBe(0);
    expect(diag.unverifiedShells).toBe(1);
    const { mesh: out, report } = repair(mesh, N);
    expect(report.reorientedShells).toBe(0);
    expect(sorted(volumesByShell(out))).toEqual(sorted([8000, -1000, -64]));
    // Con el presupuesto normal, el sólido al revés dentro del hueco se endereza (regla vigente).
    const full = repair(mesh);
    expect(full.report.reorientedShells).toBe(1);
    expect(full.report.unverifiedShells).toBe(0);
    expect(sorted(volumesByShell(full.mesh))).toEqual(sorted([8000, -1000, 64]));
  });

  it('el presupuesto escala con la malla: aunque la constante no alcance, un par completo siempre se decide', () => {
    // El hueco cuesta 288 pruebas; la constante (100) no alcanza, pero 24 × 24 triángulos = 576 sí.
    const N = { workBudget: 100 };
    const mesh = cubesMesh(holedCube([0, 0, 0]));
    const diag = diagnose(mesh, N);
    expect(diag.unverifiedShells).toBe(0);
    expect(diag.invertedShells).toBe(0);
    expect(diag.clean).toBe(true);
    const { mesh: out, report } = repair(mesh, N);
    expect(report.reorientedShells).toBe(0);
    expect(sorted(volumesByShell(out))).toEqual(sorted([8000, -1000]));
  });
});
