/**
 * @file src/core/scene/attachPiece.ts
 * @description Piezas que se agregan "a un objeto": posición de un macho negativo (agujero roscado o
 * cualquier generador en modo negativo) centrado en la cara superior del objeto y entrando hacia abajo,
 * y agrupado de la pieza con su objeto (si el objeto ya está en un grupo, la pieza entra en él; si no,
 * se crea un grupo con el nombre del objeto). Lo usan el menú "agregar pieza" y los generadores.
 * Convención visible: Z altura (interno Y-arriba).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { MeshData, SceneObject, Vec3 } from '../../types/kura';
import type { SceneGroup } from '../../types/kura';
import { groupSelection, type GroupScene } from './groups';
import { computeLocalMeshCenter, computeObjectWorldCenter, makeId } from './sceneObjects';
import { rayHits } from '../addons/meshRays';
import { exactWorldBounds, meshLocalBox, placementMatrix } from './meshBox';

/** Cuánto asoma (mm) el macho negativo sobre la cara superior: así el hueco abre la cara. */
export const NEGATIVE_PROTRUDE_MM = 0.5;

/** Puntos del borde del agujero en que se busca la superficie: con M30 y 60° de inclinación el error es de 0,3 mm. */
const RIM_SAMPLES = 256;

/**
 * Altura (Y) desde la que baja un agujero vertical de radio `reach` centrado en `x`, `z`. Con la pieza derecha es el tope
 * de su caja. Inclinada, ese tope puede ser una esquina lejos del centro: es lo más alto de su superficie bajo el agujero.
 * Sale de la malla colocada, no de `stats`: la app lo guarda sin la escala ni el giro y el modo sin interfaz, con ellos.
 */
function drillTop(target: SceneObject, x: number, z: number, reach: number): number {
  const { maxY } = exactWorldBounds(target);
  if (Math.abs(target.rotation[0]) < 1e-9 && Math.abs(target.rotation[2]) < 1e-9) return maxY;
  const toWorld = placementMatrix(target.position, target.rotation, target.scale);
  const toLocal = toWorld.clone().invert();
  const local = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz).applyMatrix4(toLocal);
  const from = maxY + 1;
  let top = -Infinity;
  // Lo más alto está en el borde, salvo que una punta de la pieza quede dentro del agujero.
  const p = target.mesh.positions;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 3) {
    v.fromArray(p, i).applyMatrix4(toWorld);
    if (Math.hypot(v.x - x, v.z - z) <= reach) top = Math.max(top, v.y);
  }
  for (let k = 0; k < RIM_SAMPLES; k++) {
    const angle = (2 * Math.PI * k) / RIM_SAMPLES;
    const [px, pz] = [x + reach * Math.cos(angle), z + reach * Math.sin(angle)];
    const origin = local(px, from, pz);
    // Sin normalizar: así la distancia que devuelve `rayHits` está en mm de la escena aunque haya escala.
    const down = local(px, from - 1, pz).sub(origin);
    const [first] = rayHits(target.mesh, origin.toArray(), down.toArray());
    if (first !== undefined) top = Math.max(top, from - first);
  }
  return Number.isFinite(top) ? top : maxY;
}

/**
 * Posición de `mesh` (apoyada en Y = 0 local) para que quede centrada en la cara superior de `target`
 * (o en su superficie, si está inclinada: `drillTop`) y entre hacia abajo: su tope asoma `NEGATIVE_PROTRUDE_MM`.
 */
export function negativeOnTopFace(target: SceneObject, mesh: MeshData, protrudeMm = NEGATIVE_PROTRUDE_MM): Vec3 {
  const center = computeObjectWorldCenter(target);
  const local = computeLocalMeshCenter(mesh);
  const box = meshLocalBox(mesh.positions);
  const top = drillTop(target, center[0], center[2], box ? (box.max[0] - box.min[0]) / 2 : 0);
  let maxY = -Infinity, minY = Infinity;
  for (let i = 1; i < mesh.positions.length; i += 3) {
    maxY = Math.max(maxY, mesh.positions[i]);
    minY = Math.min(minY, mesh.positions[i]);
  }
  const height = Number.isFinite(maxY) ? maxY - minY : 0;
  return [center[0] - local[0], Math.max(0, top + protrudeMm - height) - minY, center[2] - local[2]];
}

/**
 * Agrega `piece` a la escena agrupada con `targetId`; `grouped` dice si quedó en un grupo y `createdGroupId` si esta
 * llamada creó el grupo (el objeto no tenía uno): quien lo necesite puede disolverlo si después queda con un miembro.
 */
export function attachToTarget(
  scene: GroupScene, piece: SceneObject, targetId: string,
): { objects: SceneObject[]; groups: SceneGroup[]; grouped: boolean; createdGroupId?: string } {
  const target = scene.objects.find((o) => o.id === targetId);
  let objects = [...scene.objects, piece];
  if (target?.groupRef) {
    objects = objects.map((o) => (o.id === piece.id ? { ...o, groupRef: target.groupRef } : o));
    return { objects, groups: scene.groups, grouped: true };
  }
  if (target) {
    const createdGroupId = makeId('grp');
    const next = groupSelection({ objects, groups: scene.groups }, [target.id, piece.id], { id: createdGroupId, name: target.name });
    if (next) return { objects: next.objects, groups: next.groups, grouped: true, createdGroupId };
  }
  return { objects, groups: scene.groups, grouped: false };
}
