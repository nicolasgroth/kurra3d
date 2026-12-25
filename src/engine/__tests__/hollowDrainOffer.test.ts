/**
 * @file src/engine/__tests__/hollowDrainOffer.test.ts
 * @description Orificio de drenaje: base delgada bajo un tallo (el orificio se hace y el tallo queda entero), el radio que
 * ofrece el aviso sirve de verdad (se vuelve a ahuecar con él), una columna que pierde sección se avisa con cuánto le
 * queda, ningún hueco queda cerrado en silencio (tampoco al llegar al tope de búsqueda) y los intentos rechazados se
 * liberan a medida que se descartan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Manifold } from 'manifold-3d';
import type { SceneObject } from '../../types/kura';
import { FloorMap } from '../drainClearance';
import { CavityFloor } from '../drainSpot';
import type { EngineWarning } from '../engineErrors';
import { hollowMeshDetailed } from '../hollow';
import { drainWarnings, drillDrains, printFrame } from '../hollowDrain';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { makeObject } from './geometryTestUtils';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;
type Build = (W: Wasm) => Manifold;

async function solid(build: Build): Promise<SceneObject> {
  const m = build(await initManifoldEngine());
  const up = m.rotate([-90, 0, 0]);
  try {
    return makeObject('pieza', manifoldToMeshData(up));
  } finally {
    m.delete();
    up.delete();
  }
}

const corners = (d: number): Array<[number, number]> => [[-d, -d], [d, -d], [-d, d], [d, d]];
const box = (W: Wasm, size: [number, number, number], z: number) => W.Manifold.cube(size, true).translate([0, 0, z + size[2] / 2]);
const rod = (W: Wasm, r: number, tall: number, z: number, top = r, segments = 48) => W.Manifold.cylinder(tall, r, top, segments).translate([0, 0, z]);

const cup = (baseMm: number, stem: number): Build => (W) => W.Manifold.union([rod(W, 25, baseMm, 0), rod(W, stem, 42, baseMm - 1), rod(W, 12, 40, baseMm + 40, 28)]);
const wideCup: Build = (W) => W.Manifold.union([rod(W, 30, 5, 0, 30, 96), rod(W, 4, 41, 4.5), rod(W, 12, 40, 45, 30, 96)]);
/** Placa de 60×60×5, columna y cubo de 30. */
const trophy = (tall: number, segments: number, sink = 0.5): Build => (W) =>
  W.Manifold.union([box(W, [60, 60, 5], 0), rod(W, 5, tall + sink, 5 - sink, 5, segments), box(W, [30, 30, 30], 5 + tall - sink)]);
/** Caja de 60×60×30 sobre cuatro pies redondos. */
const footed = (tall: number, foot: number): Build => (W) =>
  W.Manifold.union([box(W, [60, 60, 30], tall), ...corners(22).map(([x, y]) => W.Manifold.cylinder(tall + 0.5, foot, foot, 48).translate([x, y, 0]))]);
const mushroom = (width: number): Build => (W) => W.Manifold.union([rod(W, width / 2, 15, 30, width / 2, 96), rod(W, 2, 30.5, 0)]);
const pointedMushroom: Build = (W) => W.Manifold.union([rod(W, 2, 15, 30, 20, 96), rod(W, 2, 30.5, 0)]);
const columns = (baseMm: number): Build => (W) => W.Manifold.union([
  box(W, [60, 60, baseMm], 0), box(W, [60, 60, 15], 32.5), ...corners(20).map(([x, y]) => W.Manifold.cylinder(32.5, 3.5, 3.5, 48).translate([x, y, 1])),
]);
const table = (leg: number): Build => (W) => W.Manifold.union([
  box(W, [60, 60, 15], 30), ...corners(30 - leg / 2).map(([x, y]) => box(W, [leg, leg, 31], 0).translate([x, y, 0])),
]);
/** Bola chica sobre un tallo macizo: todo el piso de su hueco está sobre el tallo. */
const pin: Build = (W) => W.Manifold.union([W.Manifold.sphere(5, 64).translate([0, 0, 24]), rod(W, 2, 20, 0)]);

async function drain(obj: SceneObject, radius: number, wallThickness = 2.2) {
  const r = await hollowMeshDetailed(obj, { enabled: true, wallThickness, drainHole: true, drainHoleRadius: radius });
  return { mesh: r.mesh, drained: r.drained, notes: r.warnings.filter((w) => w.code.startsWith('HOLLOW_DRAIN')) };
}

const codes = (notes: readonly EngineWarning[]) => notes.map((w) => w.code);

