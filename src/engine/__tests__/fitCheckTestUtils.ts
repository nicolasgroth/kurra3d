/**
 * @file src/engine/__tests__/fitCheckTestUtils.ts
 * @description Utilidades de las pruebas de «Comprobar encaje»: objeto desde un sólido Manifold, par de cubos (alineado
 * o girado) solapado una medida conocida, aplicar el consejo «separa» moviendo A, y comprobar–aplicar–volver a
 * comprobar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { Manifold } from 'manifold-3d';
import { expect } from 'vitest';
import type { SceneObject, Vec3 } from '../../types/kura';
import { internalDirectionOfUser, type AxisDirection } from '../../core/scene/displayAxes';
import { manifoldToMeshData } from '../manifoldKernel';
import { createPrimitiveMesh } from '../primitives';
import { runFitCheck } from '../fitCheck';
import type { FitCheckOptions } from '../fitCheck';
import { makeObject } from './geometryTestUtils';

/** Giro de 30° en dos ejes (XYZ, como la escena). */
export const TURN: Vec3 = [Math.PI / 6, Math.PI / 6, 0];

/** Objeto desde un sólido Manifold (que se libera). */
export function solidObject(id: string, m: Manifold, position: Vec3 = [0, 0, 0]): SceneObject {
  try {
    return makeObject(id, manifoldToMeshData(m), { name: id, position });
  } finally {
    m.delete();
  }
}

/** Desplazamiento interno de `local` girado por `rotation` (XYZ, como la escena). */
export function turned(local: Vec3, rotation: Vec3): Vec3 {
  const v = new THREE.Vector3(...local).applyEuler(new THREE.Euler(...rotation, 'XYZ'));
  return [v.x, v.y, v.z];
}

/** Dos cubos de `size` mm con el mismo giro, B corrido en su eje X propio `size − overlap` mm. */
export async function cubePair(size: number, overlapMm: number, rotation: Vec3 = [0, 0, 0]): Promise<[SceneObject, SceneObject]> {
  const mesh = await createPrimitiveMesh('box', { width: size, height: size, depth: size });
  return [
    makeObject('A', mesh, { name: 'A', rotation }),
    makeObject('B', mesh, { name: 'B', rotation, position: turned([size - overlapMm, 0, 0], rotation) }),
  ];
}

/** Mueve A (el primero) lo que dice el consejo «separa» (dirección del usuario). */
export function applySeparate<T extends SceneObject[]>(objects: T, params: Record<string, string | number>): T {
  const internal = internalDirectionOfUser(params.direction as AxisDirection);
  const k = 'xyz'.indexOf(internal[1]);
  const position = [...objects[0].position] as Vec3;
  position[k] += (internal[0] === '-' ? -1 : 1) * Number(params.distanceMm);
  return [{ ...objects[0], position }, ...objects.slice(1)] as T;
}

/** Comprueba, aplica «separa» y vuelve a comprobar: devuelve el consejo y el par movido. */
export async function separateAndRecheck(objects: SceneObject[], options?: FitCheckOptions) {
  const p = (await runFitCheck({ objects, options })).pairs[0];
  expect(p.status).toBe('interferes');
  expect(p.recommendation!.key).toBe('fitCheck.rec.separate');
  const params = p.recommendation!.params;
  const after = (await runFitCheck({ objects: applySeparate(objects, params), options })).pairs[0];
  return { before: p, direction: String(params.direction), distanceMm: Number(params.distanceMm), after };
}
