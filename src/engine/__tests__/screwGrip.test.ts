/**
 * @file src/engine/__tests__/screwGrip.test.ts
 * @description Agarre medido en la malla: coincide con el que dan las medidas de la rosca (nunca más), también en roscas de
 * recipiente; distingue piezas separadas o al revés; y un tope de un solo lado no cuenta como agarre. Con las piezas modificadas, qué responde la comprobación entre dos objetos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { describe, expect, it } from 'vitest';
import { checkScrewFitObjects } from '../../core/operations/screwContainerOperations';
import type { SceneObject } from '../../types/kura';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { buildScrewContainerSolids, resolveScrewContainer } from '../screwContainer';
import { screwGrip } from '../screwGrip';
import { maxGrippingClearanceMm } from '../threadGrip';
import { createMetricThread, isoHeadHeight, resolveThreadOptions, type ThreadRequest } from '../threads';
import { M8, m8Bolt, m8Nut, modifiedPairs, movedBy, SEATED_MM, threadObject } from './screwFitCases';

const round = (v: number) => Math.round(v * 100) / 100;

/** Rosca con el eje en Z, `z` más arriba. */
async function solid(options: ThreadRequest, z = 0): Promise<Manifold> {
  const wasm = await initManifoldEngine();
  return meshDataToManifold(wasm, await createMetricThread(options)).rotate([90, 0, 0]).translate([0, 0, z]);
}

describe('agarre medido en la malla', () => {
  it.each([[3, 0.5], [8, 1.25], [8, 0.5], [20, 2.5]])('M%i paso %f: el límite cae a 0,02 mm del que dan las medidas, y nunca pasado', async (diameterMm, pitchMm) => {
    const nut = { kind: 'nut', diameterMm, pitchMm, lengthMm: 0.8 * diameterMm } as const;
    const limit = maxGrippingClearanceMm(resolveThreadOptions({ ...nut, clearanceMm: 1.5 }));
    const bolt = await solid({ ...nut, kind: 'bolt', lengthMm: 2.5 * diameterMm });
    const seat = Math.ceil((isoHeadHeight(diameterMm) + 1) / pitchMm) * pitchMm;
    const gripWith = async (clearanceMm: number) => screwGrip(bolt, await solid({ ...nut, clearanceMm: round(clearanceMm) }, seat), pitchMm);
    expect(await gripWith(limit - 0.02)).toBe('grips');
    expect(await gripWith(limit + 0.01)).toBe('loose');
    expect(await gripWith(limit + 0.05)).toBe('loose');
  }, 30_000);

  it.each([[{}], [{ starts: 3 }], [{ turns: 1 }], [{ starts: 4, pitchMm: 2 }], [{ innerDiameterMm: 15 }], [{ base: 'square' as const }]])('recipiente y tapa %j: agarran; al revés, lo dice', async (options) => {
    const wasm = await initManifoldEngine();
    const { body, lid, layout } = buildScrewContainerSolids(wasm, { ...resolveScrewContainer(options), grip: 'none' });
    expect(screwGrip(body, lid, layout.profile.leadMm)).toBe('grips');
    expect(screwGrip(lid, body, layout.profile.leadMm)).toBe('swapped');
  }, 30_000);

  it('una varilla con cabeza en un agujero liso avellanado no agarra: el tope es de un solo lado', async () => {
    const { Manifold } = await initManifoldEngine();
    const rod = Manifold.cylinder(30, 4, 4, 64).add(Manifold.cylinder(5, 7, 7, 64));
    const block = Manifold.cube([30, 30, 20], true).translate([0, 0, 13]).subtract(Manifold.cylinder(30, 4.3, 4.3, 64)).subtract(Manifold.cylinder(6, 7.5, 7.5, 64));
    expect(rod.intersect(block).volume()).toBeCloseTo(0, 6);
    expect(screwGrip(rod, block, 1.25)).toBe('loose');
  });

  it('una pieza larga que agarra solo al final también cuenta', async () => {
    const { Manifold } = await initManifoldEngine();
    const bolt = await solid({ ...M8, kind: 'bolt', lengthMm: 60, includeHead: false });
    const threaded = Manifold.cube([20, 20, 10], true).translate([0, 0, 55]).subtract(await solid({ ...M8, kind: 'hole', lengthMm: 60 }));
    const smooth = Manifold.cube([20, 20, 50], true).translate([0, 0, 25]).subtract(Manifold.cylinder(60, 4.6, 4.6, 64));
    expect(screwGrip(bolt, smooth, M8.pitchMm)).toBe('loose');
    expect(screwGrip(bolt, threaded.add(smooth), M8.pitchMm)).toBe('grips');
  }, 30_000);
});

describe('comprobación entre dos objetos', () => {
  const fitOf = async (male: SceneObject, female: SceneObject, leadMm: number = M8.pitchMm) => checkScrewFitObjects(male, female, { leadMm, axis: 'z' });

  it.each([1, 0.35])('piezas modificadas o mal puestas, con %f mm de holgura', async (clearanceMm) => {
    for (const { name, male, female, status, checked } of await modifiedPairs(clearanceMm)) {
      const { fit } = await fitOf(male, female);
      expect({ name, status: fit.status, checked: fit.checked, fits: fit.fits }).toEqual({ name, status, checked, fits: status === 'ok' });
    }
  }, 60_000);

  it('perno y tuerca sin tocar: enroscan con holgura normal y justo en el límite; con más, no, y avisan', async () => {
    const bolt = await m8Bolt();
    for (const clearanceMm of [0.35, 0.7]) {
      expect(await fitOf(bolt, await m8Nut(clearanceMm))).toMatchObject({ fit: { status: 'ok', fits: true, checked: 'pieces' }, warnings: [] });
    }
    expect(await fitOf(bolt, await m8Nut(0.71))).toMatchObject({ fit: { status: 'loose', fits: false }, warnings: [{ code: 'THREAD_LOW_GRIP' }] });
  }, 30_000);

  it('dos roscas de otra medida o del mismo tipo no son pareja; dos tuercas tampoco', async () => {
    const bolt = await m8Bolt();
    const [nut, m10] = [await m8Nut(0.35), await threadObject({ kind: 'nut', diameterMm: 10, pitchMm: 1.5, lengthMm: 8, clearanceMm: 0.35 })];
    for (const [male, female] of [[bolt, movedBy(m10, [60, 0, 0])], [bolt, bolt], [nut, nut]]) {
      expect((await fitOf(male, female)).fit).toMatchObject({ status: 'mismatch', fits: false });
    }
  }, 30_000);

  it('una tuerca apenas puesta en la punta no se da por enroscada en las piezas', async () => {
    const tip = 5.3 + 25;
    const [bolt, block] = [await m8Bolt(), (await modifiedPairs(0.35))[0].female];
    // El bloque empieza 1 mm sobre su base: quedan 0,4 mm de rosca adentro.
    const { fit } = await fitOf(bolt, movedBy(block, [0, tip - 1.4 - SEATED_MM, 0]));
    expect(fit).toMatchObject({ status: 'unchecked', fits: false, checked: 'none' });
  }, 30_000);
});