/** Área de la pieza (mm²) a `z` de la cama, a menos de `within` de `at`. */
async function areaAt(mesh: SceneObject['mesh'], z: number, at: [number, number], within: number): Promise<number> {
  const W = await initManifoldEngine();
  const m = meshDataToManifold(W, mesh), up = m.rotate([90, 0, 0]);
  const section = up.slice(up.boundingBox().min[2] + z), disc = W.CrossSection.circle(within, 96).translate(at), near = section.intersect(disc);
  try {
    return near.area();
  } finally {
    for (const x of [m, up, section, disc, near]) x.delete();
  }
}

afterEach(() => vi.restoreAllMocks());

describe('Orificio de drenaje: base delgada bajo un tallo o una columna', () => {
  it.each<[string, Build, number]>([
    ['copa de base 5 y tallo de radio 4', wideCup, 4],
    ['copa de base 5, tallo 4, otra forma', cup(5, 4), 4],
    ['copa de base 5,5', cup(5.5, 4), 4],
    ['trofeo de columna 5', trophy(39, 48, 1), 5],
    ['trofeo de 30 mm', trophy(30, 48), 5],
    ['trofeo de 40 mm', trophy(40, 64), 5],
    ['trofeo de 20 mm', trophy(20, 32), 5],
  ])('%s, con los valores por defecto: el orificio se hace y el tallo queda entero', async (_, build, stem) => {
    const obj = await solid(build);
    const closed = (await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2.2 })).mesh;
    const { mesh, drained, notes } = await drain(obj, 4);
    expect(drained).toBe(true);
    // Si se corre, queda al lado del punto más bajo; nunca más arriba ni sin hacer.
    expect(codes(notes).filter((c) => c !== 'HOLLOW_DRAIN_MOVED')).toEqual([]);
    for (const z of [5.5, 10, 20]) expect(await areaAt(mesh, z, [0, 0], stem + 1)).toBeCloseTo(await areaAt(closed, z, [0, 0], stem + 1), 2);
    // Bajo el tallo queda una placa de al menos 1,65 mm (tres cuartos de pared).
    expect(await areaAt(mesh, 3.4, [0, 0], stem)).toBeCloseTo(await areaAt(closed, 3.4, [0, 0], stem), 1);
  }, 60_000);
});

describe('Orificio de drenaje: el radio que ofrece el aviso sirve', () => {
  it.each<[string, Build, number]>([
    ['caja con pies de 3 mm de alto y radio 4', footed(3, 4), 2.2], ['caja con pies de radio 5', footed(3, 5), 2.2], ['pies de 4 mm de alto', footed(4, 4), 2.2],
    ['hongo de sombrero angosto', mushroom(20), 2.2], ['losa sobre columnas, base 2,5', columns(2.5), 2.2], ['losa sobre columnas, base 4', columns(4), 2.2],
    ['mesa de patas huecas de 5 mm', table(5), 2], ['copa de base 4', cup(4, 4), 2.2],
  ])('%s: con el radio pedido y con cada uno que se vaya ofreciendo', async (_, build, wall) => {
    const obj = await solid(build);
    const { notes } = await drain(obj, 4, wall);
    for (const note of notes.filter((w) => w.params.reason === 'smaller')) {
      const offered = Number(note.params.maxRadius);
      expect(offered).toBeGreaterThanOrEqual(1);
      expect(offered).toBeLessThan(4);
      const again = await drain(obj, offered, wall);
      expect(again.drained).toBe(true);
      // Lo que prometía: vaciarlo entero, o que el orificio se haga. Y ya no queda nada más que ofrecer.
      expect(again.notes.filter((w) => w.params.reason === 'smaller')).toEqual([]);
      expect(codes(again.notes)).not.toContain(note.code);
      expect(codes(again.notes)).not.toContain('HOLLOW_DRAIN_SKIPPED');
    }
  }, 90_000);

  it('caja con pies de 3 mm: con radio 4 queda más arriba y ofrece uno que cabe en los pies', async () => {
    const { notes } = await drain(await solid(footed(3, 4)), 4);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_ABOVE', params: { count: 1, height: 3, maxRadius: expect.any(Number), reason: 'smaller' } }]);
    expect(Number(notes[0].params.maxRadius)).toBeLessThan(3.5);
  });

  it('si ningún radio llega abajo, no ofrece ninguno', async () => {
    const { notes, drained } = await drain(await solid(pointedMushroom), 4);
    expect(drained).toBe(true);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_ABOVE', params: { count: 1, height: expect.any(Number), maxRadius: 0, reason: 'none' } }]);
  });

  it('si ningún radio sirve en ninguna parte, queda sin orificio y lo dice', async () => {
    const { notes, drained } = await drain(await solid(pin), 2);
    expect(drained).toBe(false);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_SKIPPED', params: { count: 1, radius: 2, maxRadius: 0, reason: 'none' } }]);
  });
});

