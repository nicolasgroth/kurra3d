/**
 * @file src/engine/__tests__/hollowDrain.test.ts
 * @description Orificio de drenaje del ahuecado, medido sobre la pieza en su pose de impresión (malla de mundo):
 * centrado en la zona más baja del hueco, vertical y por la cara que mira a la cama. Cubos con cifras exactas (caras
 * laterales enteras, volumen quitado = π·r²·pared), giros de 90°, 180° y 30°, escala no uniforme y espejada, pisos en L
 * y en anillo, islas, piso inclinado, varias cavidades y el polo de una esfera.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import type { MeshData, SceneObject, Vec3 } from '../../types/kura';
import { hollowMeshDetailed } from '../hollow';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { applyTransformToMesh, computeMeshStats, createPrimitiveMesh } from '../primitives';
import { makeObject } from './geometryTestUtils';

const D90 = Math.PI / 2;
type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;

const worldOf = (obj: SceneObject, mesh: MeshData) => applyTransformToMesh(mesh, [0, 0, 0], obj.rotation, obj.scale);

/** Área de los triángulos de `m` que yacen en el plano `eje = valor` (mm²). */
function planeArea(m: MeshData, axis: number, value: number): number {
  const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
  let area = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const c = [0, 1, 2].map((k) => [0, 1, 2].map((j) => m.positions[m.indices[t + k] * 3 + j]));
    if (!c.every((p) => Math.abs(p[axis] - value) < 0.01)) continue;
    area += Math.abs((c[1][u] - c[0][u]) * (c[2][v] - c[0][v]) - (c[2][u] - c[0][u]) * (c[1][v] - c[0][v])) / 2;
  }
  return area;
}

function boxOf(m: MeshData) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i++) {
    min[i % 3] = Math.min(min[i % 3], m.positions[i]);
    max[i % 3] = Math.max(max[i % 3], m.positions[i]);
  }
  return { min, max };
}

/** Las 6 caras de la caja de mundo: [xMin, xMax, yMin, yMax, zMin, zMax]. */
function faces(m: MeshData): number[] {
  const b = boxOf(m);
  return [0, 1, 2].flatMap((k) => [planeArea(m, k, b.min[k]), planeArea(m, k, b.max[k])]);
}

interface Drained {
  /** Malla de mundo con el orificio, sin trasladar. */
  world: MeshData;
  /** Orificios en la sección de la base (mundo). */
  holes: Awaited<ReturnType<typeof openingsOf>>;
  /** Cajas (mundo) de los pedazos que quitó el orificio. */
  chips: ReturnType<typeof boxOf>[];
  removed: number;
  cavityCount: number;
}

/** Ahueca con y sin orificio y mide la diferencia en el mundo. */
async function drain(obj: SceneObject, wallThickness: number, radius: number): Promise<Drained> {
  const W = await initManifoldEngine();
  const closed = await hollowMeshDetailed(obj, { enabled: true, wallThickness });
  const open = await hollowMeshDetailed(obj, { enabled: true, wallThickness, drainHole: true, drainHoleRadius: radius });
  expect(computeMeshStats(open.mesh).isManifold).toBe(true);
  // La resta se hace sin girar (las caras planas calzan exactas) y se mide girada.
  const scaled = (mesh: MeshData) => meshDataToManifold(W, applyTransformToMesh(mesh, [0, 0, 0], [0, 0, 0], obj.scale));
  const a = scaled(closed.mesh), b = scaled(open.mesh);
  const diff = a.subtract(b);
  const parts = diff.decompose();
  try {
    const world = worldOf(obj, open.mesh);
    const chips = parts.filter((p) => p.volume() > 0.5)
      .map((p) => boxOf(applyTransformToMesh(manifoldToMeshData(p), [0, 0, 0], obj.rotation, [1, 1, 1])));
    return { world, chips, holes: await openingsOf(world, 2 * radius + 0.2), removed: a.volume() - b.volume(), cavityCount: open.cavityCount };
  } finally {
    for (const m of [a, b, diff, ...parts]) m.delete();
  }
}

