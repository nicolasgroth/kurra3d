/**
 * @file mcp-server/src/headlessPlacement.ts
 * @description Colocación en espacio libre del MCP headless: las piezas nuevas (primitiva, texto,
 * rosca, SVG, molde) van al primer hueco libre de la cama sin solapar las cajas envolventes de la
 * escena, salvo `placement: 'origin'` o una posición explícita.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { placeInFreeSpot, type BedSize } from '../../src/core/scene/freeSpot';
import type { MeshData, SceneObject, Vec3 } from '../../src/types/kura';

/** `free` (por defecto): primer hueco libre de la cama; `origin`: centro de la escena. */
export type HeadlessPlacement = 'free' | 'origin';

/**
 * Función de colocación para las operaciones de creación: `undefined` (origen) si se pide
 * `origin`; si no, la posición en el primer hueco libre frente a `scene`.
 */
export function freePlacer(
  scene: readonly SceneObject[],
  bed: BedSize,
  placement: HeadlessPlacement = 'free',
  rotation?: Vec3,
  scale?: Vec3,
): ((mesh: MeshData) => Vec3) | undefined {
  if (placement === 'origin') return undefined;
  return (mesh) => placeInFreeSpot(scene, mesh, rotation, scale, bed).position;
}
