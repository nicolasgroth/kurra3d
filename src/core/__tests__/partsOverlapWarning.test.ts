/**
 * @file src/core/__tests__/partsOverlapWarning.test.ts
 * @description Aviso `PARTS_OVERLAP` de Separar (`../operations/partsOverlapWarning.ts`): sale con un cruce de verdad;
 * no sale si las partes solo se tocan, sobre el tope, si la unión falla ni si el cálculo lanza (Manifold que no carga),
 * y en ese caso Separar entrega las mismas piezas que el motor de siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../engine';
import type { SceneObject, Vec3 } from '../../types/kura';
import { measureEngineContext } from '../operations/measureOperations';
import { splitDisconnected } from '../operations/partOperations';
import { partsOverlapWarning } from '../operations/partsOverlapWarning';
import { addBox, resetStore, store } from '../../store/__tests__/storeTestUtils';

const failing = vi.hoisted(() => ({ on: false }));
vi.mock('../../engine/measure/realVolume', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../engine/measure/realVolume')>();
  return {
    ...real,
    computeRealVolume: (...args: Parameters<typeof real.computeRealVolume>) =>
      failing.on ? Promise.reject(new Error('Manifold no cargó')) : real.computeRealVolume(...args),
  };
});

/** Dos cubos de 10 mm combinados sin unión (el segundo en `offset`). */
async function twoCubes(offset: Vec3): Promise<SceneObject> {
  const a = await addBox(10, [0, 0, 0]);
  const b = await addBox(10, offset);
  const combined = store().combineObjects([a.id, b.id], 'Cubos');
  if (!combined) throw new Error('No se pudo combinar');
  return combined;
}

beforeEach(() => resetStore());
afterEach(() => {
  failing.on = false;
});

describe('PARTS_OVERLAP', () => {
  it('cruce de verdad: 2 partes y lo que suman de más, en mundo', async () => {
    const obj = await twoCubes([5, 1, 2]);
    expect((await partsOverlapWarning(obj))?.params).toEqual({ count: 2, extraMm3: 360 });
    expect((await partsOverlapWarning({ ...obj, scale: [2, 1, 1] }))?.params).toEqual({ count: 2, extraMm3: 720 });
  });

  it('partes que solo se tocan (solape de 1e-4 mm): sin aviso', async () => {
    const obj = await twoCubes([10 - 1e-4, 0, 0]);
    expect(await partsOverlapWarning(obj)).toBeNull();
  });

  it('sobre el tope: sin aviso', async () => {
    const obj = await twoCubes([5, 1, 2]);
    expect(await partsOverlapWarning(obj, { limits: { maxShells: 1, maxTriangles: 10, maxPairs: 10 } })).toBeNull();
  });

  it('la unión falla: sin aviso', async () => {
    const obj = await twoCubes([5, 1, 2]);
    const union = () => {
      throw new Error('union');
    };
    expect(await partsOverlapWarning(obj, { union })).toBeNull();
  });

  it('el cálculo lanza (Manifold no carga): sin aviso, y Separar entrega las piezas igual', async () => {
    const obj = await twoCubes([5, 1, 2]);
    failing.on = true;
    expect(await partsOverlapWarning(obj)).toBeNull();
    const expected = await engine.splitDisconnectedParts(obj);
    const out = await splitDisconnected(measureEngineContext(), obj);
    expect(out.pieceCount).toBe(2);
    expect(out.parts.map((p) => Array.from(p.mesh.positions))).toEqual(expected.map((p) => Array.from(p.mesh.positions)));
    expect(out.change.warnings ?? []).toEqual([]);
  });
});
