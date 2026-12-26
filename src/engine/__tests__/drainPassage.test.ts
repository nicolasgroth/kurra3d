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
import { localizeEngineWarning } from '../engineErrors';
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
    // El orificio, en el punto más bajo de la cámara de la izquierda, que es la que queda abajo: su cara o su arista.
    const { min } = cavity.boundingBox();
    const a = (deg * Math.PI) / 180;
    const at: [number, number] = [(deg % 90 === 0 ? -20 : -30) * Math.cos(a) + (deg === 90 ? 0 : 10) * Math.sin(a), 0];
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

  it.each([3, 4, 5, 8])('hueco de %d mm de alto sin vaciar: cuenta también las capas junto al piso y al techo', async (tall) => {
    const W = await initManifoldEngine();
    // Un hueco ancho y bajo, unido al del orificio por un canal de 0,4 mm.
    const wide = W.Manifold.cube([50, 50, tall], true).translate([0, 0, 20 + tall / 2]);
    const cavity = W.Manifold.union([W.Manifold.cube([8, 8, 6], true).translate([0, 0, 3]), W.Manifold.cylinder(15, 0.2, 0.2, 16).translate([0, 0, 5.5]), wide]);
    try {
      const { count, volumeMm3 } = poolsLeft(W, cavity, { at: [0, 0], radiusMm: 3, startZ: -Infinity, floorZ: 0, topZ: 2 }, 2);
      expect(count).toBe(1);
      // A lo más media altura de corte (0,15 mm) de más o de menos por cara.
      expect(Math.abs(volumeMm3 / 2500 - tall)).toBeLessThan(0.3);
    } finally {
      wide.delete();
      cavity.delete();
    }
  });

  it('repisa sobre una columna delgada: el volumen avisado es el de la pieza cerrada', async () => {
    const shelf = await solid((W) => W.Manifold.union([
      W.Manifold.cube([50, 50, 14], true).translate([0, 0, 7]), rod(W, 2.5, 21, 13), W.Manifold.cube([70, 70, 8], true).translate([0, 0, 37]),
    ]));
    const inside = await volumeAbove(shelf.mesh, 33) - await volumeAbove((await hollow(shelf, 2.2, false)).mesh, 33);
    expect(inside).toBeGreaterThan(14_000);
    expect(Math.abs(pooled(await hollow(shelf, 2.2)) / inside - 1)).toBeLessThan(0.05);
  }, 60_000);

  it('troncos de cono girados: ninguna altura corta el hueco por un contorno que se pierde al juntar sus partes', async () => {
    // Medidas exactas: con otras el `offset` de Manifold no falla. Radio de abajo y de arriba, alto, z y x.
    const cones: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [9.527991841793057, 14.958885015900659, 12.055654843363751, 0, -0.9750948240864532],
      [4.162583157961528, 6.535135859407083, 9.290217827675034, 11.555654843363751, -0.8340902188020247],
      [3.891385188741323, 8.510867175418356, 12.288207779772677, 20.345872671038784, -0.7570503753409956],
      [13.508683287775462, 6.440017642192551, 5.533392467784412, 32.13408045081146, -1.8874848079343722],
    ];
    const piece = await solid((W) => {
      const m = W.Manifold.union(cones.map(([r, top, tall, z, x]) => W.Manifold.cylinder(tall, r, top, 48).translate([x, 0, z])));
      const { min, max } = m.boundingBox();
      return m.translate([-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2, -min[2]]);
    });
    const tilted = { ...piece, rotation: [(-22.3338955698227 * Math.PI) / 180, 0, (-14.733052577233433 * Math.PI) / 180] as Vec3 };
    const r = await hollowMeshDetailed(tilted, { enabled: true, wallThickness: 1.4, drainHole: true, drainHoleRadius: 4.3 });
    expect(r.drained).toBe(true);
    expect(pooled(r)).toBe(0);
  }, 60_000);

  it.each([1, 2, 7, 60])('si Manifold falla en la llamada %d a `offset`, sale ese error y no queda nada sin liberar', async (failing) => {
    const W = await initManifoldEngine();
    const cavity = W.Manifold.union([-6, 6].map((x) => W.Manifold.cube([8, 8, 20], true).translate([x, 0, 10])));
    const section = cavity.slice(1);
    const proto = Object.getPrototypeOf(section) as { offset: (...args: unknown[]) => unknown };
    const { offset } = proto;
    let calls = 0;
    proto.offset = function (this: unknown, ...args: unknown[]) {
      if (++calls === failing) throw new Error('falla a propósito');
      return offset.apply(this, args);
    };
    try {
      // Un objeto borrado dos veces da otro error y tapa el primero.
      expect(() => poolsLeft(W, cavity, { at: [-6, 0], radiusMm: 3, startZ: -Infinity, floorZ: 0, topZ: 2 }, 2)).toThrow('falla a propósito');
    } finally {
      proto.offset = offset;
      section.delete();
      cavity.delete();
    }
  });

  it('el texto del aviso dice el mismo espesor que la constante', () => {
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as const) {
      const text = localizeEngineWarning(lang, { code: 'HOLLOW_DRAIN_POOLS', params: { count: 1, pooledMm3: 100 } });
      expect(text.replaceAll(',', '.')).toContain(String(MIN_PASSAGE_MM));
    }
  });

  it('trofeo de placa delgada: el orificio va bajo la columna, no en una esquina del piso que solo da a una rendija', async () => {
    const r = await hollow(await solid((W) => W.Manifold.union([
      W.Manifold.cube([60, 60, 5], true).translate([0, 0, 2.5]), rod(W, 5, 40.5, 4.5, 5, 64), W.Manifold.cube([30, 30, 30], true).translate([0, 0, 59.5]),
    ])), 2.2);
    expect(r.drained).toBe(true);
    expect(r.warnings).toEqual([]);
  }, 60_000);
});