describe('Orificio de drenaje: una columna que pierde sección no queda en silencio', () => {
  it('pies de radio 5: dice cuánto le queda al pie, y es lo que mide la pieza', async () => {
    const obj = await solid(footed(4, 5));
    const closed = (await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2.2 })).mesh;
    const { mesh, notes } = await drain(obj, 4);
    expect(codes(notes)).toEqual(['HOLLOW_DRAIN_THINNED']);
    const shares = await Promise.all(corners(22).map(async (at) => await areaAt(mesh, 3, at, 6) / await areaAt(closed, 3, at, 6)));
    expect(Math.abs(Math.min(...shares) * 100 - Number(notes[0].params.left))).toBeLessThan(3);
  });

  it('una pata ancha que queda tan firme como su parte hueca no avisa', async () => {
    expect((await drain(await solid(table(14)), 3, 2)).notes).toEqual([]);
  });
});

describe('Orificio de drenaje: todo hueco que queda cerrado se avisa, y lo descartado se libera', () => {
  /** Hongo ahuecado a mano, ya en el marco del motor: hueco cilíndrico sobre el tallo. */
  async function hollowed(width: number) {
    const W = await initManifoldEngine();
    const outer = mushroom(width)(W).rotate([-90, 0, 0]);
    const cavity = rod(W, width / 2 - 2, 11, 32, width / 2 - 2, 96).rotate([-90, 0, 0]);
    return { wasm: W, closed: outer.subtract(cavity), cavities: [cavity], ...printFrame([0, 0, 0]), wallMm: 2 };
  }

  it('al llegar al tope de búsqueda queda sin orificio, avisa y no promete un radio', async () => {
    const outcome = drillDrains({ ...await hollowed(20), radiusMm: 4, maxChecks: 1 });
    expect(outcome.drained).toBeNull();
    const [note, ...rest] = drainWarnings(outcome, 4);
    expect(rest).toEqual([]);
    expect(note).toEqual({ code: 'HOLLOW_DRAIN_SKIPPED', params: { count: 1, radius: 4, maxRadius: 0 } });
  });

  it('sin un piso que medir también avisa', async () => {
    const input = await hollowed(40);
    vi.spyOn(CavityFloor.prototype, 'spot').mockReturnValue(null);
    vi.spyOn(FloorMap.prototype, 'spots').mockReturnValue([]);
    const outcome = drillDrains({ ...input, radiusMm: 4 });
    expect(drainWarnings(outcome, 4)).toEqual([{ code: 'HOLLOW_DRAIN_SKIPPED', params: { count: 1, radius: 4, maxRadius: 0 } }]);
  });

  it('un resto cerrado que no es uno de los huecos por drenar también se cuenta', async () => {
    const input = await hollowed(40);
    const pocket = input.wasm.Manifold.cube([3, 3, 3], true).translate([0, 39, 0]);
    const cavity = input.cavities[0].subtract(input.wasm.Manifold.cube([8, 8, 8], true).translate([0, 39, 0]));
    const closed = mushroom(40)(input.wasm).rotate([-90, 0, 0]).subtract(cavity).subtract(pocket);
    const outcome = drillDrains({ ...input, closed, cavities: [cavity], radiusMm: 4 });
    expect(outcome.drained).not.toBeNull();
    expect(outcome.skipped).toEqual({ count: 1, offer: null });
  });

  it('un hueco muy bajo que se parte en varios al simplificar: avisa cuántos quedaron cerrados', async () => {
    const thinTrophy: Build = (W) => W.Manifold.union([box(W, [60, 60, 5.4], 0), rod(W, 3, 40, 4.4), box(W, [30, 30, 30], 43.4)]);
    const { mesh, notes } = await drain(await solid(thinTrophy), 4);
    const m = meshDataToManifold(await initManifoldEngine(), mesh), parts = m.decompose();
    const closed = parts.filter((p) => p.volume() < -1).length;
    for (const x of [m, ...parts]) x.delete();
    expect(closed).toBeGreaterThan(0);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_SKIPPED', params: { count: closed, radius: 4, maxRadius: 0 } }]);
  }, 30_000);

  it('los intentos rechazados no se acumulan en memoria', async () => {
    const input = await hollowed(20);
    const made: Manifold[] = [];
    let most = 0;
    const methods = Object.getPrototypeOf(input.closed) as Manifold;
    const subtract = methods.subtract;
    vi.spyOn(methods, 'subtract').mockImplementation(function (this: Manifold, other: Manifold) {
      const result = subtract.call(this, other);
      made.push(result);
      most = Math.max(most, made.filter((m) => !(m as Manifold & { isDeleted(): boolean }).isDeleted()).length);
      return result;
    });
    const outcome = drillDrains({ ...input, radiusMm: 4 });
    expect(outcome.skipped?.offer).toBeGreaterThan(1);
    expect(made.length).toBeGreaterThan(1);
    // Nunca hay más de uno vivo, y al terminar no queda ninguno.
    expect(most).toBe(1);
    expect(made.filter((m) => !(m as Manifold & { isDeleted(): boolean }).isDeleted())).toEqual([]);
  });
});
