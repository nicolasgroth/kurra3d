/**
 * @file src/engine/io/meshBodyCache.ts
 * @description Cuenta de cuerpos recordada por malla para el hilo principal («Separar cuerpos» y la paleta). Las mallas
 * son inmutables (cada edición crea otra), así que la cuenta de una malla no caduca. Al importar se siembra con la
 * cuenta que ya hizo el Worker (`importAnalysis.ts`), y la pantalla no vuelve a recorrer la malla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { countMeshBodies } from './meshBodies';

type MeshLike = Pick<MeshData, 'positions' | 'indices'>;

const bodyCountCache = new WeakMap<object, number | null>();

/** `countMeshBodies` recordado por malla. */
export function cachedMeshBodies(mesh: MeshLike): number | null {
  if (bodyCountCache.has(mesh)) return bodyCountCache.get(mesh) ?? null;
  const count = countMeshBodies(mesh);
  bodyCountCache.set(mesh, count);
  return count;
}

/** La cuenta ya guardada para la malla, sin contar (undefined si no se ha contado). */
export function peekMeshBodies(mesh: MeshLike): number | null | undefined {
  return bodyCountCache.has(mesh) ? (bodyCountCache.get(mesh) ?? null) : undefined;
}

/**
 * Guarda una cuenta ya hecha para la malla (la del Worker de importación). Solo vale para la misma topología:
 * la malla puede estar trasladada, no editada.
 */
export function primeMeshBodies(mesh: MeshLike, count: number): void {
  bodyCountCache.set(mesh, count);
}
