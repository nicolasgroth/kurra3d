/**
 * @file src/engine/__tests__/shellOrderUtils.ts
 * @description Utilidades de prueba para el anidamiento de cáscaras: volumen con signo por cáscara de una malla,
 * órdenes de triángulos reproducibles (original, rotaciones y barajas con semilla fija) y giros rígidos al azar. No
 * usan el código de anidamiento que se prueba: las cáscaras salen de las aristas y el volumen del teorema de la
 * divergencia.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { labelShells, shellVolumes } from '../repair/meshShells';
import { buildEdgeTable, weldGrid } from '../repair/meshTopology';

/** Generador con semilla fija (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** La malla con sus triángulos en el orden `order` (índices de triángulo). */
export function reorder(m: MeshData, order: readonly number[]): MeshData {
  const idx = new Uint32Array(order.length * 3);
  order.forEach((t, i) => idx.set(m.indices.subarray(t * 3, t * 3 + 3), i * 3));
  return { positions: m.positions, indices: idx, ...(m.normals ? { normals: m.normals } : {}) };
}

/** `n` órdenes de triángulos: el original, 4 rotaciones y el resto barajas (semilla fija). */
export function triangleOrders(triangles: number, n = 15, seed = 20261213): number[][] {
  const base = Array.from({ length: triangles }, (_, i) => i);
  const out: number[][] = [base];
  for (let r = 1; r <= 4 && out.length < n; r++) {
    const k = Math.floor((r * triangles) / 5);
    out.push([...base.slice(k), ...base.slice(0, k)]);
  }
  const rnd = seeded(seed);
  while (out.length < n) {
    const o = base.slice();
    for (let i = o.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    out.push(o);
  }
  return out;
}

/** Volumen con signo de cada cáscara (soldando vértices repetidos), ordenado de mayor a menor valor absoluto. */
export function volumesByShell(m: Pick<MeshData, 'positions' | 'indices'>): number[] {
  const { canon } = weldGrid(m.positions, 1e-6);
  const tris = Array.from(m.indices, (i) => canon[i]);
  const { shell, count } = labelShells(tris, buildEdgeTable(tris));
  const pos: number[] = [];
  for (let i = 0; i < m.positions.length; i++) pos.push(0);
  for (let v = 0; v < m.positions.length / 3; v++) for (let k = 0; k < 3; k++) pos[canon[v] * 3 + k] = m.positions[v * 3 + k];
  return Array.from(shellVolumes(pos, tris, shell, count)).sort((a, b) => Math.abs(b) - Math.abs(a));
}

/** Volumen con signo de toda la malla. */
export const signedVolume = (m: Pick<MeshData, 'positions' | 'indices'>): number => volumesByShell(m).reduce((a, b) => a + b, 0);

/** Giro rígido al azar (cuaternión uniforme) más una traslación de hasta ±50 mm, aplicado a las posiciones. */
export function randomRigid(m: MeshData, rnd: () => number): MeshData {
  const [u1, u2, u3] = [rnd(), rnd(), rnd()];
  const q = [Math.sqrt(1 - u1) * Math.sin(2 * Math.PI * u2), Math.sqrt(1 - u1) * Math.cos(2 * Math.PI * u2), Math.sqrt(u1) * Math.sin(2 * Math.PI * u3), Math.sqrt(u1) * Math.cos(2 * Math.PI * u3)];
  const [x, y, z, w] = q;
  const R = [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ];
  const t = [0, 1, 2].map(() => (rnd() - 0.5) * 100);
  const p = new Float32Array(m.positions.length);
  for (let i = 0; i < p.length; i += 3) {
    const [a, b, c] = [m.positions[i], m.positions[i + 1], m.positions[i + 2]];
    for (let k = 0; k < 3; k++) p[i + k] = R[k * 3] * a + R[k * 3 + 1] * b + R[k * 3 + 2] * c + t[k];
  }
  return { positions: p, indices: m.indices };
}
