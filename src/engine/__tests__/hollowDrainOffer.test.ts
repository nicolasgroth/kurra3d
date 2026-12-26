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
import { DrainDrill } from '../drainDrill';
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

/** Copa de base r30×5 con boca cónica, sobre un tallo de radio `stem`. */
const goblet = (stem: number): Build => (W) => W.Manifold.union([rod(W, 30, 5, 0), rod(W, stem, 44, 4), W.Manifold.cylinder(40, stem, 30, 48).translate([0, 0, 46])]);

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
  it.each<[string, Build, number, boolean]>([
    ['caja con pies de 3 mm de alto y radio 4', footed(3, 4), 2.2, true], ['caja con pies de radio 5', footed(3, 5), 2.2, false], ['pies de 4 mm de alto', footed(4, 4), 2.2, true],
    ['hongo de sombrero angosto', mushroom(20), 2.2, true], ['losa sobre columnas, base 2,5', columns(2.5), 2.2, true], ['losa sobre columnas, base 4', columns(4), 2.2, true],
    ['mesa de patas huecas de 6 mm', table(6), 2, true], ['mesa de patas de 5 mm, con un canal de menos de 0,8', table(5), 2, false], ['copa de base 4', cup(4, 4), 2.2, true],
  ])('%s: con el radio pedido y con cada uno que se vaya ofreciendo', async (_, build, wall, offering) => {
    const obj = await solid(build);
    const { notes } = await drain(obj, 4, wall);
    const offers = notes.filter((w) => w.params.reason === 'smaller');
    expect(offers).toHaveLength(offering ? 1 : 0);
    for (const note of offers) {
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

  it('hongo en punta: un radio puede servir aunque uno menor no, y el que ofrece sirve', async () => {
    const obj = await solid(pointedMushroom);
    const { notes, drained } = await drain(obj, 4);
    expect(drained).toBe(true);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_ABOVE', params: { count: 1, height: expect.any(Number), maxRadius: expect.any(Number), reason: 'smaller' } }]);
    expect(codes((await drain(obj, Number(notes[0].params.maxRadius))).notes)).toEqual(['HOLLOW_DRAIN_MOVED']);
  });

  it('con 1,04 mm sí prueba 1,0 antes de decir que ninguno sirve', async () => {
    const tried = vi.spyOn(DrainDrill.prototype, 'place');
    const { notes } = await drain(await solid(pin), 1.04);
    expect(notes[0].params.reason).toBe('none');
    expect(new Set(tried.mock.calls.map(([, , radius]) => radius))).toEqual(new Set([1.04, 1]));
  });

  /** Viga sobre tres pies macizos: el piso libre es una franja angosta y larga. */
  const beam = (length: number, width: number): Build => (W) => W.Manifold.union([
    box(W, [length, width, 12], 10), ...[5 - length / 2, 0, length / 2 - 5].map((x) => box(W, [3, 3, 11], 0).translate([x, 0, 0])),
  ]);
  it.each([[100, 9, 1.5], [200, 9, 1.5], [300, 10, 2], [300, 11, 2]])('viga de %d × %d mm sobre pies: el orificio de radio %d cabe entre ellos, por larga que sea', async (length, width, radius) => {
    const { drained, notes } = await drain(await solid(beam(length, width)), radius, 2);
    expect(drained).toBe(true);
    expect(codes(notes)).toEqual(['HOLLOW_DRAIN_MOVED']);
  }, 60_000);

  it('copa acostada: con un radio menor bajaría a la base y la boca quedaría llena, así que no lo ofrece', async () => {
    const { notes } = await drain(await solid((W) => goblet(4)(W).rotate([90, 0, 0])), 4);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_ABOVE', params: { count: 1, height: expect.any(Number), maxRadius: 0 } }]);
  }, 60_000);

  it('con el radio menor ya pedido no dice que ninguno sirve: no probó otro', async () => {
    const { notes } = await drain(await solid(pin), 1);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_SKIPPED', params: { count: 1, radius: 1, maxRadius: 0 } }]);
  });

  it('un orificio muy angosto tampoco recorre un tallo macizo: se corre al lado', async () => {
    const thin: Build = (W) => W.Manifold.union([rod(W, 5, 15, 30, 5, 96), rod(W, 1.5, 30.5, 0)]);
    const { mesh, notes } = await drain(await solid(thin), 0.3, 1.5);
    expect(codes(notes)).toEqual(['HOLLOW_DRAIN_MOVED']);
    expect(await areaAt(mesh, 15, [0, 0], 5)).toBeCloseTo(Math.PI * 1.5 ** 2, 0);
  });

  it('si ningún radio sirve en ninguna parte, queda sin orificio y lo dice', async () => {
    const { notes, drained } = await drain(await solid(pin), 2);
    expect(drained).toBe(false);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_SKIPPED', params: { count: 1, radius: 2, maxRadius: 0, minRadius: 1, reason: 'none' } }]);
  });
});

describe('Orificio de drenaje: una columna que pierde sección no queda en silencio', () => {
  it('pies de radio 5: dice cuánto le queda al pie, y es lo que mide la pieza', async () => {
    const obj = await solid(footed(4, 5));
    const closed = (await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2.2 })).mesh;
    const { mesh, notes } = await drain(obj, 4);
    expect(codes(notes)).toEqual(['HOLLOW_DRAIN_POOLS', 'HOLLOW_DRAIN_THINNED']);
    const shares = await Promise.all(corners(22).map(async (at) => await areaAt(mesh, 3, at, 6) / await areaAt(closed, 3, at, 6)));
    expect(Math.abs(Math.min(...shares) * 100 - Number(notes[1].params.left))).toBeLessThan(3);
  });

  it('una pata ancha que queda tan firme como su parte hueca no avisa', async () => {
    expect(codes((await drain(await solid(table(14)), 3, 2)).notes)).not.toContain('HOLLOW_DRAIN_THINNED');
  });

  /** Trineo: una barra acostada, dos postes y un cuerpo arriba. */
  const sled = (r: number): Build => (W) => W.Manifold.union([
    W.Manifold.cylinder(60, r, r, 48).rotate([0, 90, 0]).translate([-30, 0, r]), rod(W, r, 20, r).translate([-20, 0, 0]), rod(W, r, 20, r).translate([20, 0, 0]),
    box(W, [60, 20, 14], 20 + r),
  ]);
  it.each([[3, 4], [3, 2], [4.5, 4], [6, 4]])('barra acostada de radio %d con orificio de radio %d: el porcentaje es el de su sección perpendicular', async (bar, radius) => {
    const { mesh, notes } = await drain(await solid(sled(bar)), radius);
    const W = await initManifoldEngine();
    const m = meshDataToManifold(W, mesh), lying = m.rotate([0, 90, 0]);
    /** Sección de la barra (de la cama hasta su alto) a `x` del centro. */
    const across = (x: number) => {
      const section = lying.slice(-x), low = W.CrossSection.square([2 * bar, 40]).translate([0, -20]), cut = section.intersect(low);
      const area = cut.area();
      for (const c of [section, low, cut]) c.delete();
      return area;
    };
    const left = Math.min(...Array.from({ length: 33 }, (_, i) => across(-4 + i / 4))) / across(10);
    m.delete();
    lying.delete();
    expect(codes(notes)).toEqual(['HOLLOW_DRAIN_THINNED']);
    expect(Math.abs(left * 100 - Number(notes[0].params.left))).toBeLessThan(5);
  });
});

