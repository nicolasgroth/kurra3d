/**
 * @file src/engine/__tests__/hollowDrainClear.test.ts
 * @description El orificio de drenaje no se lleva una pata, un tallo ni un cuello macizo (`../drainClearance.ts`). Casos
 * medidos del anexo: un hongo con tallo macizo de 4 mm (pasaba de 45 a 15 mm de alto) y una mesa con patas macizas de
 * 3,9 mm (se comía una). El orificio se corre a un piso despejado; si no hay, la pieza queda sin él y el aviso dice por
 * qué y qué radio cabría, que se comprueba aquí ahuecando con ese radio. Tampoco corta columnas huecas sobre una base,
 * tallos ni cuellos (sección a todo lo largo del orificio, `../drainSections.ts`), y si solo cabe más arriba, lo dice.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import type { MeshData, SceneObject } from '../../types/kura';
import { hollowMeshDetailed } from '../hollow';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { solidBodyCount } from '../meshCavities';
import { computeMeshStats } from '../primitives';
import { makeObject } from './geometryTestUtils';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;

/** Sólido de motor como objeto de escena; `build` dibuja con Z arriba (ejes del usuario). */
async function solid(build: (W: Wasm) => Manifold): Promise<SceneObject> {
  const W = await initManifoldEngine();
  const m = build(W);
  const up = m.rotate([-90, 0, 0]);
  try {
    return makeObject('pieza', manifoldToMeshData(up));
  } finally {
    m.delete();
    up.delete();
  }
}

/** Sombrero de `width` mm de diámetro y 15 de alto sobre un tallo macizo de 30 de alto. */
const mushroom = (stemMm: number, width = 40) => (W: Wasm) => W.Manifold.union([
  W.Manifold.cylinder(15, width / 2, width / 2, 96).translate([0, 0, 30]), W.Manifold.cylinder(30.5, stemMm / 2, stemMm / 2, 48),
]);

/** Cubierta de 60×60×20 con cuatro patas de `legMm` de lado y `tallMm` de largo, a 12 mm del borde. */
const bench = (legMm: number, tallMm: number) => (W: Wasm) => W.Manifold.union([
  W.Manifold.cube([60, 60, 20], true).translate([0, 0, tallMm + 10]),
  ...[[-18, -18], [18, -18], [-18, 18], [18, 18]].map(([x, y]) => W.Manifold.cube([legMm, legMm, tallMm + 0.5], true).translate([x, y, tallMm / 2 + 0.25])),
]);

/** Sección (mm²) de la pieza a `atMm` de la cama: la de sus patas. */
async function footprint(mesh: MeshData, atMm: number): Promise<number> {
  const m = meshDataToManifold(await initManifoldEngine(), mesh);
  const up = m.rotate([90, 0, 0]);
  const section = up.slice(up.boundingBox().min[2] + atMm);
  try {
    return section.area();
  } finally {
    for (const x of [m, up, section]) x.delete();
  }
}

const table = (legMm: number) => (W: Wasm) => {
  const legs = [[0, 0], [60 - legMm, 0], [0, 60 - legMm], [60 - legMm, 60 - legMm]].map(([x, y]) => W.Manifold.cube([legMm, legMm, 31]).translate([x, y, 0]));
  return W.Manifold.union([W.Manifold.cube([60, 60, 15]).translate([0, 0, 30]), ...legs]);
};

async function bodies(mesh: MeshData): Promise<number> {
  const m = meshDataToManifold(await initManifoldEngine(), mesh);
  try {
    return solidBodyCount(m);
  } finally {
    m.delete();
  }
}

/** Ahueca con y sin orificio; `removed` es lo que quitó el orificio (mm³). */
async function compare(obj: SceneObject, wallThickness: number, radius: number) {
  const closed = await hollowMeshDetailed(obj, { enabled: true, wallThickness });
  const open = await hollowMeshDetailed(obj, { enabled: true, wallThickness, drainHole: true, drainHoleRadius: radius });
  const stats = computeMeshStats(open.mesh);
  const before = computeMeshStats(closed.mesh);
  expect(stats.isManifold).toBe(true);
  return { open, stats, before, removed: before.volumeMm3 - stats.volumeMm3, bodies: await bodies(open.mesh), codes: open.warnings.map((w) => w.code) };
}

const holeVolume = (r: number, wall: number) => Math.PI * r * r * wall;