/** Orificios que se ven en la sección horizontal a 0,8 mm de la base (contornos interiores de hasta `maxWidth` mm). */
async function openingsOf(world: MeshData, maxWidth: number) {
  const W = await initManifoldEngine();
  const m = meshDataToManifold(W, world);
  const up = m.rotate([90, 0, 0]);
  const section = up.slice(boxOf(world).min[1] + 0.8);
  try {
    const area = (p: number[][]) => p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - q[1] * p[(i + 1) % p.length][0], 0) / 2;
    return section.toPolygons().filter((p) => area(p) < 0).map((p) => {
      const span = (k: number) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))];
      const [x0, x1] = span(0), [y0, y1] = span(1);
      return { x: (x0 + x1) / 2, z: -(y0 + y1) / 2, width: x1 - x0, depth: y1 - y0 };
    }).filter((h) => h.width <= maxWidth);
  } finally {
    for (const h of [m, up, section]) h.delete();
  }
}

/** Sólido de motor como objeto de escena; `build` dibuja con Z arriba (ejes del usuario). */
async function solid(build: (W: Wasm) => Manifold, over: Partial<SceneObject> = {}): Promise<SceneObject> {
  const W = await initManifoldEngine();
  const m = build(W);
  const up = m.rotate([-90, 0, 0]);
  try {
    return makeObject('pieza', manifoldToMeshData(up), over);
  } finally {
    m.delete();
    up.delete();
  }
}

const cube = async (over: Partial<SceneObject> = {}, size: Vec3 = [40, 40, 40]) =>
  makeObject('cubo', await createPrimitiveMesh('box', { width: size[0], height: size[1], depth: size[2] }), over);

const holeVolume = (r: number, wall: number) => Math.PI * r * r * wall;
const near = (value: number, expected: number, tol: number) => {
  expect(value).toBeGreaterThan(expected - tol);
  expect(value).toBeLessThan(expected + tol);
};

describe('drenaje: piso plano', () => {
  it('cubo de 40 con los valores por defecto (pared 2,2, radio 4): centrado en el piso, laterales enteras', async () => {
    const r = await drain(await cube(), 2.2, 4);
    const [x0, x1, floor, top, z0, z1] = faces(r.world);
    for (const side of [x0, x1, z0, z1, top]) near(side, 1600, 0.5);
    near(1600 - floor, Math.PI * 16, Math.PI * 16 * 0.05);
    near(r.removed, holeVolume(4, 2.2), holeVolume(4, 2.2) * 0.05);
    expect(r.holes).toHaveLength(1);
    near(r.holes[0].x, 0, 0.05);
    near(r.holes[0].z, 0, 0.05);
  }, 60_000);

  it.each<[string, Vec3]>([
    ['90° en X', [D90, 0, 0]], ['180° en X', [Math.PI, 0, 0]], ['-90° en X', [-D90, 0, 0]],
    ['90° en Z', [0, 0, D90]], ['180° en Z', [0, 0, Math.PI]],
    ['90° en X y 90° en Z', [D90, 0, D90]],
  ])('caja de 40 × 60 × 30 girada %s: sale por la cara que mira a la cama', async (_name, rotation) => {
    const obj = await cube({ rotation }, [40, 60, 30]);
    const whole = faces(worldOf(obj, obj.mesh));
    const r = await drain(obj, 2, 4);
    const f = faces(r.world);
    f.forEach((area, k) => near(whole[k] - area, k === 2 ? Math.PI * 16 : 0, k === 2 ? 2.6 : 0.5));
    near(r.removed, holeVolume(4, 2), holeVolume(4, 2) * 0.05);
  }, 60_000);

  it.each<[string, Vec3, Vec3]>([
    ['no uniforme', [2, 1, 0.75], [0, 0, 0]],
    ['espejada en Y', [1, -1, 1], [0, 0, 0]],
    ['espejada en X, girada 180° en X', [-1.5, 1, 1], [Math.PI, 0, 0]],
  ])('escala %s: centrado en el piso de mundo y redondo', async (_name, scale, rotation) => {
    const obj = await cube({ scale, rotation });
    const whole = faces(worldOf(obj, obj.mesh));
    const r = await drain(obj, 2, 4);
    faces(r.world).forEach((area, k) => near(whole[k] - area, k === 2 ? Math.PI * 16 : 0, k === 2 ? 2.6 : 0.5));
    near(r.holes[0].x, 0, 0.05);
    near(r.holes[0].width, 8, 0.1);
    near(r.holes[0].depth, 8, 0.1);
  }, 60_000);

  it('cubo de 200 (grilla gruesa del offset): sigue centrado', async () => {
    const r = await drain(await cube({}, [200, 120, 200]), 2, 4);
    near(r.holes[0].x, 0, 1);
    near(r.holes[0].z, 0, 1);
    for (const k of [0, 1, 4, 5]) near(faces(r.world)[k], 24_000, 0.5);
  }, 120_000);
});

