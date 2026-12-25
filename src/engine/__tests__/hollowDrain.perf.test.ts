/**
 * @file src/engine/__tests__/hollowDrain.perf.test.ts
 * @description Rendimiento del orificio de drenaje en bases delgadas bajo un tallo o una columna, donde el hueco mide menos
 * de 1 mm de alto y la búsqueda llegó a tardar 95 s. Referencia antes de revisar la pieza: 5 a 7 s con el ahuecado
 * incluido. Tiene umbrales en milisegundos, así que corre solo con `npm run test:perf`.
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

describe('rendimiento del orificio de drenaje', () => {
  it.each<[string, (W: Wasm) => Manifold]>([['copa de base 5 mm', cup], ['trofeo de placa 5 mm', trophy]])('%s: a lo más el doble que ahuecar sin orificio', async (_, build) => {
    const wasm = await initManifoldEngine();
    const up = build(wasm).rotate([-90, 0, 0]);
    const obj = makeObject('pieza', manifoldToMeshData(up));
    up.delete();
    const timed = async (drainHole: boolean) => {
      const t0 = performance.now();
      const { drained } = await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2.2, drainHole, drainHoleRadius: 4 });
      expect(drained).toBe(drainHole);
      return performance.now() - t0;
    };
    await timed(false);
    const closed = await timed(false), open = await timed(true);
    expect(open).toBeLessThan(2 * closed);
    expect(open).toBeLessThan(12_000);
  }, 60_000);
});