describe('drenaje: no corta la pieza', () => {
  it('hongo con tallo de 4 mm y radio 4: conserva sus 45 mm y el orificio va al lado del tallo', async () => {
    const r = await compare(await solid(mushroom(4)), 2.2, 4);
    expect(r.stats.dimensionsMm[1]).toBeCloseTo(45, 1);
    expect(r.bodies).toBe(1);
    expect(r.removed).toBeGreaterThan(holeVolume(4, 2.2) * 0.9);
    expect(r.removed).toBeLessThan(holeVolume(4, 2.2) * 1.1);
    expect(r.codes).toContain('HOLLOW_DRAIN_MOVED');
    expect(r.codes).not.toContain('HOLLOW_DRAIN_SKIPPED');
  }, 60_000);

  it('mesa con patas macizas de 3,9 mm: conserva las cuatro patas', async () => {
    const r = await compare(await solid(table(3.9)), 2, 4);
    expect(r.stats.dimensionsMm).toEqual(r.before.dimensionsMm);
    expect(r.removed).toBeGreaterThan(holeVolume(4, 2) * 0.9);
    // Una pata sola son 456 mm³.
    expect(r.removed).toBeLessThan(holeVolume(4, 2) * 1.1);
    expect(r.codes).toContain('HOLLOW_DRAIN_MOVED');
  }, 60_000);

  it('sombrero angosto: no hay piso para el radio 4, queda sin orificio y dice qué radio cabe', async () => {
    const obj = await solid(mushroom(4, 20));
    const r = await compare(obj, 2, 4);
    expect(r.stats.dimensionsMm).toEqual(r.before.dimensionsMm);
    expect(r.removed).toBeCloseTo(0, 3);
    expect(r.codes).not.toContain('HOLLOW_DRAIN_MOVED');
    const skipped = r.open.warnings.find((w) => w.code === 'HOLLOW_DRAIN_SKIPPED')!;
    expect(skipped.params).toMatchObject({ count: 1, radius: 4 });
    const fits = Number(skipped.params.maxRadius);
    expect(fits).toBeGreaterThan(1);
    expect(fits).toBeLessThan(4);
    // El radio que dice de verdad cabe.
    const again = await compare(obj, 2, fits);
    expect(again.codes).not.toContain('HOLLOW_DRAIN_SKIPPED');
    expect(again.stats.dimensionsMm).toEqual(again.before.dimensionsMm);
    expect(again.removed).toBeGreaterThan(holeVolume(fits, 2) * 0.85);
  }, 60_000);

  it('dos bulbos unidos por un cuello macizo corto y angosto: siguen siendo un solo cuerpo', async () => {
    const r = await compare(await solid((W) => W.Manifold.union([
      W.Manifold.cylinder(20, 15, 15, 96), W.Manifold.cylinder(4, 1.8, 1.8, 48).translate([0, 0, 19]), W.Manifold.cylinder(20, 15, 15, 96).translate([0, 0, 22]),
    ])), 2, 4);
    expect(r.bodies).toBe(1);
    expect(r.stats.dimensionsMm).toEqual(r.before.dimensionsMm);
  }, 60_000);

  it('casco que se apoya en su punta: no pierde la punta', async () => {
    // Cono invertido de 30° (media abertura) y 40 mm: un orificio de radio 4 en la punta le quitaba unos 7 mm.
    const r = await compare(await solid((W) => W.Manifold.cylinder(40, 0.2, 23, 96)), 2, 4);
    expect(r.stats.dimensionsMm[1]).toBeGreaterThan(36);
  }, 60_000);

  it('una pared de sobra bajo el hueco (pata hueca ancha) no cambia: solo avisa que las otras patas no se vacían', async () => {
    const r = await compare(await solid(table(14)), 2, 3);
    expect(r.codes.filter((c) => c.startsWith('HOLLOW_DRAIN'))).toEqual(['HOLLOW_DRAIN_POOLS']);
    expect(r.removed).toBeGreaterThan(holeVolume(3, 2) * 0.95);
    expect(r.removed).toBeLessThan(holeVolume(3, 2) * 1.05);
  }, 60_000);
});