describe('drenaje: pisos que no son un rectángulo', () => {
  it('piso en L: dentro de la L, en su rincón más ancho, sin tocar las paredes', async () => {
    const L = (W: Wasm) => W.CrossSection.ofPolygons([[0, 0], [60, 0], [60, 14], [14, 14], [14, 60], [0, 60]]).extrude(30);
    const r = await drain(await solid(L), 2, 3);
    // Quita justo el piso: ni una pared lateral mordida.
    near(r.removed, holeVolume(3, 2), holeVolume(3, 2) * 0.05);
    expect(r.holes).toHaveLength(1);
  }, 60_000);

  it('piso en anillo: sobre el anillo y no en el agujero del medio', async () => {
    const ring = (W: Wasm) => W.Manifold.cylinder(30, 30, 30, 96).subtract(W.Manifold.cylinder(40, 14, 14, 96).translate([0, 0, -5]));
    const r = await drain(await solid(ring), 2, 4);
    expect(r.holes).toHaveLength(1);
    near(Math.hypot(r.holes[0].x, r.holes[0].z), 22, 1.5);
    near(r.removed, holeVolume(4, 2), holeVolume(4, 2) * 0.05);
  }, 60_000);

  it('mesa de cuatro patas (el piso más bajo son cuatro islas): un orificio centrado en una pata', async () => {
    const table = (W: Wasm) => {
      const legs = [[0, 0], [46, 0], [0, 46], [46, 46]].map(([x, y]) => W.Manifold.cube([14, 14, 31]).translate([x, y, 0]));
      return W.Manifold.union([W.Manifold.cube([60, 60, 15]).translate([0, 0, 30]), ...legs]);
    };
    const r = await drain(await solid(table), 2, 3);
    expect(r.holes).toHaveLength(1);
    near(Math.abs(r.holes[0].x), 23, 0.1);
    near(Math.abs(r.holes[0].z), 23, 0.1);
    near(r.removed, holeVolume(3, 2), holeVolume(3, 2) * 0.05);
  }, 60_000);
});

