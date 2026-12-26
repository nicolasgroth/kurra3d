/**
 * @file src/engine/__tests__/hollowDrain.perf.test.ts
 * @description Rendimiento del orificio de drenaje en bases delgadas bajo un tallo o una columna, donde el hueco mide menos
 * de 1 mm de alto y la búsqueda llegó a tardar 95 s. El tope es 1,5 veces lo que tardaba antes de medir por dónde pasa
 * una bola de 0,8 mm, dicho en veces lo que tarda ahuecar sin orificio para que no dependa de la máquina. Tiene umbrales en milisegundos, así que corre solo con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import { hollowMeshDetailed } from '../hollow';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { makeObject } from './geometryTestUtils';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;

const cup = (W: Wasm): Manifold => W.Manifold.union([
  W.Manifold.cylinder(5, 30, 30, 96), W.Manifold.cylinder(41, 4, 4, 48).translate([0, 0, 4.5]), W.Manifold.cylinder(40, 12, 30, 96).translate([0, 0, 45]),
]);
const trophy = (W: Wasm): Manifold => W.Manifold.union([
  W.Manifold.cube([60, 60, 5], true).translate([0, 0, 2.5]), W.Manifold.cylinder(40, 5, 5, 48).translate([0, 0, 4]), W.Manifold.cube([30, 30, 30], true).translate([0, 0, 58]),
]);

/** La copa del aviso de la rendija: girada, su base solo deja una lámina delgada. */
const thinCup = (W: Wasm): Manifold => W.Manifold.union([
  W.Manifold.cylinder(5, 28, 28, 48), W.Manifold.cylinder(44, 4, 4, 48).translate([0, 0, 4]), W.Manifold.cylinder(40, 10, 30, 48).translate([0, 0, 46]),
]);
/** El orificio cae primero en una esquina que solo da a una rendija y hay que buscarle otro lugar: el caso más lento. */
const plate = (W: Wasm): Manifold => W.Manifold.union([
  W.Manifold.cube([60, 60, 5], true).translate([0, 0, 2.5]), W.Manifold.cylinder(40.5, 5, 5, 64).translate([0, 0, 4.5]), W.Manifold.cube([30, 30, 30], true).translate([0, 0, 59.5]),
]);

/** Dos huecos que no admiten el radio pedido: se busca otro para cada uno y se comprueba en los dos. */
const pair = (W: Wasm): Manifold => W.Manifold.union([
  W.Manifold.cube([24, 24, 30], true).translate([0, 0, 20]), ...[[-8, -8], [8, -8], [-8, 8], [8, 8]].map(([x, y]) => W.Manifold.cylinder(5.5, 3.6, 3.6, 48).translate([x, y, 0])),
  W.Manifold.cylinder(30, 2, 2, 48).translate([0, 0, 34]), W.Manifold.cylinder(15, 10, 10, 48).translate([0, 0, 63]),
]);

describe('rendimiento del orificio de drenaje', () => {
  // Lo que tardaba antes, en veces lo que tarda ahuecar sin orificio: 1,18, 1,19, 1,09, 1,11, 1,28 y 1,93; por 1,5.
  it.each<[string, (W: Wasm) => Manifold, number, number]>([
    ['copa de base 5 mm', cup, 0, 1.77], ['trofeo de placa 5 mm', trophy, 0, 1.78], ['copa de base r28', thinCup, 0, 1.64],
    ['copa de base r28 girada 25°', thinCup, 25, 1.67], ['trofeo de columna de 40,5 mm', plate, 0, 1.92],
    ['caja con pies y hongo, dos huecos', pair, 0, 2.9],
  ])('%s: a lo más 1,5 veces lo que tardaba', async (_, build, degrees, most) => {
    const wasm = await initManifoldEngine();
    const up = build(wasm).rotate([-90, 0, 0]);
    const obj = { ...makeObject('pieza', manifoldToMeshData(up)), rotation: [(degrees * Math.PI) / 180, 0, 0] as [number, number, number] };
    up.delete();
    const timed = async (drainHole: boolean) => {
      const t0 = performance.now();
      const { drained } = await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2.2, drainHole, drainHoleRadius: 4 });
      expect(drained).toBe(drainHole);
      return performance.now() - t0;
    };
    await timed(false);
    // La mejor de dos corridas: otra cosa en el equipo puede atrasar una.
    const best = async (drainHole: boolean) => Math.min(await timed(drainHole), await timed(drainHole));
    const closed = await best(false), open = await best(true);
    expect(open).toBeLessThan(most * closed);
    expect(open).toBeLessThan(12_000);
  }, 60_000);
});
