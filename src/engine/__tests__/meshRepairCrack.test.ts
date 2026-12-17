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
import { fillHoles } from '../repair/repairHoles';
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
      // Una grieta cosida no es un agujero tapado: no se avisa «agujero grande cerrado con una tapa».
      expect(v.warnings.map((x) => x.code)).not.toContain('REPAIR_LARGE_HOLES_FILLED');
    });
  }

  it('el aviso de agujero grande sale solo de un agujero tapado de verdad', async () => {
    // Cubo de 100 mm sin la cara de arriba (triángulos 2 y 3 de `boxesMesh`): un agujero de 100 mm tapado con triángulos.
    const c = cube();
    const open: MeshData = { ...c, indices: Uint32Array.from(Array.from(c.indices).filter((_, i) => ((i / 3) | 0) !== 2 && ((i / 3) | 0) !== 3)) };
    expect(diagnoseMesh(open).holeCount).toBe(1);
    const v = await repairMeshVerified(open);
    expect(v.report.cappedHoleSizesMm).toEqual([expect.closeTo(100, 6)]);
    const w = v.warnings.find((x) => x.code === 'REPAIR_LARGE_HOLES_FILLED');
    expect(w?.params).toMatchObject({ count: 1, sizeMm: expect.closeTo(100, 6) });
    // La grieta en T de 100 mm se cose: ningún agujero tapado.
    const crack = await repairMeshVerified(splitEdge(cube(), 2, [0.5], []));
    expect(crack.report.filledHoles).toBe(1);
    expect(crack.report.cappedHoleSizesMm).toEqual([]);
  });

  it('6. una grieta más corta que la tolerancia de la recta también se cose (no se tapa con área cero)', () => {
    // Caja de 100 × 100 × 0,0008 mm: la grieta va por una arista de 0,0008 mm (triángulo 8 de `boxesMesh`, arista 0→4 en z).
    // Con `weldMm` de 1e-6 la soldadura no funde el vértice intermedio (a 0,0004 mm de las esquinas) y lo cose la costura.
    const box = boxesMesh([{ c: [0, 0, 0], s: [100, 100, 8e-4] }]);
    const m = splitEdge(box, 8, [0.5], []);
    expect(diagnoseMesh(m).holeCount).toBe(1);
    const r = repairMeshData(m, { weldMm: 1e-6 });
    expect(r.report.after.closed).toBe(true);
    expect(r.report.after.degenerateFaces).toBe(0);
    expect(r.report.after.clean).toBe(true);
    expect(r.mesh.indices.length / 3).toBe(m.indices.length / 3 + 1);
  });

  it('vértices de los dos lados en el mismo punto de la grieta se funden al coser (sin triángulos nuevos)', () => {
    // Arista del cubo partida a la mitad en los dos lados con vértices propios (8 y 9); el 9 se corre 0,0003 mm fuera de la
    // recta. Con `weldMm` de 1e-6 la soldadura no los une: los funde la costura, que solo recorre sus triángulos.
    const m = splitEdge(cube(), 2, [0.5], [0.5 + 1e-9]);
    expect(m.positions.length / 3).toBe(10);
    const p = m.positions;
    const dir = [0, 1, 2].map((k) => p[24 + k] - p[27 + k]);
    expect(Math.hypot(dir[0], dir[1], dir[2])).toBeLessThan(1e-6);
    const edge = [0, 1, 2].map((k) => p[m.indices[6 + 1] * 3 + k] - p[m.indices[6] * 3 + k]);
    const k = edge.findIndex((x) => Math.abs(x) < 1e-9);
    p[27 + k] += 3e-4;
    expect(diagnoseMesh(m).holeCount).toBe(1);
    const r = repairMeshData(m, { weldMm: 1e-6 });
    expect(r.report.mergedVertices).toBe(0);
    expect(r.report.after.closed).toBe(true);
    expect(r.report.after.clean).toBe(true);
    expect(r.report.addedTriangles).toBe(0);
    expect(r.mesh.indices.length).toBe(m.indices.length);
    expect(Math.abs(volume(r.mesh) - 1e6) / 1e6).toBeLessThan(1e-6);
  });

  it('dos grietas que comparten un vértice se cierran en una sola llamada al cierre de agujeros, sin quedar fuera del informe', () => {
    // Grieta en la diagonal 0→2 (triángulo 0) y en la arista 0→4 (el triángulo 8 de `boxesMesh` queda en el 9).
    const m = splitEdge(splitEdge(cube(), 0, [0.5], []), 9, [0.5], []);
    expect(diagnoseMesh(m).holeCount).toBe(2);
    const w = { p: Array.from(m.positions), tris: Array.from(m.indices), src: Array.from({ length: m.indices.length / 3 }, (_, t) => t) };
    const h = fillHoles(w, Infinity, 1e-3);
    expect(h.filled).toBe(2);
    expect(h.stitched).toBe(2);
    expect(h.unfilled).toEqual([]);
    const out = { positions: new Float32Array(w.p), indices: new Uint32Array(w.tris) };
    expect(diagnoseMesh(out).closed).toBe(true);
    expect(diagnoseMesh(out).clean).toBe(true);
    // Reparar entero también la cierra limpia (antes separa el vértice 0, que las dos grietas dejan pellizcado).
    const r = repairMeshData(m);
    expect(r.report.after.closed).toBe(true);
    expect(r.report.after.clean).toBe(true);
  });

  it('6. girada y lejos del origen (coordenadas float32), en los cuatro casos', () => {
    for (const c of CASES) {
      const m = rotatedMesh(splitEdge(cube(), c.t, c.a, c.b), [37, 21, 53], [1000, -2000, 500]);
      check(m, volume(rotatedMesh(cube(), [37, 21, 53], [1000, -2000, 500])));
    }
  });
});
