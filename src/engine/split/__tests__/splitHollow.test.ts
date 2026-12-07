/**
 * @file src/engine/split/__tests__/splitHollow.test.ts
 * @description Dividir conserva el hueco de un modelo ahuecado, con Manifold real. Una caja de 60 mm con pared de 5 mm
 * cortada en 2 y en 2×2×2, y una caja con la cavidad entera dentro de una celda: cada pieza es una malla cerrada, la
 * suma de volúmenes cuadra con el modelo sin `ASSEMBLY_VOLUME_MISMATCH`, el espesor de pared medido con rayos es el
 * del modelo y el plan previo informa las mismas piezas y uniones que la ejecución. Una cavidad nunca es pieza ni
 * fragmento. Los conectores dejan la pared mínima hasta la cavidad o la unión queda para pegar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../manifoldKernel';
import type { EngineWarning } from '../../engineErrors';
import { ASSEMBLY_LIMITS } from '../../operationLimits';
import { isMeshClosed } from '../../repair/meshTopology';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitPlanOptions, type BedSplitResult, type SplitConnectorOptions } from '..';
import { capsules } from '../assemblyConnectors';
import { worldPositions } from '../assemblyVoxels';
import { buildBodies, type Cell } from '../splitBodies';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

type Box = { min: Vec3; max: Vec3 };
const BED = { widthMm: 250, depthMm: 250, heightMm: 250 };
const boxVolume = (b: Box) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
const cubeAt = (b: Box) => w.Manifold.cube([0, 1, 2].map((a) => b.max[a] - b.min[a]) as Vec3, false).translate(b.min);

/** Caja `outer` con la cavidad cerrada `hole`, como objeto de escena (posición 0: malla = mundo). */
function hollowBox(outer: Box, hole: Box) {
  const o = cubeAt(outer);
  const h = cubeAt(hole);
  const m = o.subtract(h);
  const mesh = manifoldToMeshData(m);
  [o, h, m].forEach((x) => x.delete());
  return { obj: makeObject('caja-hueca', mesh), volume: boxVolume(outer) - boxVolume(hole) };
}

/** Coordenadas (en el eje `axis`) donde la recta paralela a ese eje por `at` cruza la malla mundial, ordenadas. */
function rayHits(pos: ArrayLike<number>, idx: ArrayLike<number>, axis: number, at: Vec3): number[] {
  const [u, v] = [0, 1, 2].filter((k) => k !== axis);
  const out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const A = idx[t] * 3, B = idx[t + 1] * 3, C = idx[t + 2] * 3;
    const d = (pos[B + u] - pos[A + u]) * (pos[C + v] - pos[A + v]) - (pos[C + u] - pos[A + u]) * (pos[B + v] - pos[A + v]);
    if (Math.abs(d) < 1e-12) continue;
    const pu = at[u] - pos[A + u], pv = at[v] - pos[A + v];
    const s = (pu * (pos[C + v] - pos[A + v]) - pv * (pos[C + u] - pos[A + u])) / d;
    const r = (pv * (pos[B + u] - pos[A + u]) - pu * (pos[B + v] - pos[A + v])) / d;
    if (s < 0 || r < 0 || s + r > 1) continue;
    out.push(pos[A + axis] + s * (pos[B + axis] - pos[A + axis]) + r * (pos[C + axis] - pos[A + axis]));
  }
  return out.sort((p, q) => p - q);
}

/** Tramos de material de cada pieza (mundo) a lo largo de la recta: largo de cada par de cruces. */
function materialSpans(res: BedSplitResult, axis: number, at: Vec3): number[] {
  const spans: number[] = [];
  for (const p of res.parts) {
    const hits = rayHits(worldPositions(p.mesh, p.assembly.position, p.assembly.rotation), p.mesh.indices, axis, at);
    expect(hits.length % 2).toBe(0);
    for (let i = 0; i < hits.length; i += 2) spans.push(hits[i + 1] - hits[i]);
  }
  return spans;
}

