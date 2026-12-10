/**
 * @file src/core/scene/__tests__/pieceBoxes.ts
 * @description Cajas de prueba para los bloques de pieza (lote fix/repartir-partes-juntas): `box` arma un sólido con
 * malla de caja apoyada en Y=0 y `piece` una pieza de dos partes (base 30×10×30 y logo 10×4×10 encima, corrido en
 * [7, 9, -3]) con el mismo vínculo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject, Vec3 } from '../../../types/kura';

function boxMesh(w: number, h: number, d: number) {
  const x = w / 2, z = d / 2;
  const positions = new Float32Array([-x, 0, -z, x, 0, -z, x, 0, z, -x, 0, z, -x, h, -z, x, h, -z, x, h, z, -x, h, z]);
  return { positions, indices: new Uint32Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]) };
}

export function box(id: string, size: [number, number, number], position: Vec3 = [0, 0, 0], extra: Partial<SceneObject> = {}): SceneObject {
  return {
    id, name: id, source: 'imported', position, rotation: [0, 0, 0], scale: [1, 1, 1], color: '#ffffff', role: 'solid', visible: true, locked: false,
    mesh: boxMesh(...size), stats: { triangles: 12, vertices: 8, isManifold: true, volumeMm3: size[0] * size[1] * size[2], dimensionsMm: size },
    ...extra,
  } as unknown as SceneObject;
}

/** Pieza de dos partes: base 30×10×30 y logo 10×4×10 encima, corrido hacia +X; ambas con `ref`. */
export function piece(ref: string, at: [number, number], extraBase: Partial<SceneObject> = {}, extraLogo: Partial<SceneObject> = {}) {
  return [
    box(`${ref}-base`, [30, 10, 30], [at[0], 0, at[1]], { pieceRef: ref, ...extraBase }),
    box(`${ref}-logo`, [10, 4, 10], [at[0] + 7, 9, at[1] - 3], { pieceRef: ref, color: '#ffff00', ...extraLogo }),
  ];
}
