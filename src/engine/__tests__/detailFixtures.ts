/**
 * @file src/engine/__tests__/detailFixtures.ts
 * @description Figuras de prueba de «Detallar» (las de la sección 3 de `docs/diseno/DETALLAR.md`): esferas UV,
 * toro, cilindro, cubo, placa, caja con cilindro y agujero, prisma de 8 lados, caja con chaflán a 45°, y utilidades
 * para medir radio, caja envolvente, volumen y cuerpos de una malla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import type { MeshData } from '../../types/kura';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';

export { uvSphere, bbox } from './smoothFixtures';

/** Convierte un sólido de Manifold en malla y lo libera. */
function take(m: Manifold): MeshData {
  try {
    return manifoldToMeshData(m);
  } finally {
    m.delete();
  }
}

/** Toro de radio mayor `R` y menor `r`, con `nu` × `nv` cuadriláteros (2·nu·nv triángulos). */
export function torus(R: number, r: number, nu: number, nv: number): MeshData {
  const pos: number[] = [];
  for (let i = 0; i < nu; i++) {
    const u = (2 * Math.PI * i) / nu;
    for (let j = 0; j < nv; j++) {
      const v = (2 * Math.PI * j) / nv;
      const w = R + r * Math.cos(v);
      pos.push(w * Math.cos(u), w * Math.sin(u), r * Math.sin(v));
    }
  }
  const id = (i: number, j: number) => (i % nu) * nv + (j % nv);
  const idx: number[] = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
      idx.push(a, b, c, a, c, d);
    }
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}

/** Cilindro centrado de radio `r`, alto `h` y `sides` lados (eje Z). */
export async function cylinder(r: number, h: number, sides: number): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  return take(wasm.Manifold.cylinder(h, r, r, sides, true));
}

/** Caja centrada de medidas `[x, y, z]`. */
export async function box(size: [number, number, number]): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  return take(wasm.Manifold.cube(size, true));
}

/** Caja 60×40×10 con un cilindro r 12 encima y un agujero pasante r 5 (176 triángulos, género 1). */
export async function boxWithBossAndHole(): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const { Manifold } = wasm;
  const base = Manifold.cube([60, 40, 10], true);
  const boss = Manifold.cylinder(20, 12, 12, 24, false);
  const bossUp = boss.translate([0, 0, 5]);
  const hole = Manifold.cylinder(60, 5, 5, 16, true);
  const united = base.add(bossUp);
  try {
    return take(united.subtract(hole));
  } finally {
    for (const m of [base, boss, bossUp, hole, united]) m.delete();
  }
}

/** Caja 30 con chaflán de 3 mm a 45° en todas sus aristas (envolvente convexa de 24 puntos). */
export async function chamferBox(): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const p: [number, number, number][] = [];
  const a = 15, b = 12;
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    p.push([x * a, y * b, z * b], [x * b, y * a, z * b], [x * b, y * b, z * a]);
  }
  return take(wasm.Manifold.hull(p));
}

/** Une dos mallas en una sola (dos cuerpos), desplazando la segunda en X. */
export function joinMeshes(a: MeshData, b: MeshData, dx: number): MeshData {
  const n = a.positions.length / 3;
  const positions = new Float32Array(a.positions.length + b.positions.length);
  positions.set(a.positions);
  for (let i = 0; i < b.positions.length; i += 3) {
    positions[a.positions.length + i] = b.positions[i] + dx;
    positions[a.positions.length + i + 1] = b.positions[i + 1];
    positions[a.positions.length + i + 2] = b.positions[i + 2];
  }
  const indices = new Uint32Array(a.indices.length + b.indices.length);
  indices.set(a.indices);
  for (let i = 0; i < b.indices.length; i++) indices[a.indices.length + i] = b.indices[i] + n;
  return { positions, indices };
}

/** Escala la malla por eje (no uniforme). */
export function scaled(mesh: MeshData, s: [number, number, number]): MeshData {
  const p = mesh.positions.slice();
  for (let i = 0; i < p.length; i += 3) {
    p[i] *= s[0];
    p[i + 1] *= s[1];
    p[i + 2] *= s[2];
  }
  return { ...mesh, positions: p };
}

/** Mayor |distancia al origen − r| de los vértices y centroides. */
export function maxRadialError(mesh: MeshData, r: number): number {
  const P = mesh.positions, I = mesh.indices;
  let worst = 0;
  for (let i = 0; i < P.length; i += 3) worst = Math.max(worst, Math.abs(Math.hypot(P[i], P[i + 1], P[i + 2]) - r));
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const x = (P[a] + P[b] + P[c]) / 3, y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    worst = Math.max(worst, Math.abs(Math.hypot(x, y, z) - r));
  }
  return worst;
}

/** Volumen con signo (mm³). */
export function volumeOf(mesh: MeshData): number {
  const P = mesh.positions, I = mesh.indices;
  let v = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1])
      - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c])
      + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return v / 6;
}

/** Mayor distancia de cada vértice de `from` al vértice más cercano de `to` (fuerza bruta; mallas chicas). */
export function maxVertexDrift(from: MeshData, to: MeshData): number {
  const A = from.positions, B = to.positions;
  let worst = 0;
  for (let i = 0; i < A.length; i += 3) {
    let best = Infinity;
    for (let j = 0; j < B.length; j += 3) {
      const d = (A[i] - B[j]) ** 2 + (A[i + 1] - B[j + 1]) ** 2 + (A[i + 2] - B[j + 2]) ** 2;
      if (d < best) best = d;
    }
    worst = Math.max(worst, Math.sqrt(best));
  }
  return worst;
}
