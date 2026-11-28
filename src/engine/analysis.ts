/**
 * @file src/engine/analysis.ts
 * @description Refinamiento/suavizado adaptativo y envolvente convexa (Convex Hull)
 * sobre el núcleo Manifold-3D en Kurra Studio.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import type { MeshData, SceneObject, Vec3 } from '../types/kura';
import {
  initManifoldEngine,
  manifoldToMeshData,
  meshDataToManifold,
} from './manifoldKernel';
import { EngineError } from './engineErrors';
import { refineMeshDetailed } from './refine';
import { applyTransformToMesh, normalizeMeshToBed } from './primitives';

/**
 * Extrae el centro-base mundial `[cx, minY, cz]` de una malla y normaliza sus
 * coordenadas locales a Y=0 centrado en XZ.
 */
function extractPositionAndNormalize(mesh: MeshData): {
  mesh: MeshData;
  position: Vec3;
} {
  const vertCount = Math.floor(mesh.positions.length / 3);
  if (vertCount === 0) {
    return { mesh, position: [0, 0, 0] };
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < vertCount; i++) {
    const x = mesh.positions[i * 3];
    const y = mesh.positions[i * 3 + 1];
    const z = mesh.positions[i * 3 + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (z > maxZ) maxZ = z;
  }

  return {
    mesh: normalizeMeshToBed(mesh),
    position: [(minX + maxX) * 0.5, minY, (minZ + maxZ) * 0.5],
  };
}

/** El informe de imprimibilidad vive en `printability.ts`; se reexporta por compatibilidad. */
export { analyzePrintability } from './printability';

/**
 * Refina y opcionalmente suaviza una malla sin deformar sus dimensiones exteriores
 * (API compatible: solo la malla). La longitud se interpreta en mm de mundo; ver
 * `refineMeshDetailed` para la longitud efectiva y los avisos tipados.
 *
 * @param obj Objeto de escena origen (opera sobre su malla local).
 * @param targetEdgeLengthMm Longitud objetivo de arista en milímetros de mundo.
 * @param smooth Si es true, suaviza conservando aristas vivas y caras planas (por defecto false).
 * @returns Malla refinada watertight normalizada a cama.
 */
export async function refineMesh(
  obj: SceneObject,
  targetEdgeLengthMm: number,
  smooth = false
): Promise<MeshData> {
  return (await refineMeshDetailed(obj, targetEdgeLengthMm, smooth)).mesh;
}

/**
 * Calcula la envolvente convexa (Convex Hull) 3D cerrada de uno o más objetos de escena
 * en sus posiciones y orientaciones mundiales actuales, devolviendo la malla centrada
 * en XZ sobre Y=0 junto con su posición mundial `[cx, minY, cz]`.
 *
 * @param objects Lista no vacía de objetos de escena a envolver.
 * @returns Malla hull watertight y su posición mundial.
 */
export async function computeConvexHull(
  objects: SceneObject[]
): Promise<{ mesh: MeshData; position: Vec3 }> {
  if (objects.length === 0) {
    throw new EngineError('HULL_NO_INPUT');
  }

  const wasm = await initManifoldEngine();
  const manifolds: Manifold[] = [];
  let hullManifold: Manifold | null = null;

  try {
    for (const obj of objects) {
      const worldMesh = applyTransformToMesh(
        obj.mesh,
        obj.position,
        obj.rotation,
        obj.scale
      );
      manifolds.push(meshDataToManifold(wasm, worldMesh, undefined, obj.color));
    }

    hullManifold = wasm.Manifold.hull(manifolds);
    if (hullManifold.isEmpty() || hullManifold.numTri() === 0) {
      throw new EngineError('MESH_EMPTY', { operation: 'convex_hull' });
    }

    const outMesh = manifoldToMeshData(hullManifold);
    return extractPositionAndNormalize(outMesh);
  } finally {
    for (const m of manifolds) {
      m.delete();
    }
    hullManifold?.delete();
  }
}
