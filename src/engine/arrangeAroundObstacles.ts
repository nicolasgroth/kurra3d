/**
 * @file src/engine/arrangeAroundObstacles.ts
 * @description «Distribuir en cama» cuando la cama ya tiene espacio ocupado por piezas que no se mueven (bloqueadas):
 * cada pieza, en el orden del empaquetado por estantes, va al hueco libre más cercano al centro de la cama que no pisa
 * lo ocupado ni lo ya puesto (con la misma separación). La que no cabe no recibe posición: se queda donde estaba.
 * Mismo buscador de huecos que el resto del producto (`findFreeSpot`). Función pura, en el marco local de la cama
 * (centrada en el origen).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { findFreeSpot, type BedSize, type FootprintXZ } from '../core/scene/freeSpot';

const EPS = 1e-6;

/** true si alguna caja pisa (en planta, con `gap` de separación) a alguna de lo ocupado. */
export function touchesAny(boxes: readonly FootprintXZ[], occupied: readonly FootprintXZ[], gap: number): boolean {
  return boxes.some((a) => occupied.some((b) =>
    a.minX < b.maxX + gap - EPS && a.maxX > b.minX - gap + EPS && a.minZ < b.maxZ + gap - EPS && a.maxZ > b.minZ - gap + EPS));
}

/**
 * Desplazamiento en planta [dx, dz] de cada caja para dejarla en un hueco libre de la cama, o null si no cabe. Las
 * cajas se colocan en el orden dado; cada una puesta pasa a contar como ocupada para las siguientes.
 */
export function packAroundObstacles(
  boxes: readonly FootprintXZ[], obstacles: readonly FootprintXZ[], bed: BedSize | null, gap: number,
): Array<[number, number] | null> {
  const occupied = [...obstacles];
  return boxes.map((b) => {
    const spot = findFreeSpot(occupied, [b.maxX - b.minX, b.maxZ - b.minZ], bed, gap);
    if (!spot.fits) return null;
    const dx = spot.x - (b.minX + b.maxX) / 2;
    const dz = spot.z - (b.minZ + b.maxZ) / 2;
    occupied.push({ minX: b.minX + dx, maxX: b.maxX + dx, minZ: b.minZ + dz, maxZ: b.maxZ + dz });
    return [dx, dz];
  });
}
