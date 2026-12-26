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
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { buildScrewContainerSolids, resolveScrewContainer, screwContainerFit } from '../screwContainer';
import { unscrewSteps } from '../screwFit';
import { screwGrip } from '../screwGrip';
import { maxGrippingClearanceMm } from '../threadGrip';
import { createMetricThread, isoHeadHeight, resolveThreadOptions, type ThreadRequest } from '../threads';
import { makeObject } from './geometryTestUtils';
import { M8, m8Block, m8Bolt, m8Hole, m8Nut, modifiedPairs, movedBy, reshaped, SEATED_MM, threadObject, uncheckedPairs } from './screwFitCases';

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

  it.each([[{}], [{ starts: 3 }], [{ turns: 1 }], [{ turns: 1, pitchMm: 2 }], [{ turns: 1, pitchMm: 3 }], [{ starts: 4, pitchMm: 2 }], [{ innerDiameterMm: 15 }], [{ base: 'square' as const }]])('recipiente y tapa %j: agarran; al revés, lo dice', async (options) => {
    const wasm = await initManifoldEngine();
    const { body, lid, layout } = buildScrewContainerSolids(wasm, { ...resolveScrewContainer(options), grip: 'none' });
    expect(screwGrip(body, lid, layout.profile.leadMm)).toBe('grips');
    expect(screwGrip(lid, body, layout.profile.leadMm)).toBe('swapped');
  }, 30_000);

  it('al crear un recipiente con tanta holgura que la rosca no se alcanza, no dice que enrosca', async () => {
    expect(await screwContainerFit({ pitchMm: 2, turns: 1 })).toMatchObject({ status: 'ok', fits: true });
    expect(await screwContainerFit({ radialClearanceMm: 1 })).toMatchObject({ status: 'loose', fits: false });
    expect(await screwContainerFit({ pitchMm: 2, radialClearanceMm: 0.6 })).toMatchObject({ status: 'loose', fits: false });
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

  it.each([[5, 0.8, 4], [8, 1.25, 6.25], [12, 1.75, 8.75], [20, 2.5, 12.5], [36, 4, 24], [64, 6, 42]])('M%i: la tuerca apoyada en la cabeza del perno, a %f mm de paso, enrosca', async (diameterMm, pitchMm, y) => {
    const bolt = await threadObject({ kind: 'bolt', diameterMm, pitchMm, lengthMm: 2.5 * diameterMm, clearanceMm: 0, includeHead: true });
    const nut = (clearanceMm?: number) => threadObject({ kind: 'nut', diameterMm, pitchMm, lengthMm: 0.8 * diameterMm, clearanceMm }, y);
    expect((await fitOf(bolt, await nut(), pitchMm)).fit).toMatchObject({ status: 'ok', fits: true, checked: 'pieces' });
    if (diameterMm < 36) expect((await fitOf(bolt, await nut(1.5), pitchMm)).fit).toMatchObject({ status: 'loose', fits: false });
  }, 60_000);

  it('un bloque ya taladrado apoyado en la cabeza también, y uno corrido 1 mm o fuera de fase choca', async () => {
    const [bolt, block] = [await m8Bolt(), await m8Block(0.35)];
    const at = (x: number, y: number) => fitOf(bolt, movedBy(block, [x, y - SEATED_MM, 0]));
    expect((await at(0, 6.25)).fit).toMatchObject({ status: 'ok', checked: 'pieces' });
    expect((await at(1, 10)).fit.status).toBe('interference');
    expect((await at(0, 10 + 0.6)).fit.status).toBe('interference');
  }, 30_000);

  it('corrido hacia un lado, un agujero que no agarra sigue sin agarrar, y uno bueno sigue bueno', async () => {
    const bolt = await m8Bolt();
    const status = async (clearanceMm: number, x: number, z: number) => (await fitOf(bolt, movedBy(await m8Block(clearanceMm), [x, 0, z]))).fit.status;
    for (const [clearanceMm, x, z] of [[0.75, 0.1, 0], [0.8, 0, 0.2], [0.85, 0.3, 0], [0.85, 0.2, 0.2], [0.9, 0.4, 0]]) {
      expect(await status(clearanceMm, x, z), `${clearanceMm} corrido ${x}/${z}`).toBe('loose');
    }
    for (const [x, z] of [[0.1, 0], [0.1, 0.1], [0.2, 0]]) expect(await status(0.6, x, z), `0.6 corrido ${x}/${z}`).toBe('ok');
  }, 60_000);

  it('M30 apoyada con el redondeo de la posición (millonésimas dentro de la cabeza): no es un choque', async () => {
    const size = { diameterMm: 30, pitchMm: 3.5 };
    const bolt = await threadObject({ ...size, kind: 'bolt', lengthMm: 75, clearanceMm: 0, includeHead: true });
    const nut = await threadObject({ ...size, kind: 'nut', lengthMm: 24 });
    // La cabeza mide 18,7 mm: la tuerca se gira lo que sube de más sobre un paso entero, para quedar en fase.
    const turned = { ...nut, rotation: [0, ((18.7 % 3.5) / 3.5) * 2 * Math.PI, 0] as [number, number, number] };
    const status = async (y: number) => (await fitOf(bolt, movedBy(turned, [0, y, 0]), size.pitchMm)).fit.status;
    expect([await status(18.7), await status(18.69999695), await status(18.69)]).toEqual(['ok', 'ok', 'interference']);
  }, 60_000);

  it('un agujero sin restar, con un perno del que no se conocen las medidas o escalado: sin comprobar, no un choque', async () => {
    const [bolt, hole] = [await m8Bolt(), await m8Hole(0.35)];
    for (const male of [{ ...bolt, parametric: undefined }, { ...bolt, scale: [1.001, 1.001, 1.001] as [number, number, number] }]) {
      expect((await fitOf(male, hole)).fit).toMatchObject({ status: 'unchecked', checked: 'none', maxInterferenceMm3: 0 });
    }
  });

  it('un perno unido a una placa corrida hacia un lado: el eje se busca también en la hembra', async () => {
    const { Manifold } = await initManifoldEngine();
    const [bolt, nut] = [await m8Bolt(), await m8Nut(0.35)];
    const joined = Manifold.union([Manifold.cube([60, 4, 20]).translate([-5, 0, -10]), meshDataToManifold(await initManifoldEngine(), bolt.mesh)]);
    const male = { ...makeObject('perno con placa', manifoldToMeshData(joined)) };
    joined.delete();
    expect((await fitOf(male, nut)).fit).toMatchObject({ status: 'ok', checked: 'pieces' });
    expect((await fitOf(male, await m8Nut(1))).fit).toMatchObject({ status: 'loose', checked: 'pieces' });
  }, 30_000);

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

describe('solo dice que enrosca lo que comprobó', () => {
  const fitOf = async (male: SceneObject, female: SceneObject, leadMm: number = M8.pitchMm) => (await checkScrewFitObjects(male, female, { leadMm, axis: 'z' })).fit;

  it('cada camino que no se pudo medir queda sin comprobar, con su motivo', async () => {
    for (const { reason, male, female, leadMm } of await uncheckedPairs()) {
      expect(await fitOf(male, female, leadMm), reason).toMatchObject({ status: 'unchecked', reason, fits: false, checked: 'none' });
    }
  }, 60_000);

  it('inclinadas, con el eje equivocado o con una hembra que rodea la mitad: no se encuentra el eje', async () => {
    const [bolt, nut, block] = [await m8Bolt(), await m8Nut(0.35), await m8Block(0.35)];
    const tilted = (piece: SceneObject) => reshaped({ ...piece, position: [0, 0, 0] }, (solid) => solid.translate(piece.position).rotate([5, 0, 0]));
    const half = await reshaped(block, (solid, { Manifold: M }) => solid.subtract(M.cube([30, 30, 30]).translate([0, -5, -15])));
    expect(await fitOf(await tilted(bolt), await tilted(nut))).toMatchObject({ status: 'unchecked', reason: 'axis' });
    expect((await checkScrewFitObjects(bolt, nut, { leadMm: M8.pitchMm, axis: 'x' })).fit).toMatchObject({ status: 'unchecked', reason: 'axis' });
    expect(await fitOf(bolt, half)).toMatchObject({ status: 'unchecked', reason: 'axis' });
  }, 60_000);

  it.each([100, 30])('una placa de %i mm con el avance equivocado o corrida medio paso choca, y bien puesta no', async (sideMm) => {
    const m3 = { diameterMm: 3, pitchMm: 0.5 };
    const bolt = await threadObject({ ...m3, kind: 'bolt', lengthMm: 12, clearanceMm: 0, includeHead: true });
    const tap = await threadObject({ ...m3, kind: 'hole', lengthMm: 6, clearanceMm: 0.2 });
    const plate = await reshaped(tap, (solid, { Manifold: M }) => M.cube([sideMm, 4, sideMm], true).translate([0, 3, 0]).subtract(solid));
    const at = (y: number, leadMm: number) => fitOf(bolt, movedBy(plate, [0, y, 0]), leadMm);
    expect((await at(4, 0.5)).status).toBe('ok');
    expect((await at(4, 1.5)).status).toBe('interference');
    expect((await at(4.25, 0.5)).status).toBe('interference');
  }, 60_000);

  it.each([[6.6, 'interference'], [7.4, 'interference'], [9, 'ok']])('una tuerca con un poste a %f mm del eje: %s', async (wallMm, status) => {
    const nut = await m8Nut(0.35);
    const post = await reshaped(await m8Bolt(), (solid, { Manifold: M }) =>
      solid.add(M.cube([30, 3, 30], true).translate([0, 1.5, 0])).add(M.cube([6, 30, 3], true).translate([0, 15, wallMm + 1.5])));
    expect((await fitOf(post, nut)).status).toBe(status);
  }, 60_000);

  it('las posiciones no calzan con la simetría de un cuadrado ni de un hexágono, se pidan las que se pidan', () => {
    for (const turns of [0.25, 1, 2.5, 10]) {
      for (let samples = 2; samples <= 16; samples++) {
        const steps = unscrewSteps(turns, samples);
        expect(steps[0]).toBe(0);
        expect(steps.at(-1)).toBeLessThan(turns);
        expect(steps.length).toBeGreaterThanOrEqual(samples);
        if (turns < 1) continue;
        for (const sides of [4, 6]) {
          // En una vuelta, cada posición deja la tuerca vista de otra manera, a no más de un séptimo de lado de la siguiente.
          const seen = steps.filter((t) => t < 1).map((t) => (t * sides) % 1).sort((a, b) => a - b);
          for (const [i, phase] of seen.entries()) expect((seen[i + 1] ?? 1) - phase).toBeLessThan(1 / 7 + 1e-6);
        }
      }
    }
  });

  it('un perno unido a la caja que lo rodea: enrosca, y al revés lo dice', async () => {
    const box = await reshaped(await m8Bolt(), (solid, { Manifold: M }) =>
      M.cube([40, 30, 40], true).translate([0, 15, 0]).subtract(M.cube([36, 30, 36], true).translate([0, 17, 0])).add(solid));
    expect(await fitOf(box, await m8Nut(0.35))).toMatchObject({ status: 'ok', checked: 'pieces' });
    expect((await fitOf(box, await m8Nut(1))).status).toBe('loose');
    expect((await fitOf(await m8Nut(0.35), box)).status).toBe('swapped');
  }, 60_000);

  it('un perno con una ranura a lo largo sigue teniendo su eje', async () => {
    const grooved = await reshaped(await m8Bolt(), (solid, { Manifold: M }) => solid.subtract(M.cube([20, 40, 1.5]).translate([2, 6, -0.75])));
    expect(await fitOf(grooved, await m8Nut(0.35))).toMatchObject({ status: 'ok', checked: 'pieces' });
  }, 30_000);

  it.each([30, 3])('un agujero con una ranura de %i mm de fondo, corrido: no agarra con 0,85 de holgura y sí con 0,6', async (depthMm) => {
    const bolt = await m8Bolt();
    for (const [clearanceMm, status] of [[0.85, 'loose'], [0.6, 'ok']] as const) {
      const slotted = await reshaped(await m8Block(clearanceMm), (solid, { Manifold: M }) => solid.subtract(M.cube([1.5, 30, depthMm]).translate([-0.75, -5, 3])));
      for (const [x, z] of [[0, 0], [0.3, 0], [0, 0.3], [0, -0.3]]) expect((await fitOf(bolt, movedBy(slotted, [x, 0, z]))).status, `${clearanceMm} corrido ${x}/${z}`).toBe(status);
    }
  }, 60_000);
});
