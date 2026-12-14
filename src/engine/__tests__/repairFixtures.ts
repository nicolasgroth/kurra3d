/**
 * @file src/engine/__tests__/repairFixtures.ts
 * @description Mallas sintéticas para las pruebas de Reparar: cajas sueltas en una sola malla (hacia fuera o al revés,
 * para huecos interiores), conversión a «sopa» de triángulos como la de un STL (vértices duplicados exactos) y escala.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';

/** Caja de centro `c` y lados `s`; `inverted` la deja con las normales hacia dentro (hueco). */
export interface FixtureBox {
  c: [number, number, number];
  s: [number, number, number];
  inverted?: boolean;
}

const CORNERS = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
const FACES = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];

/** Una malla con una caja cerrada (12 triángulos) por elemento de `list`. */
export function boxesMesh(list: FixtureBox[]): MeshData {
  const positions = new Float32Array(list.length * 24);
  const indices = new Uint32Array(list.length * 36);
  list.forEach((b, i) => {
    for (let k = 0; k < 8; k++) for (let a = 0; a < 3; a++) positions[i * 24 + k * 3 + a] = b.c[a] + (CORNERS[k * 3 + a] * b.s[a]) / 2;
    for (let t = 0; t < 12; t++) {
      const [x, y, z] = [FACES[t * 3], FACES[t * 3 + 1], FACES[t * 3 + 2]];
      indices.set([i * 8 + x, i * 8 + (b.inverted ? z : y), i * 8 + (b.inverted ? y : z)], i * 36 + t * 3);
    }
  });
  return { positions, indices, normals: new Float32Array(positions.length) };
}

/** Letrero de 200 mm con 60 puntos cúbicos de `dot` mm, metidos 0,5 mm en la base (cuerpos aparte, como un braille). */
export function signBoxes(dot = 1.5): FixtureBox[] {
  const list: FixtureBox[] = [{ c: [0, 0, 1.5], s: [200, 60, 3] }];
  for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) list.push({ c: [-82.5 + i * 15, -20 + j * 10, 3 + dot / 2 - 0.5], s: [dot, dot, dot] });
  return list;
}

/** Placa de `n × n` cubos de `size` mm separados `pitch` mm. */
export function plateBoxes(n: number, size: number, pitch: number): FixtureBox[] {
  const list: FixtureBox[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) list.push({ c: [i * pitch, j * pitch, size / 2], s: [size, size, size] });
  return list;
}

/**
 * Toro indexado, cerrado y con normales hacia fuera: radio mayor `R`, menor `r`, `nu × nv` cuadriláteros. Con
 * `R + r = 0,5` mide 1 de lado; con `nu = 3110` y `nv = 32` sus aristas miden ~0,001 (milésimas de su tamaño).
 */
export function torusMesh(R: number, r: number, nu: number, nv: number): MeshData {
  const positions = new Float32Array(nu * nv * 3);
  const indices = new Uint32Array(nu * nv * 6);
  for (let i = 0; i < nu; i++) {
    const u = (2 * Math.PI * i) / nu;
    for (let j = 0; j < nv; j++) {
      const v = (2 * Math.PI * j) / nv;
      const k = (i * nv + j) * 3;
      positions[k] = (R + r * Math.cos(v)) * Math.cos(u);
      positions[k + 1] = (R + r * Math.cos(v)) * Math.sin(u);
      positions[k + 2] = r * Math.sin(v);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * nv + j;
      const b = ((i + 1) % nu) * nv + j;
      const c = ((i + 1) % nu) * nv + ((j + 1) % nv);
      const d = i * nv + ((j + 1) % nv);
      indices.set([a, b, c, a, c, d], (i * nv + j) * 6);
    }
  }
  return { positions, indices, normals: new Float32Array(positions.length) };
}

/** Sopa de triángulos (tres vértices propios por triángulo, duplicados exactos), sin los triángulos `drop`. */
export function triangleSoup(mesh: Pick<MeshData, 'positions' | 'indices'>, drop: (t: number) => boolean = () => false): MeshData {
  const pos: number[] = [];
  for (let t = 0; t < mesh.indices.length / 3; t++) {
    if (drop(t)) continue;
    for (let c = 0; c < 3; c++) {
      const v = mesh.indices[t * 3 + c];
      pos.push(mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2]);
    }
  }
  const positions = new Float32Array(pos);
  return { positions, indices: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i), normals: new Float32Array(positions.length) };
}

/** La misma malla con las posiciones multiplicadas por `k`. */
export function scaledMesh(mesh: MeshData, k: number): MeshData {
  return { positions: mesh.positions.map((x) => x * k), indices: mesh.indices.slice(), normals: new Float32Array(mesh.positions.length) };
}

/** Volumen con signo de la malla. */
export function signedVolume(m: Pick<MeshData, 'positions' | 'indices'>): number {
  const p = m.positions;
  let v = 0;
  for (let i = 0; i < m.indices.length; i += 3) {
    const a = m.indices[i] * 3, b = m.indices[i + 1] * 3, c = m.indices[i + 2] * 3;
    v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return v;
}
