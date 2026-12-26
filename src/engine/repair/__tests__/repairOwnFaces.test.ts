/**
 * @file src/engine/repair/__tests__/repairOwnFaces.test.ts
 * @description Las caras duplicadas o degeneradas que informa Reparar son las que ya traía la malla: no cuenta las tapas que puso
 * el propio Reparar y después quitó. Es solo cuenta: la malla reparada es la misma.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { boxesMesh } from '../../__tests__/repairFixtures';
import { repairMeshData } from '../index';

/** Cubo de 100 mm con triángulos de más; `extra` da sus vértices (mm) de a tres puntos. */
function cubeWith(extra: number[][]): MeshData {
  const c = boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]);
  const flat = extra.flat();
  const n = c.positions.length / 3;
  const positions = Float32Array.from([...c.positions, ...flat]);
  return {
    positions, normals: new Float32Array(positions.length),
    indices: Uint32Array.from([...c.indices, ...Array.from({ length: flat.length / 3 }, (_, i) => n + i)]),
  };
}

const LOOSE = [[200, 0, 0, 220, 0, 0, 200, 20, 0], [300, 0, 0, 320, 0, 0, 300, 20, 0]];

describe('Reparar: caras quitadas que ya traía la malla', () => {
  it('cubo con 2 triángulos sueltos: 2 caras, no 4', () => {
    const { mesh, report } = repairMeshData(cubeWith(LOOSE));
    expect(report.removedDuplicate + report.removedDegenerate).toBe(2);
    // La malla es la del cubo limpio, vértice por vértice.
    const clean = cubeWith([]);
    const corners = (m: MeshData) => Array.from(m.indices, (i) => Array.from(m.positions.slice(i * 3, i * 3 + 3)).join(' '));
    expect(corners(mesh)).toEqual(corners(clean));
    expect(report.after.closed).toBe(true);
    expect(report.changed).toBe(true);
  });

  it('una cara repetida y una sin área de la original se siguen contando', () => {
    const c = boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]);
    const copy = Array.from(c.indices.slice(0, 3)).flatMap((v) => Array.from(c.positions.slice(v * 3, v * 3 + 3)));
    const { report } = repairMeshData(cubeWith([copy, [0, 0, 0, 0, 0, 0, 10, 0, 0]]));
    expect(report.removedDuplicate).toBe(1);
    expect(report.removedDegenerate).toBe(1);
    expect(report.removedLoose).toBe(0);
  });

  it('un triángulo suelto y una cara pegada a su reverso no son copias: van como caras sin volumen', () => {
    expect(repairMeshData(cubeWith(LOOSE)).report).toMatchObject({ removedDuplicate: 2, removedLoose: 2 });
    const [a, b, c] = [0, 3, 6].map((i) => LOOSE[0].slice(i, i + 3));
    const { report } = repairMeshData(cubeWith([[...a, ...b, ...c], [...a, ...c, ...b]]));
    expect(report).toMatchObject({ removedDuplicate: 2, removedLoose: 2, removedDegenerate: 0, filledHoles: 0 });
  });
});

/** Vértices de una rejilla de 3 × 2 × 2 puntos cada 10 mm. */
const GRID = Float32Array.from([0, 1, 2].flatMap((x) => [0, 1].flatMap((y) => [0, 1].flatMap((z) => [x * 10, y * 10, z * 10]))));
/** Las ocho esquinas de un cubo de 10 mm y su centro. */
const CORNERS = Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10, 10, 10, 0, 10, 0, 10, 0, 10, 10, 10, 10, 10, 5, 5, 5]);

describe('Reparar: caras sobrantes sin contar las tapas propias', () => {
  // Mallas muy dañadas y sin aristas de más de dos caras: tapar un agujero las crea, y Reparar quita tapas suyas. Antes
  // informaba `before` caras sobrantes.
  it.each([
    { positions: GRID, faces: [8, 11, 0, 4, 5, 10, 8, 0, 2, 2, 6, 0, 0, 4, 11], before: 2, dropped: 0 },
    { positions: CORNERS, faces: [8, 7, 5, 1, 5, 6, 0, 6, 3, 3, 6, 5, 6, 8, 7, 3, 0, 2], before: 4, dropped: 0 },
    { positions: CORNERS, faces: [3, 8, 0, 8, 0, 6, 2, 4, 5, 8, 4, 5, 0, 2, 6, 2, 3, 4, 4, 8, 1, 5, 0, 2, 6, 4, 7, 2, 1, 7, 2, 3, 1], before: 2, dropped: 1 },
  ])('de $before informadas, $dropped eran de la malla', ({ positions, faces, dropped }) => {
    const { report } = repairMeshData({ positions, indices: Uint32Array.from(faces), normals: new Float32Array(positions.length) });
    expect(report.before.nonManifoldEdges).toBe(0);
    expect(report.droppedFaces).toBe(dropped);
    expect(report.changed).toBe(true);
  });
});
