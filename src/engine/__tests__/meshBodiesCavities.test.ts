/**
 * @file src/engine/__tests__/meshBodiesCavities.test.ts
 * @description «Una cavidad no es un cuerpo» (criterios 5–7 del lote fix/flujo-principal-defectos): la cuenta de
 * cuerpos no cuenta los cascos cerrados, orientados hacia adentro y contenidos en otro casco; sí cuenta un sólido
 * dentro de la cavidad de otro, un casco invertido suelto y un casco invertido abierto. `countMeshShells` sigue
 * contando cascos. «Separar cuerpos» entrega cada cuerpo con sus cavidades y conserva el volumen neto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { computeMeshStats, splitDisconnectedParts } from '../index';
import { countMeshBodies, countMeshShells } from '../io/meshBodies';
import { initManifoldEngine } from '../manifoldKernel';
import { makeObject } from './geometryTestUtils';

type Box = { min: [number, number, number]; max: [number, number, number] };
const TRIS = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

/** Caja soldada (8 vértices, 12 triángulos) hacia afuera; `inward` la invierte (cavidad). */
function boxShell({ min, max }: Box, inward = false): MeshData {
  const positions = new Float32Array([
    min[0], min[1], min[2], max[0], min[1], min[2], max[0], max[1], min[2], min[0], max[1], min[2],
    min[0], min[1], max[2], max[0], min[1], max[2], max[0], max[1], max[2], min[0], max[1], max[2],
  ]);
  const indices = new Uint32Array(TRIS.flatMap(([a, b, c]) => (inward ? [a, c, b] : [a, b, c])));
  return { positions, indices };
}

function merge(...meshes: MeshData[]): MeshData {
  const positions = new Float32Array(meshes.reduce((s, m) => s + m.positions.length, 0));
  const indices = new Uint32Array(meshes.reduce((s, m) => s + m.indices.length, 0));
  let p = 0, i = 0;
  for (const m of meshes) {
    positions.set(m.positions, p);
    for (let k = 0; k < m.indices.length; k++) indices[i + k] = m.indices[k] + p / 3;
    p += m.positions.length;
    i += m.indices.length;
  }
  return { positions, indices };
}

/** Prisma en «L» (un solo casco cerrado, no convexo): planta (0,0)…(100,100) con brazos de 10 mm, alto 100. */
function lPrism(): MeshData {
  const plan = [[0, 0], [100, 0], [100, 10], [10, 10], [10, 100], [0, 100]];
  const positions = new Float32Array([...plan.flatMap(([x, z]) => [x, 0, z]), ...plan.flatMap(([x, z]) => [x, 100, z])]);
  const caps = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]];
  const tris: number[][] = [...caps.map(([a, b, c]) => [a, b, c]), ...caps.map(([a, b, c]) => [a + 6, c + 6, b + 6])];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    tris.push([i, j + 6, j], [i, i + 6, j + 6]);
  }
  // Hacia afuera: si el volumen con signo sale negativo, se invierte.
  const flip = signedVolume(positions, tris) < 0;
  return { positions, indices: new Uint32Array(tris.flatMap(([a, b, c]) => (flip ? [a, c, b] : [a, b, c]))) };
}

function signedVolume(P: Float32Array, tris: number[][]): number {
  let v = 0;
  for (const [a, b, c] of tris) {
    const [ax, ay, az] = [P[3 * a], P[3 * a + 1], P[3 * a + 2]], [bx, by, bz] = [P[3 * b], P[3 * b + 1], P[3 * b + 2]];
    const [cx, cy, cz] = [P[3 * c], P[3 * c + 1], P[3 * c + 2]];
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}

const box = (a: number[], b: number[]): Box => ({ min: a as Box['min'], max: b as Box['max'] });
const OUTER = box([0, 0, 0], [100, 50, 100]);
const CAV1 = box([10, 10, 10], [40, 40, 40]);
const CAV2 = box([60, 10, 60], [90, 20, 90]);
const vol = (b: Box) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);

