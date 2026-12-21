/**
 * @file src/engine/__tests__/segmentationShare.test.ts
 * @description Porcentaje de cada parte detectada: por volumen si todas las regiones son cuerpos
 * cerrados, por área de superficie si alguna no lo es, nunca por triángulos. Suma 100 y no cambia al
 * subdividir la malla; el conteo de triángulos sigue aparte.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, SceneObject } from '../../types/kura';
import { computeMeshStats, detectStructuralRegions, initManifoldEngine, manifoldToMeshData } from '../index';
import { buildTriangleAdjacencyGraph } from '../segmentation/adjacency';
import { regionShares } from '../segmentation/regionShare';

function sceneObject(id: string, mesh: MeshData): SceneObject {
  return {
    id, name: id, source: 'primitive', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    color: '#38bdf8', role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh),
  };
}

/** Une mallas en una sola (cuerpos sueltos en un mismo objeto, como un STL con dos piezas). */
function merge(meshes: MeshData[]): MeshData {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const m of meshes) {
    const base = positions.length / 3;
    positions.push(...m.positions);
    for (const i of m.indices) indices.push(i + base);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** Subdivisión por punto medio (cada triángulo en 4) con los puntos medios compartidos: sigue cerrada. */
function subdivide(mesh: MeshData): MeshData {
  const positions = Array.from(mesh.positions);
  const mids = new Map<string, number>();
  const mid = (a: number, b: number) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    let m = mids.get(key);
    if (m === undefined) {
      m = positions.length / 3;
      for (let k = 0; k < 3; k++) positions.push((mesh.positions[a * 3 + k] + mesh.positions[b * 3 + k]) / 2);
      mids.set(key, m);
    }
    return m;
  };
  const indices: number[] = [];
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const [a, b, c] = [mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]];
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    indices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

let twoCubes: MeshData;
beforeAll(async () => {
  const w = await initManifoldEngine();
  const big = w.Manifold.cube([20, 20, 20], false);
  const small = w.Manifold.cube([10, 10, 10], false).translate([40, 0, 0]);
  twoCubes = merge([manifoldToMeshData(big), manifoldToMeshData(small)]);
  big.delete();
  small.delete();
});

const sorted = (xs: number[]) => [...xs].sort((a, b) => b - a);

describe('porcentaje de cada parte detectada', () => {
  it('dos cubos sueltos de 20 y 10 mm: 88,89 % y 11,11 % (por volumen), no 50/50', async () => {
    const seg = await detectStructuralRegions(sceneObject('dos', twoCubes));
    expect(seg.regions).toHaveLength(2);
    expect(sorted(seg.regions.map((r) => r.percentOfModel))).toEqual([88.89, 11.11]);
    expect(seg.regions.every((r) => r.percentBasis === 'volume')).toBe(true);
    // El conteo de triángulos sigue disponible aparte (12 por cubo)
    expect(seg.regions.map((r) => r.triangleCount)).toEqual([12, 12]);
  });

  it('la cifra no cambia al subdividir la malla', async () => {
    const once = subdivide(twoCubes);
    const twice = subdivide(once);
    const seg = await detectStructuralRegions(sceneObject('dos-sub', twice));
    expect(seg.regions).toHaveLength(2);
    expect(sorted(seg.regions.map((r) => r.percentOfModel))).toEqual([88.89, 11.11]);
    expect(sorted(seg.regions.map((r) => r.triangleCount))).toEqual([192, 192]);
  });

  it('si una región no es cerrada, todas se miden por área de superficie', () => {
    // Cubo de 20 (cerrado) y cubo de 10 al que le falta una cara (abierto)
    const open: MeshData = { ...twoCubes, indices: twoCubes.indices.slice(0, twoCubes.indices.length - 6) };
    const graph = buildTriangleAdjacencyGraph(open, 28);
    const bigTris = Array.from({ length: 12 }, (_, i) => i);
    const smallTris = Array.from({ length: 10 }, (_, i) => 12 + i);
    const share = regionShares(open, graph, [bigTris, smallTris]);
    expect(share.basis).toBe('area');
    // 2400 mm² y 500 mm² (cinco caras de 100)
    expect(share.percents[0]).toBeCloseTo((2400 / 2900) * 100, 2);
    expect(share.percents[1]).toBeCloseTo((500 / 2900) * 100, 2);
    expect(share.percents[0] + share.percents[1]).toBeCloseTo(100, 6);
  });

  it('las cifras suman exactamente 100 tras redondear a dos decimales (mayor resto)', () => {
    const w = (n: number) => Array.from({ length: n }, (_, i) => i);
    // Tres cubos iguales: 33,33 + 33,33 + 33,34
    const cube = twoCubes.indices.slice(0, 36);
    const three: MeshData = merge([
      { positions: twoCubes.positions, indices: cube },
      { positions: twoCubes.positions.map((v, i) => (i % 3 === 0 ? v + 50 : v)), indices: cube },
      { positions: twoCubes.positions.map((v, i) => (i % 3 === 0 ? v + 100 : v)), indices: cube },
    ]);
    const graph = buildTriangleAdjacencyGraph(three, 28);
    const share = regionShares(three, graph, [w(12), w(12).map((t) => t + 12), w(12).map((t) => t + 24)]);
    expect(share.basis).toBe('volume');
    expect(share.percents.reduce((s, p) => s + p, 0)).toBeCloseTo(100, 9);
    expect(sorted(share.percents)).toEqual([33.34, 33.33, 33.33]);
  });

  it('una pieza de un solo cuerpo partida en regiones (abiertas entre sí) se mide por área', async () => {
    const w = await initManifoldEngine();
    const base = w.Manifold.cube([30, 10, 30], true);
    const tower = w.Manifold.cylinder(21, 6, 6, 48).rotate([-90, 0, 0]).translate([0, 4, 0]);
    const body = base.add(tower);
    const mesh = manifoldToMeshData(body);
    for (const m of [base, tower, body]) m.delete();
    const seg = await detectStructuralRegions(sceneObject('torre', mesh));
    expect(seg.regions.length).toBeGreaterThan(1);
    expect(seg.regions.every((r) => r.percentBasis === 'area')).toBe(true);
    expect(seg.regions.reduce((s, r) => s + r.percentOfModel, 0)).toBeCloseTo(100, 6);
  });
});