describe('Orificio de drenaje: ninguna pata se pierde, sea corta, angosta o el radio grande', () => {
  it.each([
    [2.5, 7, 4], [3, 6, 5], [2, 30, 12], [3, 2, 4], [2.5, 4, 4], [2, 5, 1.2], [3, 6, 20],
  ])('patas de %s mm de lado y %s de largo, radio %s: quedan las cuatro', async (leg, tall, radius) => {
    const obj = await solid(bench(leg, tall));
    const { mesh, warnings } = await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2, drainHole: true, drainHoleRadius: radius });
    expect(await footprint(mesh, tall / 2)).toBeCloseTo(4 * leg * leg, 1);
    // Con radio 20 en una caja de 40 el piso pierde buena parte de su sección, y eso también se dice.
    expect(warnings.map((x) => x.code).filter((c) => c.startsWith('HOLLOW_DRAIN'))).toEqual(['HOLLOW_DRAIN_MOVED', ...(radius === 20 ? ['HOLLOW_DRAIN_THINNED'] : [])]);
  }, 60_000);

  it('patitas de 1 mm, más bajas que la pared: se corre al centro y quedan las cuatro', async () => {
    const obj = await solid(bench(3, 1));
    const { mesh, warnings } = await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2, drainHole: true, drainHoleRadius: 4 });
    expect(await footprint(mesh, 0.5)).toBeCloseTo(36, 1);
    expect(warnings.map((x) => x.code).filter((c) => c.startsWith('HOLLOW_DRAIN'))).toEqual(['HOLLOW_DRAIN_MOVED']);
  }, 60_000);

  it('un relieve bajo de 1 mm que el orificio corta a medias cuenta como pared: orificio de siempre, sin aviso', async () => {
    const obj = await solid((W) => W.Manifold.union([W.Manifold.cube([40, 40, 20], true).translate([0, 0, 11]), W.Manifold.cube([30, 3, 1.5], true).translate([0, 0, 0.75])]));
    const { drained, warnings } = await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2, drainHole: true, drainHoleRadius: 4 });
    expect(drained).toBe(true);
    expect(warnings.map((x) => x.code).filter((c) => c.startsWith('HOLLOW_DRAIN'))).toEqual([]);
  });
});

describe('Orificio de drenaje: patas huecas angostas y partes separadas bajo el hueco', () => {
  const drainOf = async (obj: SceneObject, radius: number) => {
    const { mesh, warnings } = await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2, drainHole: true, drainHoleRadius: radius });
    return { mesh, drains: warnings.filter((x) => x.code.startsWith('HOLLOW_DRAIN')) };
  };

  it('patas huecas de 4,5 mm: por su canal de medio milímetro no baja nada, así que no ofrece un radio que lleve el orificio ahí', async () => {
    const obj = await solid(bench(4.5, 20));
    const { mesh, drains } = await drainOf(obj, 4);
    expect(await footprint(mesh, 0.5)).toBeCloseTo(4 * 4.5 * 4.5, 1);
    expect(drains).toEqual([expect.objectContaining({ code: 'HOLLOW_DRAIN_ABOVE', params: { count: 1, height: expect.any(Number), maxRadius: 0 } })]);
  }, 60_000);

  it.each([[5, 4], [5, 3], [6, 4]])('patas huecas de %s mm con radio %s: las cuatro siguen llegando a la cama', async (leg, radius) => {
    const obj = await solid(bench(leg, 20));
    const { mesh, drains } = await drainOf(obj, radius);
    for (const at of [0.5, 1.5]) expect(await footprint(mesh, at)).toBeCloseTo(4 * leg * leg, 1);
    expect(drains.map((x) => x.code)).toEqual(['HOLLOW_DRAIN_ABOVE']);
    // El radio que ofrece se puede usar, y ninguna pata pierde su apoyo.
    const fits = Number(drains[0].params.maxRadius);
    expect(fits).toBeGreaterThanOrEqual(1);
    const again = await drainOf(obj, fits);
    // Baja hasta el fondo. En las patas de 5 mm cualquier radio quita algo de sección, y se dice cuánto queda.
    // En las de 6 lo que queda en las otras tres patas ya es más que una gota.
    expect(again.drains.map((x) => x.code)).toEqual(leg < 6 ? ['HOLLOW_DRAIN_THINNED'] : ['HOLLOW_DRAIN_POOLS']);
    if (leg < 6) expect(Number(again.drains[0].params.left)).toBeGreaterThanOrEqual(70);
    expect(await footprint(again.mesh, 0.5)).toBeGreaterThan(3.2 * leg * leg);
  }, 60_000);

  it.each([1, 2, 3])('travesaño en H de %s mm de alto: no lo corta', async (tall) => {
    const obj = await solid((W) => W.Manifold.union([
      bench(3.5, 20)(W),
      W.Manifold.cube([5, 36, tall], true).translate([-18, 0, 8]), W.Manifold.cube([5, 36, tall], true).translate([18, 0, 8]), W.Manifold.cube([36, 5, tall], true).translate([0, 0, 8]),
    ]));
    const closed = await hollowMeshDetailed(obj, { enabled: true, wallThickness: 2 });
    const { mesh, drains } = await drainOf(obj, 4);
    expect(await footprint(mesh, 8)).toBeCloseTo(await footprint(closed.mesh, 8), 1);
    expect(drains.map((x) => x.code)).toEqual(['HOLLOW_DRAIN_MOVED']);
  }, 60_000);

  it.each([1.5, 3])('placa de %s mm bajo toda la mesa: el orificio atraviesa el fondo del hueco y no la placa', async (tall) => {
    const obj = await solid((W) => W.Manifold.union([bench(3.5, 20)(W), W.Manifold.cube([60, 60, tall], true).translate([0, 0, 8])]));
    const { mesh, drains } = await drainOf(obj, 4);
    expect(await footprint(mesh, 8)).toBeCloseTo(3600, 0);
    // A media pared del fondo sí está el orificio.
    expect(3600 - await footprint(mesh, 21)).toBeCloseTo(12 * 16 * Math.sin(Math.PI / 12), 0);
    expect(drains.map((x) => x.code)).toEqual(['HOLLOW_DRAIN_MOVED']);
  }, 60_000);

  it('copa con base: drena por el fondo del bulbo y la base queda entera', async () => {
    const obj = await solid((W) => W.Manifold.union([
      W.Manifold.sphere(20, 64).translate([0, 0, 50]), W.Manifold.cylinder(35, 2, 2, 32), W.Manifold.cylinder(3, 15, 15, 64),
    ]));
    const { mesh, drains } = await drainOf(obj, 1.2);
    expect(await footprint(mesh, 1.5)).toBeCloseTo(15 * 15 * 32 * Math.sin(Math.PI / 32), 0);
    expect(drains.map((x) => x.code)).toEqual(['HOLLOW_DRAIN_MOVED']);
  }, 60_000);
});

