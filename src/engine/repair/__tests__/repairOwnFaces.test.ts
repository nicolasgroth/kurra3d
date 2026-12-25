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
  });
});