describe('cuerpos huecos: la cavidad se descuenta del cuerpo que la encierra', () => {
  /** Cubo de `outer` con una cavidad cerrada centrada de `inner` (dos cáscaras, la interior hacia adentro). */
  async function hollowCube(outer: number, inner: number): Promise<MeshData> {
    const w = await initManifoldEngine();
    const a = w.Manifold.cube([outer, outer, outer], true);
    const b = w.Manifold.cube([inner, inner, inner], true);
    const hollow = a.subtract(b);
    const mesh = manifoldToMeshData(hollow);
    for (const m of [a, b, hollow]) m.delete();
    return mesh;
  }
  const looseCube = async (size: number, at: number): Promise<MeshData> => {
    const w = await initManifoldEngine();
    const c = w.Manifold.cube([size, size, size], true).translate([at, 0, 0]);
    const mesh = manifoldToMeshData(c);
    c.delete();
    return mesh;
  };
  const byShare = (seg: Awaited<ReturnType<typeof detectStructuralRegions>>) => sorted(seg.regions.map((r) => r.percentOfModel));

  it('cubo de 20 con cavidad de 10 y un cubo de 10 suelto: 87,5 / 12,5 / 0 (7000 y 1000 mm³)', async () => {
    const mesh = merge([await hollowCube(20, 10), await looseCube(10, 40)]);
    const seg = await detectStructuralRegions(sceneObject('hueco', mesh));
    expect(seg.regions).toHaveLength(3);
    expect(seg.regions.every((r) => r.percentBasis === 'volume')).toBe(true);
    expect(byShare(seg)).toEqual([87.5, 12.5, 0]);
  });

  it('caja de 20 con hueco de 18, sola: el cuerpo 100 % y la cavidad 0 %', async () => {
    const seg = await detectStructuralRegions(sceneObject('caja-hueca', await hollowCube(20, 18)));
    expect(seg.regions).toHaveLength(2);
    expect(seg.regions.every((r) => r.percentBasis === 'volume')).toBe(true);
    expect(byShare(seg)).toEqual([100, 0]);
  });

  it('la cifra con cavidad no cambia al subdividir', async () => {
    const mesh = subdivide(subdivide(merge([await hollowCube(20, 10), await looseCube(10, 40)])));
    const seg = await detectStructuralRegions(sceneObject('hueco-sub', mesh));
    expect(seg.regions).toHaveLength(3);
    expect(byShare(seg)).toEqual([87.5, 12.5, 0]);
  });

  it('una cavidad sin cuerpo que la encierre (cáscara invertida suelta) pasa todo a área', () => {
    const cube = twoCubes.indices.slice(0, 36);
    const flipped = new Uint32Array(cube.length);
    for (let t = 0; t < cube.length; t += 3) flipped.set([cube[t], cube[t + 2], cube[t + 1]], t);
    const mesh = merge([
      { positions: twoCubes.positions, indices: cube },
      { positions: twoCubes.positions.map((v, i) => (i % 3 === 0 ? v + 50 : v)), indices: flipped },
    ]);
    const graph = buildTriangleAdjacencyGraph(mesh, 28);
    const share = regionShares(mesh, graph, [Array.from({ length: 12 }, (_, i) => i), Array.from({ length: 12 }, (_, i) => 12 + i)]);
    expect(share.basis).toBe('area');
    expect(share.percents).toEqual([50, 50]);
  });
});
