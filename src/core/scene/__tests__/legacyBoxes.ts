/**
 * @file src/core/scene/__tests__/legacyBoxes.ts
 * @description Copia, para las pruebas, de cómo se calculaban las cajas antes de guardarlas por malla (`main` del
 * 17-dic-2026): `worldBox` de `overlap.ts`, `computeWorldBounds` de `viewportHelpers.ts` y la caja local con
 * `Box3.setFromArray`. Recorren todos los vértices en cada llamada; sirven de referencia («el cálculo completo»).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { Vec3 } from '../../../types/kura';

export interface BoxedLike {
  mesh: { positions: Float32Array };
  position: Readonly<Vec3>;
  rotation: Readonly<Vec3>;
  scale: Readonly<Vec3>;
}

/** `worldBox` de antes: caja local transformada por la matriz de la pieza. */
export function legacyWorldBox(obj: BoxedLike): THREE.Box3 | null {
  if (obj.mesh.positions.length < 3) return null;
  const box = new THREE.Box3().setFromArray(obj.mesh.positions);
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...obj.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(obj.rotation[0], obj.rotation[1], obj.rotation[2], 'XYZ')),
    new THREE.Vector3(...obj.scale),
  );
  return box.applyMatrix4(matrix);
}

/** `computeWorldBounds` de antes: caja exacta recorriendo cada vértice transformado. */
export function legacyWorldBounds(obj: BoxedLike) {
  const pos = obj.mesh.positions;
  if (pos.length < 3) return { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(obj.rotation[0], obj.rotation[1], obj.rotation[2], 'XYZ'));
  const v = new THREE.Vector3();
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    v.set(pos[i] * obj.scale[0], pos[i + 1] * obj.scale[1], pos[i + 2] * obj.scale[2]);
    v.applyQuaternion(quat);
    const wx = v.x + obj.position[0], wy = v.y + obj.position[1], wz = v.z + obj.position[2];
    if (wx < minX) minX = wx;
    if (wy < minY) minY = wy;
    if (wz < minZ) minZ = wz;
    if (wx > maxX) maxX = wx;
    if (wy > maxY) maxY = wy;
    if (wz > maxZ) maxZ = wz;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/** Caja local de antes (sin caché). */
export function legacyLocalBox3(positions: Float32Array, target: THREE.Box3): THREE.Box3 | null {
  if (positions.length < 3) {
    target.makeEmpty();
    return null;
  }
  return target.setFromArray(positions);
}

/** Caja local de antes como mín/máx (sin caché). */
export function legacyLocalBox(positions: Float32Array): { min: Vec3; max: Vec3 } | null {
  const box = legacyLocalBox3(positions, new THREE.Box3());
  return box ? { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] } : null;
}

const TOL = 1e-6;

/** Diferencia máxima entre la caja guardada y la del cálculo completo (ambas semánticas). */
export function boxDrift(obj: BoxedLike, placed: THREE.Box3 | null, exact: ReturnType<typeof legacyWorldBounds>): number {
  const old = legacyWorldBox(obj);
  if (!old || !placed) return old === placed ? 0 : Infinity;
  const a = [placed.min.x, placed.min.y, placed.min.z, placed.max.x, placed.max.y, placed.max.z];
  const b = [old.min.x, old.min.y, old.min.z, old.max.x, old.max.y, old.max.z];
  const e = legacyWorldBounds(obj);
  const c = [exact.minX, exact.minY, exact.minZ, exact.maxX, exact.maxY, exact.maxZ];
  const d = [e.minX, e.minY, e.minZ, e.maxX, e.maxY, e.maxZ];
  return Math.max(...a.map((v, i) => Math.abs(v - b[i])), ...c.map((v, i) => Math.abs(v - d[i])));
}

export const BOX_TOLERANCE_MM = TOL;
