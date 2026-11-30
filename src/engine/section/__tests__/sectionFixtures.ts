/**
 * @file src/engine/section/__tests__/sectionFixtures.ts
 * @description Mallas de prueba de la Vista de corte: cubo, cubo ahuecado (cavidad cerrada con pared), esfera,
 * cilindro y una caja abierta (sin tapa), en mm y ejes internos (Y arriba). Salen de las geometrías de three sin
 * soldar (las aristas repiten vértices), así que también prueban que el corte suelde por posición.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { MeshData } from '../../../types/kura';

function fromGeometry(geometry: THREE.BufferGeometry): MeshData {
  const positions = new Float32Array(geometry.getAttribute('position').array);
  const index = geometry.getIndex();
  const indices = index
    ? new Uint32Array(index.array)
    : Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
  geometry.dispose();
  return { positions, indices };
}

/** Une mallas; `flip` invierte el sentido de los triángulos de la segunda (cavidad). */
function merge(a: MeshData, b: MeshData, flip = false): MeshData {
  const positions = new Float32Array(a.positions.length + b.positions.length);
  positions.set(a.positions, 0);
  positions.set(b.positions, a.positions.length);
  const offset = a.positions.length / 3;
  const indices = new Uint32Array(a.indices.length + b.indices.length);
  indices.set(a.indices, 0);
  for (let i = 0; i < b.indices.length; i += 3) {
    const [x, y, z] = [b.indices[i], b.indices[i + 1], b.indices[i + 2]];
    indices[a.indices.length + i] = x + offset;
    indices[a.indices.length + i + 1] = (flip ? z : y) + offset;
    indices[a.indices.length + i + 2] = (flip ? y : z) + offset;
  }
  return { positions, indices };
}

/** Caja centrada en el origen. */
export function boxMesh(w: number, h = w, d = w): MeshData {
  return fromGeometry(new THREE.BoxGeometry(w, h, d));
}

/** Cubo de lado `size` con una cavidad cerrada de pared `wall` (dos cáscaras, la interior invertida). */
export function hollowBoxMesh(size: number, wall: number): MeshData {
  return merge(boxMesh(size), boxMesh(size - 2 * wall), true);
}

/** Esfera centrada en el origen, bien teselada (el polígono del ecuador difiere < 0,2 % del círculo). */
export function sphereMesh(radius: number, segments = 96): MeshData {
  return fromGeometry(new THREE.SphereGeometry(radius, segments, segments / 2));
}

/** Cilindro de eje vertical (Y interno = Z del usuario), centrado en el origen. */
export function cylinderMesh(radius: number, height: number, segments = 128): MeshData {
  return fromGeometry(new THREE.CylinderGeometry(radius, radius, height, segments, 1));
}

/** Caja abierta (sin la cara de arriba): una malla que no cierra. */
export function openBoxMesh(size: number): MeshData {
  const box = new THREE.BoxGeometry(size, size, size);
  // BoxGeometry: grupos +x, -x, +y, -y, +z, -z de 6 índices cada uno; se quita +y (arriba).
  const index = box.getIndex()!;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    if (i >= 12 && i < 18) continue;
    kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const positions = new Float32Array(box.getAttribute('position').array);
  box.dispose();
  return { positions, indices: Uint32Array.from(kept) };
}
