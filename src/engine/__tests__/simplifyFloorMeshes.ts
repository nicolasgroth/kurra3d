/**
 * @file src/engine/__tests__/simplifyFloorMeshes.ts
 * @description Mallas generadas para las pruebas del piso de «Por tolerancia» y de las astillas de «Sin pérdida»:
 * una caja con pliegues de volumen casi cero en un borde (vértice de valencia 3 con un triángulo de normal opuesta que
 * sobresale ~0,1 mm, como los miles de pliegues de pelusa) y un cubo con una cámara diminuta unida a la cara por un
 * cuello más fino que la tolerancia de «Sin pérdida» (al cerrarse el cuello queda una astilla hueca de volumen ~0).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';

type V3 = [number, number, number];

/** Agrega el triángulo (a, b, c) orientado según `normal` (lo invierte si su normal apunta al otro lado). */
function pushOriented(P: V3[], out: number[], a: number, b: number, c: number, normal: V3): void {
  const [ax, ay, az] = P[a], [bx, by, bz] = P[b], [cx, cy, cz] = P[c];
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
  const n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  if (n[0] * normal[0] + n[1] * normal[1] + n[2] * normal[2] >= 0) out.push(a, b, c);
  else out.push(a, c, b);
}

/**
 * Caja L × W × H (mm) con `folds` pliegues en el borde superior y = 0: cada uno es un vértice P de valencia 3 en el plano
 * de la tapa, `overhang` mm fuera de la caja, unido a una muesca diminuta (B, A, C) del borde. Sus triángulos PAB y PCA
 * miran hacia arriba y PBC hacia abajo (normal opuesta): una lámina de volumen cero que meshoptimizer quita con error 0
 * aunque la superficie se mueva `overhang` mm. La tapa se teje en una rejilla de `grid` columnas (superficie densa).
 */
export function foldedBox(opts: { folds?: number; overhang?: number; grid?: number } = {}): MeshData {
  const folds = opts.folds ?? 48, d = opts.overhang ?? 0.095, grid = opts.grid ?? 24;
  const L = 48, W = 12, H = 6, w = 0.004, a = 0.002;
  const P: V3[] = [];
  const T: number[] = [];
  const add = (p: V3) => P.push(p) - 1;
  // Fila del borde y = 0 de la tapa (z = H) en x creciente; las muescas agregan A entre B y C.
  const edge: number[] = [add([0, 0, H])];
  const sideRow: number[] = [edge[0]];
  const flaps: { A: number; B: number; C: number; P: number }[] = [];
  const pitch = L / (folds + 1);
  for (let j = 1; j <= folds; j++) {
    const x = j * pitch;
    const B = add([x, 0, H]), A = add([x + w / 2, a, H]), C = add([x + w, 0, H]);
    const tip = add([x + w / 2, -d, H]);
    edge.push(B, A, C);
    sideRow.push(B, C);
    flaps.push({ A, B, C, P: tip });
  }
  const c1 = add([L, 0, H]);
  edge.push(c1);
  sideRow.push(c1);
  // Tapa: franja entre la fila del borde y una rejilla de `grid` columnas en y = W/2 y y = W.
  const mid: number[] = [], back: number[] = [];
  for (let i = 0; i <= grid; i++) {
    mid.push(add([(L * i) / grid, W / 2, H]));
    back.push(add([(L * i) / grid, W, H]));
  }
  const up: V3 = [0, 0, 1];
  // Borde → fila media: cada punto del borde se une a la columna de la rejilla más cercana a su izquierda.
  const colOf = (x: number) => Math.min(grid, Math.floor((x / L) * grid + 1e-9));
  for (let e = 0; e + 1 < edge.length; e++) {
    const p = edge[e], q = edge[e + 1];
    const k = colOf(P[p][0]), k2 = colOf(P[q][0]);
    pushOriented(P, T, p, q, mid[k], up);
    for (let k3 = k; k3 < k2; k3++) pushOriented(P, T, q, mid[k3 + 1], mid[k3], up);
  }
  for (let i = 0; i < grid; i++) {
    pushOriented(P, T, mid[i], mid[i + 1], back[i + 1], up);
    pushOriented(P, T, mid[i], back[i + 1], back[i], up);
  }
  // Pliegues: PAB y PCA arriba; PBC con la normal opuesta (dobla bajo la lámina).
  for (const f of flaps) {
    T.push(f.P, f.A, f.B, f.P, f.C, f.A, f.P, f.B, f.C);
  }
  // Fondo y lados.
  const b0 = add([0, 0, 0]), b1 = add([L, 0, 0]), b2 = add([L, W, 0]), b3 = add([0, W, 0]);
  pushOriented(P, T, b0, b1, b2, [0, 0, -1]);
  pushOriented(P, T, b0, b2, b3, [0, 0, -1]);
  // Lado y = 0: abanico desde b0 sobre la fila del borde sin las A; cierra con b1.
  for (let s = 0; s + 1 < sideRow.length; s++) pushOriented(P, T, b0, sideRow[s], sideRow[s + 1], [0, -1, 0]);
  pushOriented(P, T, b0, c1, b1, [0, -1, 0]);
  // Lado x = L: c1, mid[grid], back[grid] arriba; b1, b2 abajo.
  pushOriented(P, T, b1, c1, mid[grid], [1, 0, 0]);
  pushOriented(P, T, b1, mid[grid], back[grid], [1, 0, 0]);
  pushOriented(P, T, b1, back[grid], b2, [1, 0, 0]);
  // Lado y = W: fila del fondo de la tapa sobre b2, b3.
  for (let i = 0; i < grid; i++) pushOriented(P, T, b3, back[i + 1], back[i], [0, 1, 0]);
  pushOriented(P, T, b3, b2, back[grid], [0, 1, 0]);
  // Lado x = 0: edge[0], mid[0], back[0] arriba; b0, b3 abajo.
  pushOriented(P, T, b0, mid[0], edge[0], [-1, 0, 0]);
  pushOriented(P, T, b0, back[0], mid[0], [-1, 0, 0]);
  pushOriented(P, T, b0, b3, back[0], [-1, 0, 0]);
  return { positions: Float32Array.from(P.flat()), indices: Uint32Array.from(T) };
}

