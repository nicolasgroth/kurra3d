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

/** `FACES` con cada cara cuadrada partida por la otra diagonal. */
const FACES_OTHER_DIAGONAL: number[] = (() => {
  const out: number[] = [];
  for (let q = 0; q < 6; q++) {
    const t1 = FACES.slice(q * 6, q * 6 + 3);
    const t2 = FACES.slice(q * 6 + 3, q * 6 + 6);
    // t1 = p, q, r con q, r compartidos con t2 = r, q, w (en algún giro): el cuadrilátero es p, q, w, r
    const k = t1.findIndex((v) => !t2.includes(v));
    const [p0, q0, r0] = [t1[k], t1[(k + 1) % 3], t1[(k + 2) % 3]];
    const w = t2.find((v) => !t1.includes(v))!;
    out.push(p0, q0, w, p0, w, r0);
  }
  return out;
})();

/**
 * Bloque de `nx × ny × nz` cubos de lado `size` que se tocan cara con cara, cada uno con sus propios vértices. Con
 * `crossed`, los cubos alternan la diagonal de sus caras (como en damero), así las dos caras de cada contacto quedan con
 * las diagonales cruzadas; sin `crossed` coinciden y se anulan al reparar.
 */
export function touchingCubesMesh(nx: number, ny: number, nz: number, size: number, crossed = true): MeshData {
  const n = nx * ny * nz;
  const positions = new Float32Array(n * 24);
  const indices = new Uint32Array(n * 36);
  let c = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++, c++) {
    const o = [i * size, j * size, k * size];
    for (let v = 0; v < 8; v++) for (let a = 0; a < 3; a++) positions[c * 24 + v * 3 + a] = o[a] + (CORNERS[v * 3 + a] < 0 ? 0 : size);
    const faces = crossed && (i + j + k) % 2 === 1 ? FACES_OTHER_DIAGONAL : FACES;
    for (let t = 0; t < 36; t++) indices[c * 36 + t] = c * 8 + faces[t];
  }
  return { positions, indices, normals: new Float32Array(positions.length) };
}

/**
 * Prisma de `sides` lados (radio `radius`, alto `height`, desde `z0`), con vértices propios. `fan` elige cómo se
 * triangulan las tapas: abanico desde el primer vértice o desde el centro (con un vértice central).
 */
export function prismMesh(sides: number, radius: number, height: number, z0: number, fan: 'corner' | 'center'): MeshData {
  const pos: number[] = [];
  for (const z of [z0, z0 + height]) for (let s = 0; s < sides; s++) {
    const a = (2 * Math.PI * s) / sides;
    pos.push(radius * Math.cos(a), radius * Math.sin(a), z);
  }
  const idx: number[] = [];
  for (let s = 0; s < sides; s++) {
    const a = s, b = (s + 1) % sides;
    idx.push(a, b, sides + b, a, sides + b, sides + a);
  }
  if (fan === 'corner') {
    for (let s = 1; s + 1 < sides; s++) idx.push(0, s + 1, s, sides, sides + s, sides + s + 1);
  } else {
    const c0 = pos.length / 3;
    pos.push(0, 0, z0, 0, 0, z0 + height);
    for (let s = 0; s < sides; s++) {
      const b = (s + 1) % sides;
      idx.push(c0, b, s, c0 + 1, sides + s, sides + b);
    }
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), normals: new Float32Array(pos.length) };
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

/**
 * Inserta una astilla legítima (cerrada y con vértices lejanos entre sí) en la arista `a → b` de la malla: el triángulo
 * vecino que recorre `b → a` (`t`) se parte en dos por `m`, el punto medio de la arista corrido `h` hacia `out`, y se
 * agrega el triángulo `b, a, m`, de área `|ab| · h / 2`. Modifica `pos` e `idx`.
 */
function insertSliver(pos: number[], idx: number[], t: number, a: number, b: number, h: number, out: number[]): void {
  const m = pos.length / 3;
  for (let k = 0; k < 3; k++) pos.push((pos[a * 3 + k] + pos[b * 3 + k]) / 2 + h * out[k]);
  const tri = idx.slice(t * 3, t * 3 + 3);
  const o = tri.find((v) => v !== a && v !== b)!;
  // El vecino recorre b → a → o (en algún giro): queda b → m → o y m → a → o
  idx.splice(t * 3, 3, o, b, m);
  idx.push(o, m, a, b, a, m);
}

/** Cubo de lado `side` (de 0 a `side`) con una astilla de área `side · h / 2` en la arista superior delantera. */
export function cubeWithSliver(side: number, h: number): MeshData {
  const pos: number[] = [];
  for (let k = 0; k < 8; k++) for (let a = 0; a < 3; a++) pos.push(CORNERS[k * 3 + a] < 0 ? 0 : side);
  const idx = [...FACES];
  // Arista 4 → 5 (y = 0, z = side) en la cara superior; el triángulo 0, 5, 4 de la cara delantera la recorre al revés.
  const t = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].find((i) => idx[i * 3] === 0 && idx[i * 3 + 1] === 5 && idx[i * 3 + 2] === 4)!;
  insertSliver(pos, idx, t, 4, 5, h, [0, -1, 0]);
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), normals: new Float32Array(pos.length) };
}

/**
 * `torusMesh` con una astilla legítima cada `every` cuadriláteros: en la arista a lo largo de `u` (de ~0,001 con los
 * valores del criterio de escala), corrida `h` hacia fuera; con `h = 1e-7` su área queda cerca de 5e-11.
 */
export function torusWithSlivers(R: number, r: number, nu: number, nv: number, every: number, h: number): MeshData {
  const base = torusMesh(R, r, nu, nv);
  const pos = Array.from(base.positions);
  const idx = Array.from(base.indices);
  for (let q = 0; q < nu * nv; q += every) {
    const i = Math.floor(q / nv);
    const j = q % nv;
    if (j === 0) continue;
    const a = i * nv + j;
    const b = ((i + 1) % nu) * nv + j;
    const v = (2 * Math.PI * j) / nv;
    const u = (2 * Math.PI * (i + 0.5)) / nu;
    // Segundo triángulo del cuadrilátero de abajo (i, j − 1): a', b, a
    insertSliver(pos, idx, (i * nv + j - 1) * 2 + 1, a, b, h, [Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)]);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), normals: new Float32Array(pos.length) };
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
