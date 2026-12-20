/**
 * @file src/engine/measure/__tests__/realVolumeFatal.test.ts
 * @description Volumen real ante un módulo de Manifold inservible (`../realVolume.ts`): un error fatal del WASM o
 * `ENGINE_OUT_OF_MEMORY` se relanza (para que el guardia descarte el módulo); cualquier otro error deja
 * la suma como aproximada (`limit`: no se llegó a comprobar el cruce).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { EngineError } from '../../engineErrors';
import { initManifoldEngine } from '../../manifoldKernel';
import { concat } from '../../split/__tests__/crossedShellsFixtures';
import { realVolumeWith } from '../realVolume';

let mesh: MeshData;
beforeAll(async () => {
  const w = await initManifoldEngine();
  const a = w.Manifold.cube([10, 10, 10], false);
  const b = w.Manifold.cube([10, 10, 10], false).translate([5, 1, 2]);
  mesh = concat([{ m: a }, { m: b }]);
  a.delete();
  b.delete();
});

/** Módulo simulado cuyo primer uso (armar la malla de Manifold) lanza `err`. */
const throwingWasm = (err: unknown) =>
  ({
    Mesh: class {
      constructor() {
        throw err;
      }
    },
  }) as unknown as ManifoldToplevel;

const runtimeError = () => {
  const e = new Error('unreachable');
  e.name = 'RuntimeError';
  return e;
};

describe('Volumen real con el módulo inservible', () => {
  it('error fatal del WASM: se relanza', () => {
    const err = runtimeError();
    expect(() => realVolumeWith(throwingWasm(err), mesh)).toThrow(err);
  });

  it('memoria del WASM agotada (ENGINE_OUT_OF_MEMORY): se relanza', () => {
    expect(() => realVolumeWith(throwingWasm(new EngineError('ENGINE_OUT_OF_MEMORY')), mesh)).toThrow(EngineError);
  });

  it('otro error: aproximado con la suma, sin relanzar; no se comprobó el cruce (limit, «podrían cruzarse»)', () => {
    const r = realVolumeWith(throwingWasm(new Error('otro')), mesh);
    expect(r.kind).toBe('limit');
    expect(r.sumMm3).toBeCloseTo(2000, 6);
  });
});
