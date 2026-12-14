/**
 * @file src/engine/__tests__/meshRepairWeld.test.ts
 * @description Soldadura de Reparar en dos tiempos (criterios 4 y 5 de `docs/diseno/REPARAR_LIMPIAS_Y_GRIETAS.md`): un
 * vértice que no está en un borde abierto solo se funde a 0,000001 mm (una arista válida de 0,0001 mm se conserva aunque la
 * malla tenga un agujero aparte, también como sopa de triángulos de STL), y una grieta de 0,0005 mm entre dos bordes
 * abiertos se sigue cerrando por soldadura, sin tapa.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { diagnoseMesh, repairMeshData } from '../repair';
import { autoWeldMm } from '../repair/repairScale';
import { repairWeld } from '../repair/repairWeld';
import { boxesMesh, signedVolume, triangleSoup } from './repairFixtures';
import { mergeMeshes, rotatedMesh, splitEdge } from './repairEdgeFixtures';

/**
 * Cubo de 100 mm con la diagonal de la cara de abajo partida a 0,0001 mm de una esquina (arista válida de 0,0001 mm) y
 * sin la cara de arriba (un agujero aparte, lejos de esa arista).
 */
function microEdgeWithHole(): { mesh: MeshData; micro: [number, number, number] } {
  const m = splitEdge(boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]), 0, [1e-6], [1e-6]);
  const micro: [number, number, number] = [m.positions[24], m.positions[25], m.positions[26]];
  // Triángulos 4 y 5: la cara de arriba (los dos primeros de `boxesMesh` quedaron partidos en cuatro).
  const indices = Uint32Array.from(Array.from(m.indices).filter((_, i) => ((i / 3) | 0) !== 4 && ((i / 3) | 0) !== 5));
  return { mesh: { ...m, indices }, micro };
}

/**
 * Cubo de 100 mm con centro en `x0` en x cuya cara +x usa copias de sus cuatro esquinas corridas `-gap` mm en x: la cara y
 * el resto del cubo quedan separados por una grieta de `gap` mm entre dos bordes abiertos.
 */
function gapCube(gap: number, x0: number): MeshData {
  const c = boxesMesh([{ c: [x0, 0, 0], s: [100, 100, 100] }]);
  const pos = Array.from(c.positions);
  const copy = new Map<number, number>();
  for (const v of [1, 2, 5, 6]) {
    copy.set(v, pos.length / 3);
    pos.push(pos[v * 3] - gap, pos[v * 3 + 1], pos[v * 3 + 2]);
  }
  // Las dos últimas caras de `boxesMesh` son la +x (1, 2, 6 y 1, 6, 5).
  const indices = Array.from(c.indices).map((v, i) => (i >= 30 ? copy.get(v)! : v));
  return { positions: new Float32Array(pos), indices: new Uint32Array(indices), normals: new Float32Array(pos.length) };
}

const hasVertex = (m: MeshData, q: [number, number, number]) => {
  for (let v = 0; v < m.positions.length; v += 3) if (Math.hypot(m.positions[v] - q[0], m.positions[v + 1] - q[1], m.positions[v + 2] - q[2]) < 1e-7) return true;
  return false;
};

