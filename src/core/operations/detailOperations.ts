/**
 * @file src/core/operations/detailOperations.ts
 * @description Operación pura «Detallar» (`docs/diseno/DETALLAR.md`): aplica la escala del objeto a su malla (el motor
 * mide tolerancia, ángulo y desvío en mm reales), llama a `detailMesh`, deshace la escala sobre el resultado y devuelve
 * el informe del motor con un `SceneChange` de un solo parche (un paso de deshacer). Los colores por cara los conserva el
 * motor. Si no se aplica (nada que detallar, inflado o topología), el cambio va vacío. No toca la escena: quien llama
 * aplica el cambio (la app con `runSceneWrite`, el servidor sin app con su `apply`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { detailMesh, type DetailOptions, type DetailReport } from '../../engine/detail';
import type { MeshData, SceneObject, Vec3 } from '../../types/kura';
import { change, meshPatch, type OperationContext, type SceneChange } from './operationTypes';

/** Opciones serializables de la tarea (la señal y el avance los pone quien la corre). */
export type DetailTaskOptions = Omit<DetailOptions, 'signal' | 'onProgress'>;

/** Multiplica (o divide) las posiciones por la escala por eje. Las normales no valen tras escalar: no se copian. */
function withScale(mesh: MeshData, scale: Readonly<Vec3>, divide: boolean): MeshData {
  const positions = mesh.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) positions[i + k] = divide ? positions[i + k] / scale[k] : positions[i + k] * scale[k];
  }
  return { positions, indices: mesh.indices, ...(mesh.faceColors ? { faceColors: mesh.faceColors } : {}) };
}

const isIdentity = (s: Readonly<Vec3>) => s[0] === 1 && s[1] === 1 && s[2] === 1;

/**
 * Detalla la malla de `obj` en mm reales (su escala aplicada; la escala es siempre positiva, ver `TRANSFORM_RANGES`).
 * El informe va en esas medidas, a lo largo de los ejes propios del objeto. Avance con `ctx.onProgress`.
 */
export async function detailObject(
  ctx: OperationContext,
  obj: SceneObject,
  options: DetailTaskOptions = {},
): Promise<{ report: DetailReport; change: SceneChange }> {
  const scale = obj.scale;
  const input = isIdentity(scale) ? obj.mesh : withScale(obj.mesh, scale, false);
  const result = await detailMesh(input, { ...options, onProgress: ctx.onProgress });
  if (!result.report.applied) return { report: result.report, change: change({}) };
  const local = isIdentity(scale) ? result.mesh : withScale(result.mesh, scale, true);
  return { report: result.report, change: change({ patches: [{ id: obj.id, patch: meshPatch(ctx, obj, local) }] }) };
}