/** Cuerpos de la malla con su volumen con signo (la cavidad sale negativa). */
function bodyVolumes(mesh: MeshData): number[] {
  const m = meshDataToManifold(w, mesh);
  const comps = m.decompose();
  const out = comps.map((c) => c.volume());
  [m, ...comps].forEach((x) => x.delete());
  return out.sort((p, q) => q - p);
}

async function split(
  obj: ReturnType<typeof hollowBox>['obj'], opts: BedSplitPlanOptions, connector: SplitConnectorOptions | null = null, bed = BED,
) {
  const plan = await planBedSplit(obj, bed, { connector, allowRotation: false, ...opts });
  const res = await executeBedSplitGeometry(obj, plan, { labels: 'none' });
  return { plan, res };
}

/** Lo común a toda división de un modelo hueco: piezas cerradas, volumen que cuadra, plan = ejecución. */
function expectSound(plan: Awaited<ReturnType<typeof split>>['plan'], res: BedSplitResult, volume: number) {
  expect(Math.abs(res.sourceVolumeMm3 - volume)).toBeLessThan(1e-6 * volume);
  let total = res.clearanceVolumeMm3 + res.engravedVolumeMm3;
  for (const p of res.parts) {
    expect(isMeshClosed(p.mesh.positions, p.mesh.indices)).toBe(true);
    expect(p.volumeMm3).toBeGreaterThan(0);
    total += p.volumeMm3;
  }
  expect(Math.abs(100 * (total - volume) / volume)).toBeLessThanOrEqual(ASSEMBLY_LIMITS.volumeTolerancePct);
  expect(res.assembly?.closure.volumeErrorPct).not.toBeNull();
  expect(res.warnings.some((x: EngineWarning) => x.code === 'ASSEMBLY_VOLUME_MISMATCH')).toBe(false);
  expect(res.assembly?.warnings.some((x: EngineWarning) => x.code === 'ASSEMBLY_VOLUME_MISMATCH') ?? false).toBe(false);
  expect(plan.occupancy?.exact).toBe(true);
  expect(plan.occupancy?.pieces).toBe(res.parts.length);
  expect(plan.occupancy?.joints).toBe(res.joints.length);
}

// Caja de 60 mm con pared de 5 mm (cavidad de 50 mm).
const OUTER: Box = { min: [-30, 0, -30], max: [30, 60, 30] };
const HOLE: Box = { min: [-25, 5, -25], max: [25, 55, 25] };
const WALL = 5;