describe('countMeshBodies: una cavidad no es un cuerpo', () => {
  it('un solo casco da 1', () => {
    expect(countMeshBodies(boxShell(OUTER))).toBe(1);
  });

  it('un sólido con dos cavidades cerradas da 1 (pero tres cascos)', () => {
    const hollow = merge(boxShell(OUTER), boxShell(CAV1, true), boxShell(CAV2, true));
    expect(countMeshBodies(hollow)).toBe(1);
    expect(countMeshShells(hollow)).toBe(3);
  });

  it('dos cuerpos sueltos, uno hueco, dan 2', () => {
    const mesh = merge(boxShell(OUTER), boxShell(CAV1, true), boxShell(box([150, 0, 0], [180, 30, 30])));
    expect(countMeshBodies(mesh)).toBe(2);
  });

  it('un sólido dentro de la cavidad de otro es un cuerpo aparte', () => {
    const mesh = merge(boxShell(OUTER), boxShell(CAV1, true), boxShell(box([20, 20, 20], [30, 30, 30])));
    expect(countMeshBodies(mesh)).toBe(2);
    // Y una cavidad dentro de ese sólido interior también es cavidad (del interior, no del exterior).
    const nested = merge(mesh, boxShell(box([22, 22, 22], [28, 28, 28]), true));
    expect(countMeshBodies(nested)).toBe(2);
  });

  it('un casco invertido que no está dentro de otro se sigue contando', () => {
    expect(countMeshBodies(boxShell(OUTER, true))).toBe(1);
    expect(countMeshBodies(merge(boxShell(OUTER), boxShell(box([150, 0, 0], [180, 30, 30]), true)))).toBe(2);
    // Invertido y con la caja dentro de la de un sólido en «L», pero fuera de él (en el rincón): cuenta.
    const l = lPrism();
    const lTris = Array.from({ length: l.indices.length / 3 }, (_, t) => Array.from(l.indices.subarray(3 * t, 3 * t + 3)));
    expect(signedVolume(l.positions, lTris)).toBeCloseTo(100 * (100 * 10 + 90 * 10), 3);
    expect(computeMeshStats(l).isManifold).toBe(true);
    expect(countMeshBodies(l)).toBe(1);
    expect(countMeshBodies(merge(lPrism(), boxShell(box([50, 50, 50], [60, 60, 60]), true)))).toBe(2);
  });

  it('un casco invertido abierto (malla rota) dentro de otro se sigue contando', () => {
    const cavity = boxShell(CAV1, true);
    const open = { positions: cavity.positions, indices: cavity.indices.slice(3) };
    expect(countMeshBodies(merge(boxShell(OUTER), open))).toBe(2);
  });

  it('una malla vacía da 0', () => {
    expect(countMeshBodies({ positions: new Float32Array(), indices: new Uint32Array() })).toBe(0);
  });
});

describe('«Separar cuerpos» con cavidades', () => {
  beforeAll(async () => {
    await initManifoldEngine();
  });

  it('dos cuerpos sueltos, uno hueco: 2 piezas, la hueca conserva su cavidad y el volumen neto no cambia', async () => {
    const solid = box([150, 0, 0], [180, 30, 30]);
    const mesh = merge(boxShell(OUTER), boxShell(CAV1, true), boxShell(solid));
    const before = computeMeshStats(mesh).volumeMm3;
    expect(before).toBeCloseTo(vol(OUTER) - vol(CAV1) + vol(solid), 3);
    const parts = await splitDisconnectedParts(makeObject('dos', mesh));
    expect(parts).toHaveLength(2);
    const volumes = parts.map((p) => computeMeshStats(p.mesh).volumeMm3).sort((a, b) => b - a);
    expect(volumes[0]).toBeCloseTo(vol(OUTER) - vol(CAV1), 3);
    expect(volumes[1]).toBeCloseTo(vol(solid), 3);
    expect(Math.abs(volumes[0] + volumes[1] - before) / before).toBeLessThan(1e-6);
    const hollow = parts.find((p) => countMeshShells(p.mesh) === 2);
    expect(hollow).toBeDefined();
    expect(countMeshBodies(hollow!.mesh)).toBe(1);
    for (const p of parts) expect(computeMeshStats(p.mesh).isManifold).toBe(true);
  });

  it('un casco invertido suelto sale como pieza propia y no se pierde', async () => {
    const loose = box([150, 0, 0], [180, 30, 30]);
    const mesh = merge(boxShell(OUTER), boxShell(loose, true));
    const parts = await splitDisconnectedParts(makeObject('suelto', mesh));
    expect(parts).toHaveLength(2);
    const volumes = parts.map((p) => computeMeshStats(p.mesh).volumeMm3).sort((a, b) => b - a);
    expect(volumes[0]).toBeCloseTo(vol(OUTER), 3);
    // La pieza conserva el casco (computeMeshStats da el volumen en valor absoluto).
    expect(volumes[1]).toBeCloseTo(vol(loose), 3);
  });

  it('un sólido con cavidades no se separa', async () => {
    const parts = await splitDisconnectedParts(makeObject('hueca', merge(boxShell(OUTER), boxShell(CAV1, true), boxShell(CAV2, true))));
    expect(parts).toHaveLength(1);
    expect(countMeshShells(parts[0].mesh)).toBe(3);
  });
});