/**
 * Cubo de `size` mm con una cámara cúbica de `chamber` mm a `depth` mm bajo la tapa, unida a la tapa por un cuello
 * cuadrado de `neck` mm de lado. Con `neck` bajo la tolerancia de «Sin pérdida» (0,001 mm) el cuello se cierra al
 * simplificar y la cámara queda como un hueco aparte de volumen ~0 (bajo `SIMPLIFY_FLAT_BODY_REL` del total).
 */
export async function cubeWithPinchedChamber(opts: { size?: number; chamber?: number; depth?: number; neck?: number } = {}): Promise<MeshData> {
  const size = opts.size ?? 10, chamber = opts.chamber ?? 0.004, depth = opts.depth ?? 0.002, neck = opts.neck ?? 0.0004;
  const wasm = await initManifoldEngine();
  const cube = wasm.Manifold.cube([size, size, size], false);
  const room = wasm.Manifold.cube([chamber, chamber, chamber], true).translate([size / 2, size / 2, size - depth - chamber / 2]);
  const throat = wasm.Manifold.cube([neck, neck, depth + chamber / 2 + 0.01], false)
    .translate([size / 2 - neck / 2, size / 2 - neck / 2, size - depth - chamber / 2]);
  const hollow = wasm.Manifold.union(room, throat);
  const out = cube.subtract(hollow);
  try {
    return manifoldToMeshData(out);
  } finally {
    for (const m of [cube, room, throat, hollow, out]) m.delete();
  }
}

/**
 * Dos cubos de `size` mm separados por `gap` mm y unidos por una barra de `neck` mm de lado: con `neck` bajo la tolerancia
 * de «Sin pérdida» la barra se corta y quedan dos cuerpos con volumen de verdad.
 */
export async function cubesJoinedByThread(opts: { size?: number; gap?: number; neck?: number } = {}): Promise<MeshData> {
  const size = opts.size ?? 10, gap = opts.gap ?? 0.2, neck = opts.neck ?? 0.0004;
  const wasm = await initManifoldEngine();
  const a = wasm.Manifold.cube([size, size, size], false);
  const b = a.translate([size + gap, 0, 0]);
  const bar = wasm.Manifold.cube([gap + 0.2, neck, neck], false).translate([size - 0.1, size / 2, size / 2]);
  const out = wasm.Manifold.union([a, b, bar]);
  try {
    return manifoldToMeshData(out);
  } finally {
    for (const m of [a, b, bar, out]) m.delete();
  }
}