describe('Dividir conserva el hueco: caja de pared conocida', () => {
  it('cortada en 2 por el hueco (rejilla): dos piezas abiertas de pared 5 mm', async () => {
    const { obj, volume } = hollowBox(OUTER, HOLE);
    const { plan, res } = await split(obj, { axes: ['x'], planePositions: { x: [0] } }, null, { ...BED, widthMm: 45 });
    expect(plan.manual).not.toBe(true);
    expect(res.parts).toHaveLength(2);
    expectSound(plan, res, volume);
    for (const [axis, at] of [[0, [0, 44.7, 17.3]], [1, [-12.3, 0, 17.3]], [2, [12.3, 44.7, 0]]] as const) {
      const spans = materialSpans(res, axis, [...at] as Vec3);
      expect(spans.length).toBeGreaterThan(0);
      for (const s of spans) expect(s).toBeCloseTo(WALL, 3);
    }
  }, 60_000);

  it('cortada en 2×2×2 (cortes a mano): ocho esquinas de pared 5 mm', async () => {
    const { obj, volume } = hollowBox(OUTER, HOLE);
    const { plan, res } = await split(obj, { manualCuts: [{ axis: 'x', positionMm: 0 }, { axis: 'y', positionMm: 30 }, { axis: 'z', positionMm: 0 }] });
    expect(res.parts).toHaveLength(8);
    expectSound(plan, res, volume);
    for (const [axis, at] of [[0, [0, 44.7, 17.3]], [1, [-12.3, 0, 17.3]], [2, [12.3, 14.7, 0]]] as const) {
      for (const s of materialSpans(res, axis, [...at] as Vec3)) expect(s).toBeCloseTo(WALL, 3);
    }
  }, 120_000);

  it('con la cavidad entera dentro de una celda: esa pieza la conserva cerrada', async () => {
    // Caja de 100 × 60 × 60 con una cavidad de 35 × 50 × 50 en la mitad izquierda (pared 5 mm); corte en X = 0.
    const outer: Box = { min: [-50, 0, -30], max: [50, 60, 30] };
    const hole: Box = { min: [-45, 5, -25], max: [-10, 55, 25] };
    const { obj, volume } = hollowBox(outer, hole);
    const { plan, res } = await split(obj, { manualCuts: [{ axis: 'x', positionMm: 0 }] });
    expect(res.parts).toHaveLength(2);
    expectSound(plan, res, volume);
    const left = res.parts.find((p) => p.bounds.max[0] < 1)!;
    const right = res.parts.find((p) => p.bounds.min[0] > -1)!;
    // La izquierda lleva la cavidad: un cuerpo positivo y la cáscara negativa del hueco, del volumen del hueco.
    const vols = bodyVolumes(left.mesh);
    expect(vols).toHaveLength(2);
    expect(vols[1]).toBeCloseTo(-boxVolume(hole), 3);
    expect(left.volumeMm3).toBeCloseTo(50 * 60 * 60 - boxVolume(hole), 1);
    expect(right.volumeMm3).toBeCloseTo(50 * 60 * 60, 1);
    // Pared medida: 5 mm hacia afuera en Y y Z; en X, 5 mm al exterior y 10 mm hasta la cara de corte.
    const along = (axis: number, at: Vec3) => {
      const hits = rayHits(worldPositions(left.mesh, left.assembly.position, left.assembly.rotation), left.mesh.indices, axis, at);
      return hits.slice(1).map((v, i) => v - hits[i]);
    };
    expect(along(1, [-27.3, 0, 7.3]).map((d) => Math.round(d * 1000) / 1000)).toEqual([5, 50, 5]);
    expect(along(2, [-27.3, 30.3, 0]).map((d) => Math.round(d * 1000) / 1000)).toEqual([5, 50, 5]);
    expect(along(0, [0, 30.3, 7.3]).map((d) => Math.round(d * 1000) / 1000)).toEqual([5, 35, 10]);
  }, 60_000);
});

describe('una cavidad nunca es pieza ni fragmento', () => {
  it('buildBodies devuelve la cavidad con el cuerpo que la encierra, sin avisos de fragmento', () => {
    // Celda 0: cubo de 20 mm con una cavidad de 4 mm (64 mm³, bajo el umbral de fragmento). Celda 1: un trocito de
    // 27 mm³ sin contacto, que sigue la regla de siempre (se conserva con su aviso).
    const cube = w.Manifold.cube([20, 20, 20]);
    const hole = w.Manifold.cube([4, 4, 4]).translate([8, 8, 8]);
    const hollow = cube.subtract(hole);
    const small = w.Manifold.cube([3, 3, 3]).translate([25, 5, 5]);
    [cube, hole].forEach((m) => m.delete());
    const cells: Array<{ cell: Cell; m: Manifold }> = [{ cell: [0, 0, 0], m: hollow }, { cell: [1, 0, 0], m: small }];
    const warnings: EngineWarning[] = [];
    const { bodies, cache } = buildBodies(w, cells, [[0, 20, 40], [0, 20], [0, 20]], {
      minFragmentMm3: 2000, usable: [200, 200, 200], codeOf: (c) => `A${c[0] + 1}`,
    }, warnings);
    try {
      expect(bodies.size).toBe(2);
      const list = [...bodies.values()].sort((p, q) => p.cell[0] - q.cell[0]);
      expect(list.map((b) => b.code)).toEqual(['A1', 'A2']);
      expect(list[0].m.volume()).toBeCloseTo(8000 - 64, 6);
      const parts = list[0].m.decompose();
      expect(parts.map((p) => p.volume()).sort((p, q) => q - p).map((v) => Math.round(v))).toEqual([8000, -64]);
      parts.forEach((p) => p.delete());
      expect(warnings.map((x) => x.code)).toEqual(['SPLIT_FRAGMENT_KEPT']);
      expect(warnings[0].params.code).toBe('A2');
    } finally {
      cache.dispose();
      for (const b of bodies.values()) b.m.delete();
    }
  });
});

