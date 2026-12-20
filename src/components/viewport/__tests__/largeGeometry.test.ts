/**
 * @file src/components/viewport/__tests__/largeGeometry.test.ts
 * @description Verifica los buffers y límites de malla, el orden de caras y la pintura del visor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildViewportGeometry } from '../creasedGeometry';
import { PAINT_BVH_OPTIONS } from '../paintPointer';
import { MeshBVH } from 'three-mesh-bvh';

// Un límite pequeño activa el mismo camino sin fabricar millones de triángulos.
vi.mock('../../../utils/creasedNormals', async original => ({
  ...await original<typeof import('../../../utils/creasedNormals')>(), MAX_CREASED_TRIANGLES: 1,
}));

const fixture = () => ({
  positions: new Float32Array([-5, 2, 0, 3, 2, 0, 3, 7, 0, -5, 7, 0]),
  indices: new Uint32Array([0, 1, 2, 2, 3, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
});

describe('Visor de mallas grandes', () => {
  it('reutiliza los buffers, conserva el contorno y mantiene el orden de caras al pintar', () => {
    const mesh = fixture();
    const original = mesh.indices.slice();
    const g = buildViewportGeometry(mesh);
    expect(g.getAttribute('position').array).toBe(mesh.positions);
    expect(g.getAttribute('normal').array).toBe(mesh.normals);
    expect(g.index?.array).toBe(mesh.indices);
    expect(g.boundingBox?.min.toArray()).toEqual([-5, 2, 0]);
    expect(g.boundingBox?.max.toArray()).toEqual([3, 7, 0]);
    expect(g.boundingSphere?.center.toArray()).toEqual([-1, 4.5, 0]);
    expect(g.boundingSphere!.radius).toBeCloseTo(Math.hypot(4, 2.5));
    new MeshBVH(g, PAINT_BVH_OPTIONS);
    g.dispose();
    expect(mesh.indices).toEqual(original);
    expect(mesh.positions).toEqual(fixture().positions);
  });

  it('calcula normales ausentes y separa el color por cara al pintar', () => {
    const { positions, indices } = fixture();
    const raw = buildViewportGeometry({ positions, indices });
    expect(raw.getAttribute('normal').count).toBe(4);
    const painted = buildViewportGeometry({ positions, indices, faceColors: ['#abcdef', '#101112'] }, '#ffffff');
    expect(painted.index).toBeNull();
    expect(painted.getAttribute('color').count).toBe(6);
    expect(painted.getAttribute('position').array).not.toBe(positions);
    raw.dispose();
    painted.dispose();
  });
});
