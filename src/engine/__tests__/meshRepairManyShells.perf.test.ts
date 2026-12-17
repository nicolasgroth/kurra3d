/**
 * @file src/engine/__tests__/meshRepairManyShells.perf.test.ts
 * @description Costo de Reparar con muchas partes (lote fix/reparar-tope-partes, criterio 5b): 2 000 cubos sueltos y un
 * cubo con hueco se reparan en menos de 1 s (medido: unos 250 ms), con el hueco conservado y sin nada sin verificar. Un
 * hueco dentro de una esfera de 1,8 millones de triángulos se decide (el presupuesto escala con la malla): 0 invertidas,
 * 0 sin verificar y el hueco conservado (Reparar entero tarda unos 18 s, igual que en main; la decisión, 1 s).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { ManifoldToplevel } from 'manifold-3d';
import { initManifoldEngine } from '../manifoldKernel';
import { concat } from '../split/__tests__/crossedShellsFixtures';
import { diagnoseMesh, repairMeshData } from '../repair';
import { cubesMesh, holeAmongLoose, type CubeSpec } from './manyShellsFixtures';
import type { MeshData } from '../../types/kura';
import { manifoldToMeshData } from '../manifoldKernel';
import { volumesByShell } from './shellOrderUtils';
import { labelShells, shellVolumes } from '../repair/meshShells';
import { buildEdgeTable, weldGrid } from '../repair/meshTopology';
import { shellsToFlip } from '../repair/shellOrientation';

/** Mide solo la decisión de anidamiento (`shellsToFlip`) sobre la malla soldada, todas las cáscaras cerradas. */
function nestingMs(mesh: { positions: Float32Array; indices: Uint32Array }): number {
  const { canon, first, unique } = weldGrid(mesh.positions, 1e-3);
  const tris = Array.from(mesh.indices, (i) => canon[i]);
  const p = new Float64Array(unique * 3);
  for (let u = 0; u < unique; u++) for (let k = 0; k < 3; k++) p[u * 3 + k] = mesh.positions[first[u] * 3 + k];
  const { shell, count } = labelShells(tris, buildEdgeTable(tris));
  const vol = shellVolumes(p, tris, shell, count);
  const closed = new Array<boolean>(count).fill(true);
  const open = new Array<boolean>(count).fill(false);
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    shellsToFlip(p, tris, shell, vol, closed, open);
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}

describe('Reparar con 20 000 partes', () => {
  it('20 000 cubos sueltos y un hueco: el hueco se conserva y la decisión de anidamiento tarda menos de 300 ms', () => {
    const mesh = cubesMesh(holeAmongLoose(20_002));
    expect(nestingMs(mesh)).toBeLessThan(300);
    // Explícito aunque es el valor por defecto: el cubo de 20 mm es diminuto en la rejilla de 2 m y no debe quitarse.
    const { mesh: out, report } = repairMeshData(mesh, { removeTinyShells: false });
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(0);
    expect(volumesByShell(out).filter((v) => v < 0)).toHaveLength(1);
  }, 120_000);
});

describe('Reparar con 2 000 partes', () => {
  it('2 000 cubos sueltos y un hueco: menos de 1 s', () => {
    const mesh = cubesMesh(holeAmongLoose(2002));
    repairMeshData(mesh);
    const t0 = performance.now();
    const { mesh: out, report } = repairMeshData(mesh);
    const ms = performance.now() - t0;
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(0);
    expect(volumesByShell(out).filter((v) => v < 0)).toHaveLength(1);
    expect(ms).toBeLessThan(1000);
  });
});

describe('Reparar un modelo hueco grande', () => {
  let w: ManifoldToplevel;
  beforeAll(async () => {
    w = await initManifoldEngine();
  });

  it('un hueco en una esfera de 1,8 millones de triángulos se decide y se conserva', () => {
    const body = w.Manifold.sphere(100, 1900);
    const hole = w.Manifold.sphere(50, 64);
    const mesh = concat([{ m: body }, { m: hole, flip: true }]);
    body.delete();
    hole.delete();
    expect(mesh.indices.length / 3).toBeGreaterThan(1_800_000);
    const diag = diagnoseMesh(mesh);
    expect(diag.invertedShells).toBe(0);
    expect(diag.unverifiedShells).toBe(0);
    const t0 = performance.now();
    const { mesh: out, report } = repairMeshData(mesh);
    const ms = performance.now() - t0;
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(0);
    expect(volumesByShell(out).filter((v) => v < 0)).toHaveLength(1);
    expect(ms).toBeLessThan(60_000);
  }, 300_000);
});

/** Esfera de radio 100 mm (`seg` segmentos) con `k³` huecos cúbicos en una rejilla dentro de ella. */
function holesInSphere(w: ManifoldToplevel, seg: number, k: number): MeshData {
  const body = w.Manifold.sphere(100, seg);
  const bm = manifoldToMeshData(body);
  body.delete();
  const step = 110 / k;
  const at = (i: number) => -55 + step * (0.5 + i);
  const holes: CubeSpec[] = Array.from({ length: k ** 3 }, (_, i) => ({ center: [at(i % k), at(Math.floor(i / k) % k), at(Math.floor(i / k / k))], size: step * 0.4, inward: true }));
  const hm = cubesMesh(holes);
  const n0 = bm.positions.length / 3;
  const positions = new Float32Array(bm.positions.length + hm.positions.length);
  positions.set(bm.positions);
  positions.set(hm.positions, bm.positions.length);
  const indices = new Uint32Array(bm.indices.length + hm.indices.length);
  indices.set(bm.indices);
  for (let i = 0; i < hm.indices.length; i++) indices[bm.indices.length + i] = hm.indices[i] + n0;
  return { positions, indices };
}

describe('Reparar cientos de huecos dentro de un cuerpo grande (rayos acelerados)', () => {
  let w: ManifoldToplevel;
  beforeAll(async () => {
    w = await initManifoldEngine();
  });

  it.each([[410, 7, 84_000], [808, 8, 326_000], [1110, 10, 617_000]])('esfera de %i segmentos con %i³ huecos (~%i triángulos): nada sin verificar', (seg, k) => {
    const mesh = holesInSphere(w, seg, k);
    const diag = diagnoseMesh(mesh);
    expect(diag.unverifiedShells).toBe(0);
    expect(diag.invertedShells).toBe(0);
    const t0 = performance.now();
    const { mesh: out, report } = repairMeshData(mesh);
    const ms = performance.now() - t0;
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(0);
    expect(volumesByShell(out).filter((v) => v < 0)).toHaveLength(k ** 3);
    // Medido: 0,7 s, 2,3 s y 4,6 s; el caso de 512 huecos en 326 000 triángulos debe quedar bajo 5 s.
    if (k === 8) expect(ms).toBeLessThan(5000);
  }, 120_000);
});
