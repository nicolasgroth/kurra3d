/**
 * @file src/engine/__tests__/meshRepairCrack.test.ts
 * @description Reparar cose las grietas en T (criterio 6 de `docs/diseno/REPARAR_LIMPIAS_Y_GRIETAS.md`): un cubo con una
 * cara subdividida frente a una arista entera queda cerrado, limpio, sin caras degeneradas y con el mismo volumen; también
 * con vértices intermedios en los dos lados, en una arista del cubo o en una diagonal, y girado y lejos del origen.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { diagnoseMesh, repairMeshData, repairMeshVerified } from '../repair';
import { boxesMesh } from './repairFixtures';
import { rotatedMesh, splitEdge } from './repairEdgeFixtures';

/** Volumen con signo medido desde el centro de la caja (menos cancelación lejos del origen). */
function volume(m: Pick<MeshData, 'positions' | 'indices'>): number {
  const p = m.positions;
  const c = [0, 1, 2].map((k) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = k; i < p.length; i += 3) [lo, hi] = [Math.min(lo, p[i]), Math.max(hi, p[i])];
    return (lo + hi) / 2;
  });
  let v = 0;
  for (let i = 0; i < m.indices.length; i += 3) {
    const [a, b, d] = [0, 1, 2].map((j) => [0, 1, 2].map((k) => p[m.indices[i + j] * 3 + k] - c[k]));
    v += (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
  }
  return v;
}

const cube = () => boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]);

/** Casos: triángulo cuya primera arista se parte (0: diagonal de la cara de abajo; 2: arista del cubo) y fracciones. */
const CASES: { name: string; t: number; a: number[]; b: number[] }[] = [
  { name: 'diagonal, un vértice de un lado', t: 0, a: [0.5], b: [] },
  { name: 'arista del cubo, un vértice de un lado', t: 2, a: [0.5], b: [] },
  { name: 'arista del cubo, vértices en los dos lados', t: 2, a: [1 / 3], b: [2 / 3] },
  { name: 'diagonal, varios vértices en los dos lados', t: 0, a: [0.2, 0.7], b: [0.45, 0.9] },
];

function check(m: MeshData, expected: number) {
  const d = diagnoseMesh(m);
  expect(d.closed).toBe(false);
  expect(d.holeCount).toBe(1);
  const r = repairMeshData(m);
  expect(r.report.after.closed).toBe(true);
  expect(r.report.after.clean).toBe(true);
  expect(r.report.after.degenerateFaces).toBe(0);
  expect(r.report.after.duplicateFaces).toBe(0);
  expect(r.report.after.nonManifoldEdges).toBe(0);
  expect(Math.abs(volume(r.mesh) - expected) / expected).toBeLessThan(1e-6);
  // Coser no deja nada por revisar: reparar otra vez no cambia nada.
  expect(repairMeshData(r.mesh).report.changed).toBe(false);
  return r;
}

describe('Reparar: las grietas en T se cosen, no se tapan', () => {
  for (const c of CASES) {
    it(`6. grieta en T (${c.name}): cerrada, limpia, sin degeneradas y con el mismo volumen`, async () => {
      const m = splitEdge(cube(), c.t, c.a, c.b);
      const r = check(m, 1e6);
      // Ningún triángulo de tapa: solo se parten los de la grieta, uno nuevo por vértice que se le inserta.
      expect(r.mesh.indices.length / 3).toBe(m.indices.length / 3 + c.a.length + c.b.length);
      const v = await repairMeshVerified(m);
      expect(v.report.after.clean).toBe(true);
    });
  }

  it('6. girada y lejos del origen (coordenadas float32), en los cuatro casos', () => {
    for (const c of CASES) {
      const m = rotatedMesh(splitEdge(cube(), c.t, c.a, c.b), [37, 21, 53], [1000, -2000, 500]);
      check(m, volume(rotatedMesh(cube(), [37, 21, 53], [1000, -2000, 500])));
    }
  });
});
