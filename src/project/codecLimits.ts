/**
 * @file src/project/codecLimits.ts
 * @description Topes compartidos por el códec `.kura` y el borrador de recuperación (defensa en profundidad: un
 * archivo o un borrador dañado no puede pedir trabajo sin cota): objetos por escena, pasos de historial, mallas y
 * geometría por malla y total. Los topes de geometría salen del de importación (`MODEL_IO_LIMITS.maxTriangles`): todo
 * lo que la app deja importar y dividir se puede guardar y reabrir.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { MODEL_IO_LIMITS } from '../engine/operationLimits';
import { FILE_HISTORY_MAX_STEPS } from './historyBudget';
import { check, limit } from './projectSchema';

/** Pasos de historial (pasado + futuro). */
export const MAX_HISTORY = FILE_HISTORY_MAX_STEPS;
export const MAX_OBJECTS = 10000;
export const MAX_MESHES = 20000;
/** Manifiesto (JSON de objetos, instantáneas y ajustes) de un `.kura`. */
export const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
/**
 * Triángulos de una malla: el doble de lo que se puede importar, porque una pieza de la malla más grande suma las tapas
 * del corte y los conectores (antes era 1 millón y una malla importada de 1,2 millones no se podía guardar).
 */
export const MAX_TRIANGLES_PER_MESH = 2 * MODEL_IO_LIMITS.maxTriangles;
/** Vértices de una malla: tres por triángulo (malla sin soldar). */
export const MAX_VERTICES_PER_MESH = 3 * MAX_TRIANGLES_PER_MESH;
/**
 * Geometría total que se valida en una lectura (cuenta cada referencia, aunque repita bloque): la escena dividida más el
 * paso de historial que el archivo conserva siempre (la malla original), cada uno de hasta el doble de lo importable.
 */
export const MAX_TOTAL_TRIANGLES = 4 * MODEL_IO_LIMITS.maxTriangles;
export const MAX_TOTAL_VERTICES = 3 * MAX_TOTAL_TRIANGLES;

export interface PerMeshLimits { triangles: number; vertices: number }

/**
 * Presupuesto de geometría de una lectura: valida cada malla (tope por malla e índices en rango) y acumula el
 * total. Acota el trabajo aunque un manifiesto chico referencie muchas veces el mismo bloque grande.
 */
export function geometryBudget(perMesh: PerMeshLimits = { triangles: MAX_TRIANGLES_PER_MESH, vertices: MAX_VERTICES_PER_MESH }) {
  let vertices = 0;
  let triangles = 0;
  return (positions: Float32Array, indices: Uint32Array) => {
    const n = positions.length / 3, t = indices.length / 3;
    check(Number.isInteger(n) && Number.isInteger(t));
    limit(n <= perMesh.vertices && t <= perMesh.triangles);
    vertices += n;
    triangles += t;
    limit(vertices <= MAX_TOTAL_VERTICES && triangles <= MAX_TOTAL_TRIANGLES);
    for (const vertex of indices) check(vertex < n);
  };
}
