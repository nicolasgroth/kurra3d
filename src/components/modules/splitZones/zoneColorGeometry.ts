/**
 * @file src/components/modules/splitZones/zoneColorGeometry.ts
 * @description Geometría de la capa de colores de «Por zonas»: copia sin índices de la malla del objeto con un color por
 * vértice igual al de la zona de su triángulo (`labels` de la sesión, índice en la lista de zonas). Solo lee la malla y
 * las etiquetas: nunca toca el material ni los colores del objeto. Devuelve `null` si las etiquetas no corresponden a la
 * malla (el objeto cambió después de detectar).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { MeshData } from '../../../types/kura';

/** Colores de la capa por vértice (RGB lineal) y posiciones sin índices; `null` si no calzan. */
export function zoneColorBuffers(
  mesh: MeshData, labels: Int32Array, zoneColors: readonly string[],
): { positions: Float32Array; colors: Float32Array } | null {
  const triangles = mesh.indices.length / 3;
  if (labels.length !== triangles) return null;
  const rgb = zoneColors.map((hex) => new THREE.Color(hex));
  const fallback = new THREE.Color('#9ca3af');
  const positions = new Float32Array(triangles * 9);
  const colors = new Float32Array(triangles * 9);
  for (let tri = 0; tri < triangles; tri += 1) {
    const color = rgb[labels[tri]] ?? fallback;
    for (let corner = 0; corner < 3; corner += 1) {
      const src = mesh.indices[tri * 3 + corner] * 3;
      const dst = tri * 9 + corner * 3;
      positions[dst] = mesh.positions[src];
      positions[dst + 1] = mesh.positions[src + 1];
      positions[dst + 2] = mesh.positions[src + 2];
      colors[dst] = color.r;
      colors[dst + 1] = color.g;
      colors[dst + 2] = color.b;
    }
  }
  return { positions, colors };
}
