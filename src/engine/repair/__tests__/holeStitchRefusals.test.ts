/**
 * @file src/engine/repair/__tests__/holeStitchRefusals.test.ts
 * @description La costura de grietas (`stitchCrack`) se niega a coser, sin tocar la malla de trabajo, en cada uno de sus
 * cuatro motivos (criterio 6 de `docs/diseno/REPARAR_REMATE.md`): el bucle no es recto, se dobla sobre sí, un triángulo
 * tiene dos aristas en él, o fundir colapsaría un triángulo. Un control con una grieta en T simple sí se cose, para que
 * cada negativa venga de su motivo y no de un armado mal hecho.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { stitchCrack } from '../holeStitch';
import { buildEdgeTable, heFrom, heTo } from '../meshTopology';
import type { RepairWork } from '../repairShells';

const TOL_MM = 1e-3;

/** Malla de trabajo con los puntos y triángulos dados, y la semi-arista de borde de cada arista abierta. */
function work(points: number[][], tris: number[][]) {
  const w: RepairWork = { p: points.flat(), tris: tris.flat(), src: tris.map((_, t) => t) };
  const edges = buildEdgeTable(w.tris);
  const boundaryHe = new Map<string, number>();
  for (let e = 0; e < edges.numEdges; e++) {
    if (edges.count[e] !== 1) continue;
    const h = edges.he0[e];
    boundaryHe.set(`${heFrom(w.tris, h)},${heTo(w.tris, h)}`, h);
  }
  return { w, boundaryHe };
}

/** Cose `loop` y devuelve lo que dio `stitchCrack` y si la malla de trabajo quedó igual. */
function stitch(points: number[][], tris: number[][], loop: number[]) {
  const { w, boundaryHe } = work(points, tris);
  const before = JSON.stringify(w);
  const result = stitchCrack(w, loop, TOL_MM, boundaryHe, { index: null });
  return { result, unchanged: JSON.stringify(w) === before };
}

/** Punto sobre el eje x, y uno apartado de él (vértice opuesto de un triángulo dueño). */
const onLine = (x: number) => [x, 0, 0];
const apex = (x: number, y: number) => [x, y, 0];

describe('Costura de grietas: cuándo se niega', () => {
  it('control: una grieta en T simple se cose (un triángulo agregado)', () => {
    // A(0) → B(10) por arriba; B → M(5) → A por abajo.
    const points = [onLine(0), onLine(10), onLine(5), apex(5, 5), apex(7, -5), apex(2, -5)];
    const tris = [[0, 1, 3], [1, 2, 4], [2, 0, 5]];
    const { result, unchanged } = stitch(points, tris, [0, 1, 2]);
    expect(result).toBe(1);
    expect(unchanged).toBe(false);
  });

  it('el bucle no es recto: un agujero cuadrado no se cose', () => {
    const points = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [5, -5, 0], [15, 5, 0], [5, 15, 0], [-5, 5, 0]];
    const tris = [[0, 1, 4], [1, 2, 5], [2, 3, 6], [3, 0, 7]];
    const { result, unchanged } = stitch(points, tris, [0, 1, 2, 3]);
    expect(result).toBe(-1);
    expect(unchanged).toBe(true);
  });

  it('el bucle se dobla sobre sí: recto, pero va y vuelve dos veces', () => {
    // A(0) → B(2) → C(1) → D(3) → A: sube, baja, sube y baja.
    const points = [onLine(0), onLine(2), onLine(1), onLine(3), apex(1, 5), apex(1.5, -5), apex(2, 6), apex(1.5, -6)];
    const tris = [[0, 1, 4], [1, 2, 5], [2, 3, 6], [3, 0, 7]];
    const { result, unchanged } = stitch(points, tris, [0, 1, 2, 3]);
    expect(result).toBe(-1);
    expect(unchanged).toBe(true);
  });

  it('un triángulo tiene dos aristas en el bucle', () => {
    // A(0) → M(1) → B(2) → N(1,5) → A: las aristas A→M y M→B son del mismo triángulo (A, M, B).
    const points = [onLine(0), onLine(1), onLine(2), onLine(1.5), apex(1.75, -5), apex(0.75, -5)];
    const tris = [[0, 1, 2], [2, 3, 4], [3, 0, 5]];
    const { result, unchanged } = stitch(points, tris, [0, 1, 2, 3]);
    expect(result).toBe(-1);
    expect(unchanged).toBe(true);
  });

  it('fundir dos vértices de la grieta colapsaría un triángulo', () => {
    // A(0) → B(10) → C1(5) → C2(5) → A: C1 y C2 están en el mismo punto y el triángulo (C1, C2, P) quedaría con dos
    // vértices iguales al fundirlos.
    const points = [onLine(0), onLine(10), onLine(5), onLine(5), apex(5, 5), apex(7, -5), apex(5, -5), apex(2, -5)];
    const tris = [[0, 1, 4], [1, 2, 5], [2, 3, 6], [3, 0, 7]];
    const { result, unchanged } = stitch(points, tris, [0, 1, 2, 3]);
    expect(result).toBe(-1);
    expect(unchanged).toBe(true);
  });
});