describe('Reparar: soldadura fina por dentro, gruesa solo en los bordes abiertos', () => {
  it('4. una arista válida de 0,0001 mm se conserva al reparar una malla con un agujero aparte (también como sopa de STL)', () => {
    const { mesh, micro } = microEdgeWithHole();
    expect(diagnoseMesh(mesh).holeCount).toBe(1);
    for (const m of [mesh, triangleSoup(mesh)]) {
      const r = repairMeshData(m);
      expect(r.report.filledHoles).toBe(1);
      expect(r.report.removedDegenerate).toBe(0);
      expect(r.report.mergedVertices).toBe(m.positions.length / 3 - 9);
      expect(r.mesh.indices.length / 3).toBe(14);
      expect(hasVertex(r.mesh, micro)).toBe(true);
      expect(r.report.after.clean).toBe(true);
      expect(signedVolume(r.mesh)).toBeCloseTo(1e6, 0);
    }
  });

  it('respaldo de soldadura gruesa: si la fina no queda perfecta se compara con la gruesa y, empatadas, gana la fina', () => {
    // Un hueco (cubo al revés de 20 mm) dentro del cubo y sin presupuesto de anidamiento: su orientación queda sin
    // verificar, así que la reparación fina nunca es perfecta y el respaldo corre. La candidata gruesa es la de `weldMm`
    // explícito (que no usa respaldo): colapsa la arista de 0,0001 mm.
    const { mesh: holed, micro } = microEdgeWithHole();
    const mesh = mergeMeshes(holed, boxesMesh([{ c: [0, 0, 0], s: [20, 20, 20], inverted: true }]));
    const N = { workBudget: 0, workPerTriangle: 0 };
    const coarse = repairMeshData(mesh, { weldMm: autoWeldMm(100) }, N);
    expect(coarse.report.mergedVertices).toBe(1);
    expect(hasVertex(coarse.mesh, micro)).toBe(false);
    const phases: string[] = [];
    const r = repairMeshData(mesh, { onProgress: (p) => phases.push(p) }, N);
    // Dos reparaciones: la fina y la del respaldo (cada una suelda una vez).
    expect(phases.filter((p) => p === 'repair:weld')).toHaveLength(2);
    expect(r.report.after.unverifiedShells).toBeGreaterThan(0);
    // Empate (las dos cerradas, sin aristas de más de dos caras ni degeneradas; sin verificar, el volumen no cuenta): gana la fina.
    expect(r.report.after.closed).toBe(true);
    expect(coarse.report.after.closed).toBe(true);
    expect(coarse.report.after.degenerateFaces + coarse.report.after.duplicateFaces).toBe(0);
    expect(r.report.mergedVertices).toBe(0);
    expect(hasVertex(r.mesh, micro)).toBe(true);
  });

  it('sin respaldo cuando solo queda abierto un agujero mayor que maxHoleMm: una sola reparación', () => {
    const { mesh, micro } = microEdgeWithHole();
    const phases: string[] = [];
    const r = repairMeshData(mesh, { maxHoleMm: 1, onProgress: (p) => phases.push(p) });
    expect(phases.filter((p) => p === 'repair:weld')).toHaveLength(1);
    expect(r.report.after.closed).toBe(false);
    expect(r.report.unfilledHoles).toHaveLength(1);
    expect(r.report.unfilledHoles[0].sizeMm).toBeGreaterThan(1);
    expect(hasVertex(r.mesh, micro)).toBe(true);
  });

  it('sin respaldo cuando la fina queda perfecta: una sola reparación', () => {
    const phases: string[] = [];
    const r = repairMeshData(microEdgeWithHole().mesh, { onProgress: (p) => phases.push(p) });
    expect(r.report.after.clean).toBe(true);
    expect(phases.filter((p) => p === 'repair:weld')).toHaveLength(1);
  });

  it('5. una grieta de 0,0005 mm entre dos bordes abiertos se cierra soldando, sin tapa', () => {
    const m = gapCube(5e-4, 2.5e-4);
    expect(diagnoseMesh(m).closed).toBe(false);
    const r = repairMeshData(m);
    expect(r.report.mergedVertices).toBe(4);
    expect(r.report.filledHoles).toBe(0);
    expect(r.report.addedTriangles).toBe(0);
    expect(r.mesh.indices.length / 3).toBe(12);
    expect(r.report.after.clean).toBe(true);
  });

  it('un vértice con 256 aristas de borde abierto también entra en la soldadura gruesa (sin contador que se desborde)', () => {
    // 128 triángulos sueltos alrededor del vértice 0 (dos aristas de borde cada uno) y un vértice 1 a 0,0002 mm del 0,
    // en un triángulo aparte: los dos son de borde abierto y deben fundirse a 0,001 mm.
    const pos = [0, 0, 0, 2e-4, 0, 0];
    const idx: number[] = [];
    const add = (x: number, y: number, z: number) => (pos.push(x, y, z), pos.length / 3 - 1);
    for (let i = 0; i < 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      idx.push(0, add(10 * Math.cos(a), 10 * Math.sin(a), i), add(10 * Math.cos(a + 0.01), 10 * Math.sin(a + 0.01), i));
    }
    idx.push(1, add(0, -10, -5), add(1, -10, -5));
    const w = repairWeld(new Float64Array(pos), new Uint32Array(idx), 1e-3);
    expect(w.canon[0]).toBe(w.canon[1]);
    expect(w.unique).toBe(pos.length / 3 - 1);
  });

  it('4. grietas de 0,0001, 0,0005 y 0,0008 mm se cierran soldando en cualquier posición respecto de la cuadrícula', () => {
    // La soldadura de bordes es por distancia: no importa en qué celda de 0,001 mm caiga cada lado de la grieta.
    for (const gap of [1e-4, 5e-4, 8e-4]) {
      for (const x0 of [0, 2.5e-4, 4.5e-4, 4.9e-4, 7e-4, 9.9e-4]) {
        for (const m of [gapCube(gap, x0), rotatedMesh(gapCube(gap, x0), [37, 21, 53], [1000, -2000, 500])]) {
          expect(diagnoseMesh(m).closed).toBe(false);
          const r = repairMeshData(m);
          const label = `grieta ${gap} mm, x0 ${x0}`;
          expect(r.report.mergedVertices, label).toBe(4);
          expect(r.report.filledHoles, label).toBe(0);
          expect(r.report.addedTriangles, label).toBe(0);
          expect(r.mesh.indices.length / 3, label).toBe(12);
          expect(r.report.after.clean, label).toBe(true);
        }
      }
    }
  });
});