describe('drenaje: zona más baja sin piso plano', () => {
  it('caja girada 30°: vertical respecto de la cama, en la mitad de la arista más baja', async () => {
    const obj = await cube({ rotation: [0, 0, Math.PI / 6] }, [40, 30, 50]);
    const r = await drain(obj, 2, 3);
    const low = boxOf(r.world);
    expect(r.chips).toHaveLength(1);
    const hole = r.chips[0];
    // La arista baja corre a lo largo de Z: el orificio va a su mitad y toca la esquina baja del hueco.
    near((hole.min[2] + hole.max[2]) / 2, (low.min[2] + low.max[2]) / 2, 0.1);
    near(hole.max[2] - hole.min[2], 6, 0.1);
    // Vertical: lo quitado cabe en el ancho del cilindro, y sale por abajo.
    expect(hole.max[0] - hole.min[0]).toBeLessThanOrEqual(6.02);
    expect(hole.min[1]).toBeLessThan(low.min[1] + 0.5 + 3 * Math.tan(Math.PI / 6) + 1e-3);
    expect(hole.max[1]).toBeLessThan((low.min[1] + low.max[1]) / 2);
    // La arista más baja del hueco queda dentro del orificio (por ahí sale todo).
    const closed = await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2 });
    const W = await initManifoldEngine();
    const m = meshDataToManifold(W, worldOf(obj, closed.mesh));
    const shells = m.decompose();
    const cavity = boxOf(manifoldToMeshData(shells.find((s) => s.volume() < 0)!));
    for (const s of [m, ...shells]) s.delete();
    expect(hole.max[1]).toBeGreaterThan(cavity.min[1]);
  }, 60_000);

  it('piso inclinado 3°: al fondo, con el orificio entero dentro del piso', async () => {
    const obj = await cube({ rotation: [0, 0, (3 * Math.PI) / 180] });
    const r = await drain(obj, 2, 4);
    const thin = await drain(obj, 2, 1);
    // Sin morder la pared lateral: el volumen quitado es el del piso (más el derrame del piso inclinado).
    near(r.removed, holeVolume(4, 2), holeVolume(4, 2) * 0.08);
    near(r.holes[0].z, 0, 0.2);
    // Del lado bajo (giro +Z baja el extremo −X), pegado a la pared.
    expect(r.holes[0].x).toBeLessThan(-13);
    expect(thin.holes[0].x).toBeLessThan(-15);
  }, 60_000);

  it('esfera: por el polo, igual que siempre, y con la pieza apoyada en la cama', async () => {
    const mesh = await createPrimitiveMesh('sphere', { radius: 20, segments: 64 });
    for (const rotation of [[0, 0, 0], [Math.PI, 0, 0], [D90, 0, 0], [0.7, 0, 0.4]] as Vec3[]) {
      const obj = makeObject('esfera', mesh, { rotation });
      const r = await drain(obj, 2, 3);
      const before = boxOf(worldOf(obj, obj.mesh)), after = boxOf(r.world);
      const [hole, ...others] = r.holes;
      expect(others).toHaveLength(0);
      near(hole.width, 6, 0.1);
      near(hole.x, (before.min[0] + before.max[0]) / 2, 0.1);
      near(hole.z, (before.min[2] + before.max[2]) / 2, 0.1);
      // La pieza no se corre hacia los lados ni queda flotando al perder el casquete.
      near(after.min[1], before.min[1], 0.01);
      near(after.min[0], before.min[0], 0.01);
      near(after.max[2], before.max[2], 0.01);
    }
  }, 120_000);

  it('dos huecos: un orificio por hueco, cada uno centrado en el suyo', async () => {
    const dumbbell = (W: Wasm) => W.Manifold.union([
      W.Manifold.cube([30, 30, 30]), W.Manifold.cube([30, 30, 30]).translate([50, 0, 0]), W.Manifold.cube([30, 3, 3]).translate([25, 13.5, 13.5]),
    ]);
    const r = await drain(await solid(dumbbell), 2, 4);
    expect(r.cavityCount).toBe(2);
    expect(r.holes).toHaveLength(2);
    expect(r.holes.map((h) => Math.round(h.x)).sort((a, b) => a - b)).toEqual([-25, 25]);
    for (const h of r.holes) near(h.z, 0, 0.05);
    near(r.removed, 2 * holeVolume(4, 2), 2 * holeVolume(4, 2) * 0.05);
  }, 60_000);

  it('hueco con material suelto adentro (la pieza ya traía un vacío): un solo orificio, en el piso', async () => {
    const withVoid = (W: Wasm) => W.Manifold.cube([60, 60, 60], true).subtract(W.Manifold.cube([12, 12, 12], true));
    const r = await drain(await solid(withVoid), 3, 4);
    expect(r.holes).toHaveLength(1);
    near(r.holes[0].x, 0, 0.05);
    near(r.removed, holeVolume(4, 3), holeVolume(4, 3) * 0.05);
  }, 60_000);
});