describe('Orificio de drenaje: la sección que queda a todo lo largo', () => {
  const corners = (d: number): Array<[number, number]> => [[-d, -d], [d, -d], [-d, d], [d, d]];
  const column = { base: 3, radius: 3.5, at: 20 };
  /** Losa y base de 60×60 unidas por cuatro columnas de radio 3,5. */
  const columns = (baseMm: number) => (W: Wasm) => W.Manifold.union([
    W.Manifold.cube([60, 60, baseMm], true).translate([0, 0, baseMm / 2]), W.Manifold.cube([60, 60, 15], true).translate([0, 0, 40]),
    ...corners(column.at).map(([x, y]) => W.Manifold.cylinder(32.5, column.radius, column.radius, 48).translate([x, y, 1])),
  ]);
  /** Caja de 70×70×20 sobre cuatro patas cónicas, angostas abajo. */
  const conicalLegs = (W: Wasm) => W.Manifold.union([
    W.Manifold.cube([70, 70, 20], true).translate([0, 0, 40]), ...corners(25).map(([x, y]) => W.Manifold.cylinder(31, 2, 8, 48).translate([x, y, 0])),
  ]);
  const ballOnStem = (W: Wasm) => W.Manifold.union([W.Manifold.sphere(15, 64).translate([0, 0, 34]), W.Manifold.cylinder(25, 3, 3, 48)]);
  const hourglass = (W: Wasm) => W.Manifold.union([W.Manifold.cylinder(20, 15, 1.5, 64), W.Manifold.cylinder(20, 1.5, 15, 64).translate([0, 0, 19.99])]);

  // El motor deja al menos el 40 % en las alturas que mira, cada 0,25 mm: entre dos de ellas puede ser algo menos.
  /** La menor parte de su sección que conserva la pieza a `radius` mm de `at`, entre dos alturas sobre la cama. */
  async function leastKept(before: MeshData, after: MeshData, at: [number, number], radius: number, from: number, to: number): Promise<number> {
    const W = await initManifoldEngine();
    const standing = [before, after].map((mesh) => {
      const m = meshDataToManifold(W, mesh);
      const up = m.rotate([90, 0, 0]);
      m.delete();
      return up;
    });
    const disc = W.CrossSection.circle(radius, 64).translate(at);
    const areaAt = (m: Manifold, z: number) => {
      const section = m.slice(m.boundingBox().min[2] + z);
      const near = section.intersect(disc);
      const area = near.area();
      for (const c of [section, near]) c.delete();
      return area;
    };
    let least = 1;
    for (let z = from; z <= to; z += 0.1) least = Math.min(least, areaAt(standing[1], z) / areaAt(standing[0], z));
    for (const x of [...standing, disc]) x.delete();
    return least;
  }

  async function drill(build: (W: Wasm) => Manifold, wallThickness: number, radius: number) {
    const obj = await solid(build);
    const closed = await hollowMeshDetailed(obj, { enabled: true, wallThickness });
    const open = await hollowMeshDetailed(obj, { enabled: true, wallThickness, drainHole: true, drainHoleRadius: radius });
    return { closed: closed.mesh, open: open.mesh, drained: open.drained, notes: open.warnings.filter((x) => x.code.startsWith('HOLLOW_DRAIN')) };
  }
  const kept = (r: Awaited<ReturnType<typeof drill>>, spots: Array<[number, number]>, radius: number, from: number, to: number) =>
    Promise.all(spots.map((at) => leastKept(r.closed, r.open, at, radius, from, to)));

  it.each([1.5, 2.5, 4])('columnas huecas sobre una base de %s mm, con los valores por defecto: las cuatro siguen unidas a ella', async (baseMm) => {
    const r = await drill(columns(baseMm), 2.2, 4);
    for (const part of await kept(r, corners(column.at), 3.6, 0.1, 32)) expect(part).toBeCloseTo(1, 3);
    expect(r.notes.map((x) => x.code)).toEqual(['HOLLOW_DRAIN_ABOVE']);
    // El orificio va en la losa, sobre las columnas, y el aviso dice a qué altura.
    expect(Number(r.notes[0].params.height)).toBeCloseTo(32.5, 0);
    const fits = Number(r.notes[0].params.maxRadius);
    const again = await drill(columns(baseMm), 2.2, fits);
    expect(again.notes).toEqual([{ code: 'HOLLOW_DRAIN_POOLS', params: { count: 3, pooledMm3: expect.any(Number) } }]);
    for (const part of await kept(again, corners(column.at), 3.6, baseMm + 0.1, 32)) expect(part).toBeGreaterThan(0.35);
  }, 60_000);

  it('esfera sobre un tallo hueco de 6 mm: no pierde altura', async () => {
    const r = await drill(ballOnStem, 2, 4);
    expect(computeMeshStats(r.open).dimensionsMm[1]).toBeCloseTo(49, 1);
    expect((await kept(r, [[0, 0]], 3.1, 0.1, 18))[0]).toBeCloseTo(1, 3);
    expect(r.notes.map((x) => x.code)).toEqual(['HOLLOW_DRAIN_ABOVE']);
  }, 60_000);

  it('reloj de arena con cuello macizo de radio 1,5: ni con el radio pedido ni con el que ofrece se corta el cuello', async () => {
    const r = await drill(hourglass, 2, 4);
    expect((await kept(r, [[0, 0]], 2, 17, 23))[0]).toBeGreaterThan(0.5);
    const fits = Number(r.notes[0].params.maxRadius);
    expect(fits).toBeGreaterThanOrEqual(1);
    const again = await drill(hourglass, 2, fits);
    expect((await kept(again, [[0, 0]], 2, 17, 23))[0]).toBeGreaterThan(0.35);
  }, 60_000);

  it('patas cónicas huecas: el orificio va en el piso de la caja, y dice que las patas no se vacían y con qué radio baja a una', async () => {
    const r = await drill(conicalLegs, 2, 4);
    expect(r.drained).toBe(true);
    expect(await footprint(r.open, 1)).toBeCloseTo(await footprint(r.closed, 1), 2);
    // Un círculo entero de 24 lados en el piso de la caja, a media pared.
    expect(await footprint(r.closed, 31) - await footprint(r.open, 31)).toBeCloseTo(12 * 16 * Math.sin(Math.PI / 12), 0);
    expect(r.notes.map((x) => x.code)).toEqual(['HOLLOW_DRAIN_ABOVE']);
    expect(Number(r.notes[0].params.height)).toBeGreaterThan(20);
    const again = await drill(conicalLegs, 2, Number(r.notes[0].params.maxRadius));
    // Las patas parten en punta: el orificio le quita a la suya algo de sección abajo, y las otras no se vacían. Se dicen los dos.
    expect(again.notes.map((x) => x.code)).toEqual(['HOLLOW_DRAIN_POOLS', 'HOLLOW_DRAIN_THINNED']);
    expect(again.drained).toBe(true);
  }, 60_000);

  it('una esfera y un cilindro angosto siguen con su orificio de siempre, sin aviso', async () => {
    const ball = await drill((W) => W.Manifold.sphere(20, 64), 2, 4);
    // Diámetro 10 con pared 1: el orificio abre todo el fondo y quedan las paredes.
    const tube = await drill((W) => W.Manifold.cylinder(40, 5, 5, 64), 1, 3.9);
    for (const r of [ball, tube]) {
      expect(r.drained).toBe(true);
      expect(r.notes).toEqual([]);
    }
  }, 60_000);
});