describe('Orificio de drenaje: lo que no se vacía se dice', () => {
  const legged = (r: number): Build => (W) => W.Manifold.union([box(W, [60, 60, 12], 30), ...corners(20).map(([x, y]) => W.Manifold.cylinder(31, r, r, 48).translate([x, y, 0]))]);

  it('mesa de cuatro patas huecas: el orificio vacía una, y avisa las otras tres con su volumen', async () => {
    const { notes } = await drain(await solid(legged(7)), 4);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_POOLS', params: { count: 3, pooledMm3: expect.any(Number) } }]);
    // Interior de cada pata: radio 7 − 2,2, desde 2,2 de la cama hasta el hueco de la tabla (32,2).
    const expected = 3 * Math.PI * 4.8 ** 2 * 30;
    expect(Math.abs(Number(notes[0].params.pooledMm3) / expected - 1)).toBeLessThan(0.05);
  });

  it('repetir con el radio ofrecido lo baja a una pata, y lo que queda en las otras se sigue diciendo', async () => {
    const obj = await solid(legged(3.5));
    const { notes } = await drain(obj, 4);
    expect(codes(notes)).toEqual(['HOLLOW_DRAIN_ABOVE']);
    const again = await drain(obj, Number(notes[0].params.maxRadius));
    expect(again.notes[0]).toEqual({ code: 'HOLLOW_DRAIN_POOLS', params: { count: 3, pooledMm3: expect.any(Number) } });
  });

  it.each([0, 10, 20])('copa inclinada %d°: la base delgada la une entera, sin falsa alarma', async (degrees) => {
    const { notes } = await drain(await solid((W) => goblet(4)(W).rotate([degrees, 0, 0])), 4);
    expect(codes(notes)).not.toContain('HOLLOW_DRAIN_POOLS');
  }, 60_000);

  it('por un canal de medio milímetro no baja la resina: avisa la boca de la copa', async () => {
    const { notes } = await drain(await solid(goblet(2.5)), 4);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_POOLS', params: { count: 1, pooledMm3: expect.any(Number) } }]);
    expect(Number(notes[0].params.pooledMm3)).toBeGreaterThan(20_000);
  }, 60_000);

  it('una caja, una esfera o una copa se vacían enteras: sin aviso', async () => {
    const plain: Build[] = [(W) => box(W, [40, 40, 40], 0), (W) => W.Manifold.sphere(20, 64), wideCup];
    for (const build of plain) expect((await drain(await solid(build), 4)).notes).toEqual([]);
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
    expect(outcome.skipped).toEqual([{ count: 1, offer: null }]);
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

  /** Anota todo objeto WASM que nace de la malla o de sus secciones; `failAt` hace fallar la enésima llamada a `method`. */
  function track(input: Awaited<ReturnType<typeof hollowed>>, method = '', failAt = Infinity) {
    type Tracked = { isDeleted(): boolean };
    const made: Tracked[] = [];
    const section = input.closed.slice(1);
    const seen: { most: number; calls: number } = { most: 0, calls: 0 };
    for (const proto of [Object.getPrototypeOf(input.closed), Object.getPrototypeOf(section)] as Array<Record<string, (...args: unknown[]) => unknown>>) {
      for (const name of ['subtract', 'intersect', 'transform', 'translate', 'rotate', 'slice', 'simplify', 'decompose', 'offset', 'getMesh', 'area', 'bounds', 'volume']) {
        const real = proto[name];
        if (typeof real !== 'function') continue;
        vi.spyOn(proto, name).mockImplementation(function (this: unknown, ...args: unknown[]) {
          if (name === method && ++seen.calls === failAt) throw new Error('falla inyectada');
          const result = real.apply(this, args);
          for (const h of Array.isArray(result) ? result : [result]) if (typeof (h as Tracked)?.isDeleted === 'function') made.push(h as Tracked);
          seen.most = Math.max(seen.most, made.filter((h) => !h.isDeleted()).length);
          return result;
        });
      }
    }
    section.delete();
    return { seen, alive: () => made.filter((h) => !h.isDeleted()).length };
  }

  it('los intentos rechazados no se acumulan en memoria', async () => {
    const input = await hollowed(20);
    const { seen, alive } = track(input);
    const outcome = drillDrains({ ...input, radiusMm: 4 });
    expect(outcome.skipped[0].offer).toBeGreaterThan(1);
    // Lo que se guarda son las secciones de la pieza, una por altura: no crece con los radios que se prueban.
    expect(seen.most).toBeLessThan(150);
    expect(alive()).toBe(0);
  });

  it.each(['subtract', 'intersect', 'transform', 'translate', 'rotate', 'slice', 'simplify', 'decompose', 'offset', 'getMesh', 'area', 'bounds', 'volume'])('si «%s» falla a medio camino, no queda memoria sin liberar', async (method) => {
    let failed = 0;
    for (const failAt of [1, 2, 3, 5, 9, 20]) {
      const input = await hollowed(40);
      const { alive } = track(input, method, failAt);
      let outcome: ReturnType<typeof drillDrains> | null = null;
      try {
        outcome = drillDrains({ ...input, radiusMm: 4 });
      } catch (err) {
        expect(String(err)).toContain('falla inyectada');
        failed++;
      }
      outcome?.drained?.delete();
      expect(alive()).toBe(0);
      vi.restoreAllMocks();
    }
    expect(failed).toBeGreaterThan(0);
  });
});
