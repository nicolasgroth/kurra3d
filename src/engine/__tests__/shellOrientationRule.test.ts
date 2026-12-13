/**
 * @file src/engine/__tests__/shellOrientationRule.test.ts
 * @description Regla de orientación de Reparar y del diagnóstico (`repair/shellOrientation.ts`, decisión del autor del
 * 13-dic-2026): se conserva la orientación relativa entre una parte y las que tiene dentro; solo se da vuelta una
 * familia que viene entera al revés o una cáscara negativa que queda en un vacío. Nueve casos con esferas concéntricas
 * (exterior, interior, más interior) en 15 órdenes de triángulos; los que no cambian, además con 200 giros rígidos. En
 * todos, `diagnoseMesh().invertedShells` es lo que Reparar da vuelta y después del arreglo el diagnóstico dice 0. Con
 * un triángulo menos (malla abierta), el diagnóstico no marca invertidas más cáscaras de las que Reparar da vuelta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { initManifoldEngine } from '../manifoldKernel';
import { diagnoseMesh, repairMeshData, repairMeshVerified } from '../repair';
import { caseMesh, concat, damagedSpheres, hollowSphere, solidInCavity, type ShellSpec } from '../split/__tests__/crossedShellsFixtures';
import { randomRigid, reorder, seeded, triangleOrders, volumesByShell } from './shellOrderUtils';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

/** Esferas concéntricas de radio 30, 20 y 10 mm con el signo dado (1 hacia fuera, -1 al revés). */
function nested(signs: number[]): MeshData {
  const spheres = signs.map((_, i) => w.Manifold.sphere(30 - 10 * i, 48).translate([1.3 * i, -0.7 * i, 0.4 * i]));
  try {
    return concat(spheres.map((m, i) => ({ m, flip: signs[i] < 0 })));
  } finally {
    for (const m of spheres) m.delete();
  }
}

const signsOf = (m: Pick<MeshData, 'positions' | 'indices'>) => volumesByShell(m).map(Math.sign);

/** (nombre, signos de entrada o malla, signos esperados tras reparar, cáscaras dadas vuelta) */
const CASES: Array<{ name: string; input: number[] | 'crossed'; out: number[]; flipped: number; rigid?: boolean }> = [
  { name: '1 (+,+) sólido dentro de sólido', input: [1, 1], out: [1, 1], flipped: 0, rigid: true },
  { name: '2 (+,−) cavidad real', input: [1, -1], out: [1, -1], flipped: 0, rigid: true },
  { name: '3 (−,+) pieza hueca entera al revés', input: [-1, 1], out: [1, -1], flipped: 2 },
  { name: '4 (−,−) sólido en sólido entero al revés', input: [-1, -1], out: [1, 1], flipped: 2 },
  { name: '5 (+,−,+) sólido dentro del hueco', input: [1, -1, 1], out: [1, -1, 1], flipped: 0, rigid: true },
  { name: '6 (+,−,−) el sólido del hueco al revés', input: [1, -1, -1], out: [1, -1, 1], flipped: 1 },
  { name: '7 (−) una sola cáscara al revés', input: [-1], out: [1], flipped: 1 },
  { name: '8 cruzadas, una al revés', input: 'crossed', out: [1, 1], flipped: 1 },
  { name: '9 (+,+,−) cavidad en el sólido de adentro', input: [1, 1, -1], out: [1, 1, -1], flipped: 0, rigid: true },
];

const meshOf = (input: number[] | 'crossed') => (input === 'crossed' ? damagedSpheres(w) : nested(input));

describe('regla de orientación: se conserva la orientación relativa', () => {
  it.each(CASES)('$name: 15 órdenes', ({ input, out, flipped }) => {
    const base = meshOf(input);
    for (const order of triangleOrders(base.indices.length / 3)) {
      const m = reorder(base, order);
      expect(diagnoseMesh(m).invertedShells).toBe(flipped);
      const { mesh, report } = repairMeshData(m);
      expect(report.reorientedShells).toBe(flipped);
      expect(signsOf(mesh)).toEqual(out);
      expect(diagnoseMesh(mesh).invertedShells).toBe(0);
    }
  });

  it.each(CASES.filter((c) => c.rigid))('$name: 200 giros rígidos con órdenes distintos, sin cambios', ({ input, out }) => {
    const base = meshOf(input);
    const orders = triangleOrders(base.indices.length / 3, 15, 11);
    const rnd = seeded(1213);
    let wrong = 0;
    for (let i = 0; i < 200; i++) {
      const { mesh, report } = repairMeshData(randomRigid(reorder(base, orders[i % orders.length]), rnd));
      wrong += report.reorientedShells + (JSON.stringify(signsOf(mesh)) === JSON.stringify(out) ? 0 : 1);
    }
    expect(wrong).toBe(0);
  });
});

/** Dos cubos huecos (30 mm con hueco de 20) que se solapan. */
const hollowCubes = (m: ManifoldToplevel): ShellSpec[] => [0, 15].map((x) => ({
  solid: m.Manifold.cube([30, 30, 30], true).translate([x, 0.7 * x, 0.3 * x]),
  cavity: m.Manifold.cube([20, 20, 20], true).translate([x, 0.7 * x, 0.3 * x]),
}));

describe('D2: mallas abiertas sin falsos «invertida»', () => {
  // Índice del primer triángulo de la cavidad: la malla va exterior, cavidad[, exterior, cavidad…]
  const cavityStart = (make: (m: ManifoldToplevel) => ShellSpec[]) => caseMesh(w, (m) => [{ solid: make(m)[0].solid }]).indices.length / 3;
  it.each([
    ['esfera ahuecada', hollowSphere],
    ['cubos huecos solapados', hollowCubes],
    ['sólido dentro de una cavidad', solidInCavity],
  ] as const)('%s, sin un triángulo del exterior o de la cavidad: el diagnóstico no pasa a lo que Reparar da vuelta', async (_, make) => {
    const full = caseMesh(w, make);
    for (const drop of [0, cavityStart(make)]) {
      const idx = Array.from(full.indices);
      idx.splice(drop * 3, 3);
      const base: MeshData = { positions: full.positions, indices: Uint32Array.from(idx) };
      for (const order of triangleOrders(base.indices.length / 3)) {
        const m = reorder(base, order);
        const diag = diagnoseMesh(m);
        expect(diag.closed).toBe(false);
        const { report } = await repairMeshVerified(m);
        expect(diag.invertedShells).toBeLessThanOrEqual(report.reorientedShells);
      }
    }
  });
});
