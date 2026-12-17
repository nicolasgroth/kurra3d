/**
 * @file src/core/scene/meshBox.ts
 * @description Cajas envolventes de mallas de escena sin recorrer los vértices en cada consulta. La caja local se
 * guarda por arreglo de posiciones (las mallas son inmutables: cada edición crea otro arreglo). Dos semánticas en
 * mundo, que no se unifican: `placedBox` (caja local transformada por la matriz de la pieza, conservadora con giro)
 * y `exactWorldBounds` (caja exacta de los vértices transformados; con giro recorre los vértices y recuerda el
 * último resultado por giro y escala, así mover la pieza no lo repite).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { MeshData, SceneObject, Vec3 } from '../../types/kura';

/** Caja local de una malla (solo lectura: es la guardada en la caché). */
export interface LocalBox {
  readonly min: Readonly<Vec3>;
  readonly max: Readonly<Vec3>;
}

/** Caja en mundo con el formato de `computeWorldBounds`. */
export interface WorldBounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

type Placed = Pick<SceneObject, 'position' | 'rotation' | 'scale'> & { mesh: Pick<MeshData, 'positions'> };

const localBoxCache = new WeakMap<Float32Array, LocalBox | null>();

/**
 * Caja local de la malla, calculada una vez por arreglo de posiciones; null sin vértices. Las coordenadas no finitas
 * (NaN) se ignoran, como hacían `selectionBounds` y `computeWorldBounds`; otros recorridos previos (`worldBox`,
 * `freeSpot`, `centerOnBed`, etc., con `Box3.setFromArray`) las propagaban. Sin efecto práctico: la importación
 * rechaza coordenadas no finitas.
 */
export function meshLocalBox(positions: Float32Array): LocalBox | null {
  const cached = localBoxCache.get(positions);
  if (cached !== undefined) return cached;
  let box: LocalBox | null = null;
  if (positions.length >= 3) {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i + 2 < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    box = Object.freeze({
      min: Object.freeze([minX, minY, minZ]) as Readonly<Vec3>,
      max: Object.freeze([maxX, maxY, maxZ]) as Readonly<Vec3>,
    });
  }
  localBoxCache.set(positions, box);
  return box;
}

/** Copia la caja local en `target` (mutable) y lo devuelve; null (y `target` vacío) si la malla no tiene vértices. */
export function meshLocalBox3(positions: Float32Array, target: THREE.Box3): THREE.Box3 | null {
  const box = meshLocalBox(positions);
  if (!box) {
    target.makeEmpty();
    return null;
  }
  target.min.set(box.min[0], box.min[1], box.min[2]);
  target.max.set(box.max[0], box.max[1], box.max[2]);
  return target;
}

/** Matriz de colocación de una pieza: escala, giro (Euler XYZ) y posición. */
export function placementMatrix(position: Readonly<Vec3>, rotation: Readonly<Vec3>, scale: Readonly<Vec3>, target = new THREE.Matrix4()): THREE.Matrix4 {
  return target.compose(
    new THREE.Vector3(position[0], position[1], position[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2], 'XYZ')),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
}

/**
 * Caja local transformada por la matriz de la pieza (las 8 esquinas; conservadora con giro). Siempre un `Box3`
 * nuevo; null si la malla no tiene vértices.
 */
export function placedBox(obj: Placed): THREE.Box3 | null {
  const box = meshLocalBox3(obj.mesh.positions, new THREE.Box3());
  if (!box) return null;
  return box.applyMatrix4(placementMatrix(obj.position, obj.rotation, obj.scale));
}

/** Último resultado girado de cada arreglo (sin la posición, que se suma al final). */
interface RotatedEntry {
  rotation: Vec3;
  scale: Vec3;
  min: Vec3;
  max: Vec3;
}

const rotatedCache = new WeakMap<Float32Array, RotatedEntry>();

const sameVec = (a: Readonly<Vec3>, b: Readonly<Vec3>) => Object.is(a[0], b[0]) && Object.is(a[1], b[1]) && Object.is(a[2], b[2]);

/** Mín/máx de los vértices escalados y girados (sin posición), recordado para el último giro y escala. */
function rotatedExtent(positions: Float32Array, rotation: Readonly<Vec3>, scale: Readonly<Vec3>): RotatedEntry {
  const cached = rotatedCache.get(positions);
  if (cached && sameVec(cached.rotation, rotation) && sameVec(cached.scale, scale)) return cached;
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2], 'XYZ'));
  const v = new THREE.Vector3();
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    v.set(positions[i] * scale[0], positions[i + 1] * scale[1], positions[i + 2] * scale[2]);
    v.applyQuaternion(quat);
    if (v.x < minX) minX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.x > maxX) maxX = v.x;
    if (v.y > maxY) maxY = v.y;
    if (v.z > maxZ) maxZ = v.z;
  }
  const entry: RotatedEntry = {
    rotation: [rotation[0], rotation[1], rotation[2]],
    scale: [scale[0], scale[1], scale[2]],
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  };
  rotatedCache.set(positions, entry);
  return entry;
}

/**
 * Caja exacta en mundo de los vértices con escala, giro (Euler XYZ) y posición. Sin giro sale de la caja local por
 * la escala (con escala negativa se cruzan mín y máx); con giro, del último recorrido para ese giro y escala. La
 * posición se suma al final: sumar es monótono, así el resultado es idéntico al recorrido completo. Siempre un objeto
 * nuevo (quien lo usa puede mutarlo); ceros si la malla no tiene vértices.
 */
export function exactWorldBounds(obj: Placed): WorldBounds {
  const pos = obj.mesh.positions;
  if (pos.length < 3) return { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
  const { position: p, rotation: r, scale: s } = obj;
  let min: Readonly<Vec3>;
  let max: Readonly<Vec3>;
  if (r[0] === 0 && r[1] === 0 && r[2] === 0) {
    const local = meshLocalBox(pos)!;
    const lo: Vec3 = [0, 0, 0];
    const hi: Vec3 = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const a = local.min[k] * s[k];
      const b = local.max[k] * s[k];
      lo[k] = s[k] < 0 ? b : a;
      hi[k] = s[k] < 0 ? a : b;
    }
    min = lo;
    max = hi;
  } else {
    ({ min, max } = rotatedExtent(pos, r, s));
  }
  return {
    minX: min[0] + p[0],
    minY: min[1] + p[1],
    minZ: min[2] + p[2],
    maxX: max[0] + p[0],
    maxY: max[1] + p[1],
    maxZ: max[2] + p[2],
  };
}