/** Distancia de un punto a una caja (0 si está dentro). */
function pointBoxDistance(p: Vec3, b: Box): number {
  return Math.hypot(...[0, 1, 2].map((a) => Math.max(b.min[a] - p[a], 0, p[a] - b.max[a])));
}

/** Menor pared (mm) entre las cápsulas de los conectores y la caja de la cavidad. */
function wallToHole(res: BedSplitResult, hole: Box): number {
  let wall = Infinity;
  for (const cap of capsules(res.joints)) {
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      wall = Math.min(wall, pointBoxDistance([0, 1, 2].map((a) => cap.p[a] + (cap.q[a] - cap.p[a]) * t) as Vec3, hole) - cap.r);
    }
  }
  return wall;
}

describe('los conectores respetan el hueco', () => {
  // Caja de 80 mm; el corte en Y = 15 pasa por el piso macizo, a 5 mm bajo la cavidad (desde Y = 20): un alojamiento
  // sobre la cavidad la invadiría. Con la cavidad de 60 mm (anillo de 10 mm) los conectores caben en el anillo; con la
  // de 72 mm (anillo de 4 mm) no caben y la unión queda para pegar con su aviso.
  const outer: Box = { min: [-40, 0, -40], max: [40, 80, 40] };
  const roomy: Box = { min: [-30, 20, -30], max: [30, 60, 30] };
  const tight: Box = { min: [-36, 20, -36], max: [36, 60, 36] };
  const types: SplitConnectorOptions[] = [
    { type: 'dowel', size: 4, depth: 6, tolerance: 0.25, count: 2 },
    { type: 'loose-dowel', size: 3, depth: 6, tolerance: 0.2, count: 2 },
    { type: 'peg', size: 4, depth: 6, tolerance: 0.25, count: 2 },
    { type: 'dovetail', size: 4, depth: 6, tolerance: 0.25, count: 1 },
    { type: 'magnet', size: 3, depth: 3, tolerance: 0.1, count: 2 },
  ];
  const cavityKept = (res: BedSplitResult, hole: Box) => {
    const top = res.parts.find((p) => p.bounds.min[1] > 10)!;
    expect(bodyVolumes(top.mesh).filter((v) => v < 0).map((v) => Math.round(v))).toEqual([-boxVolume(hole)]);
  };
  for (const connector of types) {
    it(`${connector.type}: con espacio, ninguno queda con menos pared que la mínima hasta la cavidad`, async () => {
      const { obj, volume } = hollowBox(outer, roomy);
      const { plan, res } = await split(obj, { manualCuts: [{ axis: 'y', positionMm: 15 }] }, connector);
      expectSound(plan, res, volume);
      expect(res.joints.map((j) => j.kind)).toEqual(['connector']);
      expect(res.joints[0].connectorCenters.length).toBeGreaterThan(0);
      expect(wallToHole(res, roomy)).toBeGreaterThanOrEqual(ASSEMBLY_LIMITS.minWallMm);
      cavityKept(res, roomy);
    }, 60_000);

    it(`${connector.type}: sin pared que alcance, la unión queda para pegar con su aviso`, async () => {
      const { obj, volume } = hollowBox(outer, tight);
      const { plan, res } = await split(obj, { manualCuts: [{ axis: 'y', positionMm: 15 }] }, connector);
      expectSound(plan, res, volume);
      expect(res.joints.map((j) => j.kind)).toEqual(['glue']);
      expect(res.joints[0].connectorCenters).toEqual([]);
      expect(res.warnings.some((x) => x.code === 'SPLIT_JOINT_NO_CONNECTOR' && x.params.label === res.joints[0].label)).toBe(true);
      cavityKept(res, tight);
    }, 60_000);
  }
});
