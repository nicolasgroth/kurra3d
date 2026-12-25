/**
 * @file src/engine/__tests__/fitCheckEdgeContact.test.ts
 * @description Comprobar encaje: dos piezas que comparten solo una arista o un vértice se tocan sin encajar (estado «ok», holgura 0
 * y el consejo que lo dice), no son un par justo. Cara con cara sigue «Justo», y una espiga girada que toca con sus
 * aristas la pared de su agujero también: ahí el contacto sí es un encaje.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { ManifoldToplevel } from 'manifold-3d';
import type { SceneObject, Vec3 } from '../../types/kura';
import { runFitCheck } from '../fitCheck';
import { initManifoldEngine } from '../manifoldKernel';
import { makeObject } from './geometryTestUtils';
import { cubePair, solidObject, turned } from './fitCheckTestUtils';

const TURNED: Vec3 = [0, Math.PI / 6, 0];

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const check = async (objects: SceneObject[]) => {
  const report = await runFitCheck({ objects });
  return { report, pair: report.pairs[0] };
};

/** Dos cubos de 20 mm; B corrido `by` cubos en cada eje propio. */
async function cubesAt(by: Vec3, rotation: Vec3 = [0, 0, 0]): Promise<SceneObject[]> {
  const [a] = await cubePair(20, 0, rotation);
  return [a, makeObject('B', a.mesh, { name: 'B', rotation, position: turned(by.map((v) => v * 20) as Vec3, rotation) })];
}

describe('Comprobar encaje: contacto sin cara', () => {
  it.each<[string, Vec3, Vec3]>([
    ['una arista', [1, 1, 0], [0, 0, 0]],
    ['una arista (otro eje)', [1, 0, 1], [0, 0, 0]],
    ['un vértice', [1, 1, 1], [0, 0, 0]],
    ['una arista, girados', [1, 0, 1], TURNED],
    ['una arista, con 0,002 mm de ruido', [0.9999, 0.9999, 0], [0, 0, 0]],
  ])('dos cubos que comparten solo %s: se tocan sin encajar', async (_name, by, rotation) => {
    const { report, pair } = await check(await cubesAt(by, rotation));
    expect(pair.clearanceMm).toBe(0);
    expect(pair.status).toBe('ok');
    expect(pair.recommendation?.key).toBe('fitCheck.rec.edgeContact');
    expect(pair.recommendation?.params).toMatchObject({ a: 'A', b: 'B' });
    expect(report.summary).toMatchObject({ tight: 0, interferes: 0, edgeContacts: 1, message: { key: 'fitCheck.summary.edgeContact', params: { pairs: 1, count: 1 } } });
  });

  it.each<[string, Vec3]>([['caras enteras', [1, 0, 0]], ['media cara', [1, 0.5, 0]]])('cara con cara (%s): sigue «Justo»', async (_name, by) => {
    const { pair } = await check(await cubesAt(by));
    expect(pair.status).toBe('tight');
    expect(pair.recommendation?.key).not.toBe('fitCheck.rec.edgeContact');
  });

  it.each([0.0004, 0.05, 0.17])('en diagonal y separados %s mm por eje: casi se tocan, tampoco es un par justo', async (gap) => {
    const { pair } = await check(await cubesAt([1 + gap / 20, 0, 1 + gap / 20]));
    expect(pair.status).toBe('ok');
    expect(pair.recommendation?.key).toBe('fitCheck.rec.edgeContact');
  });

  it.each([0.3, 0.8, 1, 2, 5])('cara con cara girada %s°: la franja de contacto es ancha, sigue «Justo»', async (degrees) => {
    const turn = (degrees * Math.PI) / 180;
    const [a] = await cubePair(20, 0);
    // B se apoya en la cara +X de A con su arista de abajo y se abre `degrees` hacia arriba.
    const b = makeObject('B', a.mesh, { name: 'B', rotation: [0, 0, -turn], position: [10 + 10 * Math.cos(turn), 10 * Math.sin(turn), 0] });
    const { pair } = await check([a, b]);
    expect(pair.clearanceMm!).toBeLessThan(0.02);
    expect(pair.status).toBe('tight');
  });

  /** Placa sobre patas cuadradas de `legMm`, apoyada en otra placa (`segments`: patas redondas de esos lados). */
  async function standing(legMm: number, spots: Array<[number, number]>, segments = 0): Promise<SceneObject[]> {
    const floor = w.Manifold.cube([80, 80, 4], true).translate([0, 0, -2]);
    const legs = spots.map(([x, y]) => (segments ? w.Manifold.cylinder(20, legMm / 2, legMm / 2, segments) : w.Manifold.cube([legMm, legMm, 20], true).translate([0, 0, 10])).translate([x, y, 0]));
    const top = w.Manifold.union([w.Manifold.cube([62, 62, 4], true).translate([0, 0, 21]), ...legs]);
    return [solidObject('A', floor), solidObject('B', top)];
  }
  const square: Array<[number, number]> = [[-30, -30], [30, -30], [-30, 30], [30, 30]];

  it.each([1, 0.5, 3])('mesa con cuatro patas de %s mm separadas 60 mm, apoyada de plano: «Justo»', async (legMm) => {
    const { pair } = await check(await standing(legMm, square));
    expect(pair.clearanceMm).toBe(0);
    expect(pair.status).toBe('tight');
    expect(pair.recommendation?.key).not.toBe('fitCheck.rec.edgeContact');
  });

  it('patas redondas de muchos lados: también «Justo»', async () => {
    const { pair } = await check(await standing(1, square, 96));
    expect(pair.status).toBe('tight');
  });

  it('varias aristas separadas no suman un contacto con área: se tocan sin encajar', async () => {
    // Una fila de cubos que tocan la placa solo con su arista de abajo.
    const floor = w.Manifold.cube([80, 80, 4], true).translate([0, 0, -2]);
    const half = 5 * Math.SQRT2;
    const row = [-30, -15, 0, 15, 30].map((x) => w.Manifold.cube([10, 10, 60], true).rotate([0, 0, 45]).rotate([90, 0, 0]).translate([x, 0, half]));
    const bar = w.Manifold.cube([75, 10, 4], true).translate([0, 0, 2 * half]);
    const { pair } = await check([solidObject('A', floor), solidObject('B', w.Manifold.union([...row, bar]))]);
    expect(pair.clearanceMm!).toBeLessThan(0.01);
    expect(pair.status).toBe('ok');
    expect(pair.recommendation?.key).toBe('fitCheck.rec.edgeContact');
  });

  it('espiga cuadrada que toca con sus aristas la pared de su agujero redondo: sigue «Justo»', async () => {
    const block = w.Manifold.cube([30, 30, 20], true), hole = w.Manifold.cylinder(30, 8, 8, 64, true);
    const socket = block.subtract(hole);
    const side = 2 * 8 * Math.SQRT1_2;
    const peg = w.Manifold.cube([side, side, 40], true);
    for (const m of [block, hole]) m.delete();
    const { pair } = await check([solidObject('A', socket), solidObject('B', peg)]);
    expect(pair.clearanceMm!).toBeLessThan(0.01);
    expect(pair.recommendation?.key).not.toBe('fitCheck.rec.edgeContact');
    expect(pair.status).toBe('tight');
  });

  it('cubos separados 0,5 mm: sin consejo, como siempre', async () => {
    const [a, b] = await cubePair(20, -0.5);
    const { pair } = await check([a, b]);
    expect(pair.status).toBe('ok');
    expect(pair.recommendation).toBeNull();
  });
});
