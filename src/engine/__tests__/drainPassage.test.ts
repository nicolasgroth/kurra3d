/**
 * @file src/engine/__tests__/drainPassage.test.ts
 * @description Orificio de drenaje: un paso de menos de 0,8 mm de espesor no vacía lo que tiene detrás, esté como esté
 * inclinado; uno ancho sí. Lo que queda se compara con el volumen del hueco medido aparte, cortando la pieza cerrada, y en
 * una base delgada el orificio va donde llega a lo que hay arriba.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import type { SceneObject, Vec3 } from '../../types/kura';
import { MIN_PASSAGE_MM, poolsLeft } from '../drainPools';
import { hollowMeshDetailed } from '../hollow';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { makeObject } from './geometryTestUtils';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;

const rod = (W: Wasm, r: number, tall: number, z: number, top = r, segments = 48) => W.Manifold.cylinder(tall, r, top, segments).translate([0, 0, z]);
/** Copa de base r28, tallo r4 y boca r10→30. Con pared 2,3 el hueco de la base mide `baseMm` − 4,6 de alto. */
const cup = (baseMm: number) => (W: Wasm) => W.Manifold.union([rod(W, 28, baseMm, 0), rod(W, 4, 44, baseMm - 1), rod(W, 10, 40, baseMm + 41, 30)]);

async function solid(build: (W: Wasm) => Manifold, tiltDeg = 0): Promise<SceneObject> {
  const m = build(await initManifoldEngine()), up = m.rotate([-90, 0, 0]);
  try {
    return { ...makeObject('pieza', manifoldToMeshData(up)), rotation: [(tiltDeg * Math.PI) / 180, 0, 0] as Vec3 };
  } finally {
    m.delete();
    up.delete();
  }
}

const hollow = (obj: SceneObject, wallThickness: number, drainHole = true) =>
  hollowMeshDetailed(obj, { enabled: true, wallThickness, drainHole, drainHoleRadius: 4 });

const pooled = (r: Awaited<ReturnType<typeof hollow>>): number =>
  Number(r.warnings.find((w) => w.code === 'HOLLOW_DRAIN_POOLS')?.params.pooledMm3 ?? 0);

/** Volumen (mm³) de la pieza sobre `z` de su base, sin girarla. */
async function volumeAbove(mesh: SceneObject['mesh'], z: number): Promise<number> {
  const m = meshDataToManifold(await initManifoldEngine(), mesh), above = m.trimByPlane([0, 1, 0], z);
  try {
    return above.volume();
  } finally {
    m.delete();
    above.delete();
  }
}

describe('Orificio de drenaje: el paso se mide por su espesor', () => {
  it('copa girada 25°: entre el orificio y el tallo hay una lámina de 0,3 mm, y avisa todo lo que queda arriba', async () => {
    const obj = await solid(cup(5), 25);
    // Hueco del tallo y de la boca, medido en la pieza cerrada: lo macizo menos lo que queda, sobre la base.
    const inside = await volumeAbove(obj.mesh, 5) - await volumeAbove((await hollow(obj, 2.3, false)).mesh, 5);
    expect(inside).toBeGreaterThan(36_000);
    const left = pooled(await hollow(obj, 2.3));
    expect(Math.abs(left / inside - 1)).toBeLessThan(0.05);
  }, 60_000);

  it('la misma copa sin girar: el orificio va bajo el tallo y se vacía entera', async () => {
    const r = await hollow(await solid(cup(5)), 2.3);
    expect(r.drained).toBe(true);
    expect(r.warnings).toEqual([]);
  }, 60_000);

  it('la misma copa girada con un paso de 1,2 mm en la base sí se vacía', async () => {
    const r = await hollow(await solid(cup(5.8), 25), 2.3);
    expect(r.drained).toBe(true);
    // En el borde de abajo del piso de la boca, que también está inclinado, queda un resto de verdad.
    expect(pooled(r)).toBeLessThan(200);
  }, 60_000);

  /** Dos cámaras de 20 mm unidas por una rendija de `slit` mm de espesor, giradas `deg`: de lado a lado (0) o una sobre otra (90). */
  async function leftBehind(slit: number, deg: number): Promise<number> {
    const W = await initManifoldEngine();
    const chambers = W.Manifold.union([
      W.Manifold.cube([20, 20, 20], true).translate([-20, 0, 0]), W.Manifold.cube([20, 20, 20], true).translate([20, 0, 0]),
      W.Manifold.cube([24, 16, slit], true).translate([0, 0, slit / 2 - 10]),
    ]);
    const cavity = chambers.rotate([0, -deg, 0]);
    // El orificio, en el fondo de la cámara de la izquierda, que es la que queda abajo.
    const { min } = cavity.boundingBox();
    const a = (deg * Math.PI) / 180;
    const at: [number, number] = [-20 * Math.cos(a) + 10 * Math.sin(a), 0];
    try {
      return poolsLeft(W, cavity, { at, radiusMm: 3, startZ: -Infinity, floorZ: min[2], topZ: min[2] + 6 }, 2).volumeMm3;
    } finally {
      chambers.delete();
      cavity.delete();
    }
  }

  it.each([0, 10, 22.5, 45, 67.5, 80, 90])('rendija inclinada %d°: bajo 0,8 mm cierra el paso, y una de 1,2 no', async (deg) => {
    expect(MIN_PASSAGE_MM).toBe(0.8);
    expect(Math.abs(await leftBehind(MIN_PASSAGE_MM - 0.05, deg) / 8000 - 1)).toBeLessThan(0.05);
    expect(await leftBehind(1.2, deg)).toBeLessThan(400);
  });

  it('trofeo de placa delgada: el orificio va bajo la columna, no en una esquina del piso que solo da a una rendija', async () => {
    const r = await hollow(await solid((W) => W.Manifold.union([
      W.Manifold.cube([60, 60, 5], true).translate([0, 0, 2.5]), rod(W, 5, 40.5, 4.5, 5, 64), W.Manifold.cube([30, 30, 30], true).translate([0, 0, 59.5]),
    ])), 2.2);
    expect(r.drained).toBe(true);
    expect(r.warnings).toEqual([]);
  }, 60_000);
});
