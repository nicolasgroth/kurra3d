/**
 * @file src/components/modules/splitZones/zoneColorGeometry.ts
 * @description Geometría de la capa de colores de «Por zonas», en dos partes que cambian a distinto ritmo: la base
 * (copia sin índices de la malla del objeto con sus normales planas), que se arma una vez por malla, y los colores por
 * vértice (el de la zona de cada triángulo según las `labels` del panel), que es lo único que se rehace con cada
 * detección o edición. Solo lee la malla y las etiquetas: nunca toca el material ni los colores del objeto. Los colores
 * son `null` si las etiquetas no corresponden a la malla (el objeto cambió después de detectar).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { MeshData } from '../../../types/kura';

/** Posiciones sin índices (9 números por triángulo) y normales planas, una vez por malla. */
export function zoneBaseBuffers(mesh: MeshData): { positions: Float32Array; normals: Float32Array } {
  const triangles = mesh.indices.length / 3;
  const positions = new Float32Array(triangles * 9);
  const normals = new Float32Array(triangles * 9);
  for (let tri = 0; tri < triangles; tri += 1) {
    for (let corner = 0; corner < 3; corner += 1) {
      const src = mesh.indices[tri * 3 + corner] * 3;
      const dst = tri * 9 + corner * 3;
      positions[dst] = mesh.positions[src];
      positions[dst + 1] = mesh.positions[src + 1];
      positions[dst + 2] = mesh.positions[src + 2];
    }
    const o = tri * 9;
    const ux = positions[o + 3] - positions[o], uy = positions[o + 4] - positions[o + 1], uz = positions[o + 5] - positions[o + 2];
    const vx = positions[o + 6] - positions[o], vy = positions[o + 7] - positions[o + 1], vz = positions[o + 8] - positions[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    for (let corner = 0; corner < 3; corner += 1) {
      normals[o + corner * 3] = nx / len;
      normals[o + corner * 3 + 1] = ny / len;
      normals[o + corner * 3 + 2] = nz / len;
    }
  }
  return { positions, normals };
}

/**
 * Color por vértice (RGB lineal) igual al de la zona de su triángulo; `null` si las etiquetas no calzan con la malla.
 * Con `target` del tamaño justo (9 números por triángulo) escribe ahí en lugar de reservar otro buffer.
 */
export function zoneColorValues(triangles: number, labels: Int32Array, zoneColors: readonly string[], target?: Float32Array): Float32Array | null {
  if (labels.length !== triangles) return null;
  const rgb = zoneColors.map((hex) => new THREE.Color(hex));
  const fallback = new THREE.Color('#9ca3af');
  const colors = target && target.length === triangles * 9 ? target : new Float32Array(triangles * 9);
  for (let tri = 0; tri < triangles; tri += 1) {
    const color = rgb[labels[tri]] ?? fallback;
    for (let corner = 0; corner < 3; corner += 1) {
      const dst = tri * 9 + corner * 3;
      colors[dst] = color.r;
      colors[dst + 1] = color.g;
      colors[dst + 2] = color.b;
    }
  }
  return colors;
}
