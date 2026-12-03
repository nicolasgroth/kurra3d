/**
 * @file src/engine/zones/__tests__/zoneFloat32.test.ts
 * @description Pieza fijada a la precisión de la malla que se entrega (criterio 12 de «Dividir por zonas»): la pieza
 * sale de una relectura en float32, con las astillas que esa relectura separa descartadas e informadas; una cavidad
 * interior real (cuerpo de volumen negativo grande) no es una astilla y se conserva; y releer la malla de la pieza
 * fijada da los mismos cuerpos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../manifoldKernel';
import { settleToFloat32 } from '../zoneCutExecute';

describe('pieza fijada a float32', () => {
  it('conserva una cavidad interior y releer su malla da los mismos cuerpos', async () => {
    const wasm = await initManifoldEngine();
    const outer = wasm.Manifold.cube([20, 20, 20], true);
    const inner = wasm.Manifold.cube([10, 10, 10], true).translate([0.1, 0.2, 0.3]);
    const hollow = outer.subtract(inner);
    outer.delete();
    inner.delete();
    const discarded = { count: 0, volume: 0 };
    const settled = settleToFloat32(wasm, hollow, 1, discarded);
    expect(discarded.count).toBe(0);
    expect(settled.volume()).toBeCloseTo(8000 - 1000, 6);
    const volumes = (m: ReturnType<typeof meshDataToManifold>) => {
      const comps = m.decompose();
      const v = comps.map((c) => c.volume()).sort((a, b) => a - b);
      for (const c of comps) c.delete();
      return v;
    };
    const before = volumes(settled);
    expect(before).toHaveLength(2);
    expect(before[0]).toBeCloseTo(-1000, 6);
    const back = meshDataToManifold(wasm, manifoldToMeshData(settled));
    expect(volumes(back)).toEqual(before);
    back.delete();
    settled.delete();
  });
});
