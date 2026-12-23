/**
 * @file src/core/scene/boxOutOfView.ts
 * @description Dice si una caja no toca el área libre del visor (la que no tapan las barras). Una pieza vista a medias
 * cuenta como a la vista. Función pura sobre la matriz de vista y proyección.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { FrameBox, ViewInsets } from './cameraFraming';

const corner = new THREE.Vector4();

/**
 * true si las 8 esquinas quedan del mismo lado de afuera de alguno de los planos del área libre (espacio de recorte,
 * así también valen las esquinas detrás de la cámara). `insets` son fracciones del lienzo, como las de
 * `measureViewportInsets`.
 */
export function isBoxOutOfView(box: FrameBox, viewProjection: THREE.Matrix4, insets: ViewInsets): boolean {
  const minX = -1 + 2 * insets.left;
  const maxX = 1 - 2 * insets.right;
  const minY = -1 + 2 * insets.bottom;
  const maxY = 1 - 2 * insets.top;
  // Un bit por plano; sobrevive solo el que deja afuera a todas las esquinas.
  let outside = 0b111111;
  for (let i = 0; i < 8 && outside; i += 1) {
    corner.set(i & 1 ? box.max[0] : box.min[0], i & 2 ? box.max[1] : box.min[1], i & 4 ? box.max[2] : box.min[2], 1)
      .applyMatrix4(viewProjection);
    const { x, y, z, w } = corner;
    outside &= (x < minX * w ? 1 : 0) | (x > maxX * w ? 2 : 0) | (y < minY * w ? 4 : 0) | (y > maxY * w ? 8 : 0)
      | (z < -w ? 16 : 0) | (z > w ? 32 : 0);
  }
  return outside !== 0;
}
