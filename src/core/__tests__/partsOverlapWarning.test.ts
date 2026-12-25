/**
 * @file src/core/__tests__/partsOverlapWarning.test.ts
 * @description Aviso `PARTS_OVERLAP` de Separar (`../operations/partsOverlapWarning.ts`): sale con un cruce de verdad;
 * no sale si las partes solo se tocan, sobre el tope, si la unión falla ni si el cálculo lanza (Manifold que no carga),
 * y en ese caso Separar entrega las mismas piezas que el motor de siempre; un error que deja inservible el módulo se
 * relanza y el guardia lo descarta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../engine';
import { initManifoldEngine, isManifoldReady, runGuardedEngineOperation } from '../../engine/manifoldLifecycle';
import type { SceneObject, UnitSystem, Vec3 } from '../../types/kura';
import { formatVolume } from '../../utils/units';
import { measureEngineContext } from '../operations/measureOperations';
import { splitDisconnected } from '../operations/partOperations';
import { partsOverlapWarning } from '../operations/partsOverlapWarning';
import { localizeWarnings } from '../../store/operationErrors';
import { addBox, resetStore, store } from '../../store/__tests__/storeTestUtils';

const failing = vi.hoisted(() => ({ on: false, fatal: false }));
vi.mock('../../engine/measure/realVolume', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../engine/measure/realVolume')>();
  return {
    ...real,
    computeRealVolume: (...args: Parameters<typeof real.computeRealVolume>) =>
      failing.fatal ? Promise.reject(Object.assign(new Error('unreachable'), { name: 'RuntimeError' }))
        : failing.on ? Promise.reject(new Error('Manifold no cargó')) : real.computeRealVolume(...args),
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
afterEach(async () => {
  failing.on = false;
  failing.fatal = false;
  await initManifoldEngine();
});

describe('PARTS_OVERLAP', () => {
  it('cruce de verdad: 2 partes y lo que suman de más, en mundo', async () => {
    const obj = await twoCubes([5, 1, 2]);
    expect((await partsOverlapWarning(obj))?.params).toEqual({ count: 2, extraMm3: 360 });
    expect((await partsOverlapWarning({ ...obj, scale: [2, 1, 1] }))?.params).toEqual({ count: 2, extraMm3: 720 });
  });

  it('el texto sale en la unidad elegida; el parámetro y el mensaje de los comandos siguen en mm³', async () => {
    const warning = (await partsOverlapWarning(await twoCubes([5, 1, 2])))!;
    const text = (unit: UnitSystem, w = warning) => localizeWarnings('es', [w], unit)[0];
    expect(text('mm')).toBe('2 partes se cruzan: juntas suman 360 mm³ más que el modelo.');
    expect(text('cm')).toBe('2 partes se cruzan: juntas suman 0,36 cm³ más que el modelo.');
    expect(text('in')).toContain(formatVolume(360, 'in', 'es'));
    expect(engine.localizeEngineWarning('en', warning)).toBe('2 parts intersect: together they add up to 360 mm³ more than the model.');
    // Muy chico para la unidad: nunca «0».
    const tiny = { ...warning, params: { count: 2, extraMm3: 0.01 } };
    expect(text('in', tiny)).toMatch(/suman < 0,0*1 in³ más/);
    expect(warning.params).toEqual({ count: 2, extraMm3: 360 });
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

  it('módulo inservible (error fatal del WASM): se relanza y el guardia descarta el módulo', async () => {
    const obj = await twoCubes([5, 1, 2]);
    failing.fatal = true;
    await expect(partsOverlapWarning(obj)).rejects.toMatchObject({ name: 'RuntimeError' });
    expect(isManifoldReady()).toBe(true);
    await expect(runGuardedEngineOperation(() => partsOverlapWarning(obj))).rejects.toMatchObject({ name: 'RuntimeError' });
    expect(isManifoldReady()).toBe(false);
  });
});
