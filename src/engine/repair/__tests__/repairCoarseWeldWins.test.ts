/**
 * @file src/engine/repair/__tests__/repairCoarseWeldWins.test.ts
 * @description Una malla armada donde gana el respaldo de soldadura gruesa (criterio 7 de `docs/diseno/REPARAR_REMATE.md`):
 * un cubo de 100 mm cuya cara de arriba tiene dos esquinas corridas 0,0008 mm en cada eje (1,39 mm × 10⁻³ de distancia, más
 * que la soldadura de borde de 0,001 mm, pero en la misma celda de la cuadrícula de 0,001 mm) y, aparte, una caja con un
 * hueco sin presupuesto de anidamiento (orientación sin verificar). Con `maxHoleMm` de 10 mm la reparación fina deja la
 * grieta de 100 mm abierta y, como no es perfecta ni le falta solo un agujero grande, corre la gruesa: suelda las esquinas,
 * queda cerrada y gana (`chooseRepair`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { boxesMesh } from '../../__tests__/repairFixtures';
import { mergeMeshes } from '../../__tests__/repairEdgeFixtures';
import type { RepairAttempt } from '../repairChoice';

const choices = vi.hoisted(() => ({ calls: [] as { first: unknown; second: unknown; chosen: unknown }[] }));

vi.mock('../repairChoice', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../repairChoice')>();
  return {
    ...actual,
    chooseRepair: <T extends RepairAttempt>(first: T, second: T, volume: number | null): T => {
      const chosen = actual.chooseRepair(first, second, volume);
      choices.calls.push({ first, second, chosen });
      return chosen;
    },
  };
});

const { repairMeshData } = await import('../meshRepair');
const { autoWeldMm, positionsExtent } = await import('../repairScale');

const OFF = 0.0004;
const N = { workBudget: 0, workPerTriangle: 0 };

/** Cubo de 100 mm (esquinas en −0,0004 y 99,9996) con las esquinas 6 y 7 de la cara de arriba corridas +0,0008 mm. */
function crackedCube(): MeshData {
  const m = boxesMesh([{ c: [50 - OFF, 50 - OFF, 50 - OFF], s: [100, 100, 100] }]);
  const positions = Array.from(m.positions);
  const moved = (v: number) => {
    positions.push(...[0, 1, 2].map((k) => m.positions[v * 3 + k] + 2 * OFF));
    return positions.length / 3 - 1;
  };
  const [c6, c7] = [moved(6), moved(7)];
  const indices = Array.from(m.indices);
  // Triángulos 2 y 3 de `boxesMesh`: la cara de arriba (4, 5, 6) y (4, 6, 7).
  indices.splice(6, 6, 4, 5, c6, 4, c6, c7);
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices), normals: new Float32Array(positions.length) };
}

describe('Respaldo de soldadura gruesa: una malla donde gana', () => {
  it('la fina deja la grieta abierta, la gruesa la suelda y gana', () => {
    const mesh = mergeMeshes(crackedCube(), boxesMesh([{ c: [200, 50, 50], s: [30, 30, 30] }, { c: [200, 50, 50], s: [10, 10, 10], inverted: true }]));
    choices.calls.length = 0;
    const phases: string[] = [];
    const r = repairMeshData(mesh, { maxHoleMm: 10, onProgress: (p) => phases.push(p) }, N);
    // Dos reparaciones (fina y gruesa) y una sola elección, sin emparejar caras.
    expect(phases.filter((p) => p === 'repair:weld')).toHaveLength(2);
    expect(choices.calls).toHaveLength(1);
    const [{ first, second, chosen }] = choices.calls as { first: RepairAttempt; second: RepairAttempt; chosen: RepairAttempt }[];
    expect(chosen).toBe(second);
    expect(first.result!.report.after.closed).toBe(false);
    expect(second.result!.report.after.closed).toBe(true);
    // El resultado es el de la soldadura gruesa explícita: cerrado, sin agujeros sin cerrar y con las dos esquinas soldadas.
    const coarse = repairMeshData(mesh, { maxHoleMm: 10, weldMm: autoWeldMm(positionsExtent(mesh.positions)) }, N);
    expect(Array.from(r.mesh.indices)).toEqual(Array.from(coarse.mesh.indices));
    expect(Array.from(r.mesh.positions)).toEqual(Array.from(coarse.mesh.positions));
    expect(r.report.after.closed).toBe(true);
    expect(r.report.unfilledHoles).toEqual([]);
    expect(r.report.filledHoles).toBe(0);
    expect(r.report.mergedVertices).toBe(2);
    expect(r.mesh.indices.length / 3).toBe(36);
  });
});
