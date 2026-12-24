/**
 * @file src/store/repairLeftOpen.ts
 * @description Mallas que «Reparar malla», con sus valores de siempre, ya probó y no pudo cerrar. Una reparación que falla
 * deja la malla como estaba, así que repetirla da lo mismo: quien la ofrece lo consulta aquí para decir que no se pudo en
 * vez de volver a proponerla. Se recuerda por malla (no por pieza): si la malla cambia por otra vía, se puede intentar de nuevo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isEngineError } from '../engine/engineErrors';
import type { MeshRepairOptions } from '../engine/repair';
import type { MeshData } from '../types/kura';

const leftOpen = new WeakSet<MeshData>();

/**
 * Anota la malla si `error` es el de una reparación que no logró cerrarla (cancelar u otro fallo no cuenta). Con opciones
 * propias (un comando con `maxHoleMm`, por ejemplo) no se anota: el botón, que usa los valores de siempre, todavía puede.
 */
export function noteRepairFailure(mesh: MeshData, error: unknown, options?: MeshRepairOptions): void {
  if (Object.values(options ?? {}).some((value) => value !== undefined)) return;
  if (isRepairFailure(error)) leftOpen.add(mesh);
}

/** El error es el de una reparación que no logró cerrar la malla. */
export const isRepairFailure = (error: unknown): boolean =>
  isEngineError(error) && (error.code === 'MESH_REPAIR_FAILED' || error.code === 'MESH_REPAIR_EMPTY');

/** `true` si ya se intentó reparar esta malla y quedó abierta. */
export const repairLeftOpen = (mesh: MeshData | undefined): boolean => mesh !== undefined && leftOpen.has(mesh);
