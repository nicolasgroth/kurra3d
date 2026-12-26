/**
 * @file src/engine/__tests__/hollowDrainMany.test.ts
 * @description Orificios de drenaje en piezas con varios huecos: cada aviso ofrece un radio si alguno sirve (comparado con
 * probarlos todos), repetir con él cumple, llegar al tope no promete nada falso y dos orificios en la misma pata suman lo
 * que quitan. También las astillas que deja la perforación y el aviso de un orificio que se lleva el piso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import type { SceneObject, Vec3 } from '../../types/kura';
import { splinterTest } from '../drainSplinters';
import { localizeEngineWarning, type EngineWarning } from '../engineErrors';
import { hollowMeshDetailed } from '../hollow';
import { drainWarnings, drillDrains, type DrainOutcome } from '../hollowDrain';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { makeObject } from './geometryTestUtils';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;
type Build = (W: Wasm) => Manifold;

/** La pieza ya está en el marco de impresión. */
const FLAT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] as unknown as Parameters<typeof drillDrains>[0]['toPrint'];

const box = (W: Wasm, size: Vec3, at: Vec3) => W.Manifold.cube(size, true).translate([at[0], at[1], at[2] + size[2] / 2]);
const rod = (W: Wasm, r: number, tall: number, at: Vec3, top = r) => W.Manifold.cylinder(tall, r, top, 48).translate(at);
const corners = (d: number): Array<[number, number]> => [[-d, -d], [d, -d], [-d, d], [d, d]];

async function solid(build: Build, rotation: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]): Promise<SceneObject> {
  const m = build(await initManifoldEngine()), up = m.rotate([-90, 0, 0]);
  try {
    return { ...makeObject('pieza', manifoldToMeshData(up)), rotation, scale };
  } finally {
    m.delete();
    up.delete();
  }
}

async function drain(obj: SceneObject, radius: number, wallThickness = 2.2, drainHole = true) {
  const r = await hollowMeshDetailed(obj, { enabled: true, wallThickness, drainHole, drainHoleRadius: radius });
  return { mesh: r.mesh, notes: r.warnings.filter((w) => w.code.startsWith('HOLLOW_DRAIN')) };
}

/** Volumen (mm³) de cada cuerpo o hueco de la malla, a su escala; comprueba que sea cerrada. */
async function shells(mesh: SceneObject['mesh'], scale: Vec3 = [1, 1, 1]): Promise<number[]> {
  const m = meshDataToManifold(await initManifoldEngine(), mesh), full = m.scale(scale), parts = full.decompose();
  try {
    return parts.map((p) => p.volume());
  } finally {
    for (const x of [m, full, ...parts]) x.delete();
  }
}

/** Caja de 24×24×30 sobre cuatro pies r3,6 y, encima, un hongo de sombrero r10 y tallo r2. */
const boxAndMushroom: Build = (W) => W.Manifold.union([
  box(W, [24, 24, 30], [0, 0, 5]), ...corners(8).map(([x, y]) => rod(W, 3.6, 5.5, [x, y, 0])), rod(W, 2, 30, [0, 0, 34]), rod(W, 10, 15, [0, 0, 63]),
]);

describe('Orificio de drenaje: el radio ofrecido en piezas con varios huecos', () => {
  /** Los huecos de los que habla cada aviso, y si con `offered` dejan de salir. */
  const stillThere = (notes: readonly EngineWarning[], code: string) => notes.filter((w) => w.code === code).reduce((sum, w) => sum + Number(w.params.count), 0);

  it('hongo unido a una caja con pies: los dos avisos ofrecen un radio, y con cada uno se cumple', async () => {
    const obj = await solid(boxAndMushroom);
    const { notes } = await drain(obj, 4);
    expect(notes.map((w) => [w.code, w.params.reason])).toEqual([['HOLLOW_DRAIN_ABOVE', 'smaller'], ['HOLLOW_DRAIN_SKIPPED', 'smaller']]);
    for (const { code, params } of notes) {
      const again = await drain(obj, Number(params.maxRadius));
      expect(stillThere(again.notes, code)).toBe(0);
      expect(stillThere(again.notes, 'HOLLOW_DRAIN_SKIPPED')).toBe(0);
    }
  }, 60_000);

  /** Placa con tres hongos. Radio y alto del tallo, radio y alto del sombrero. */
  const threeMushrooms = (caps: ReadonlyArray<readonly [number, number, number, number]>): Build => (W) => W.Manifold.union([
    box(W, [90, 26, 2.5], [0, 0, 0]), ...caps.flatMap(([r, tall, cap, high], i) => [rod(W, r, tall + 1, [(i - 1) * 28, 0, 2]), rod(W, cap, high, [(i - 1) * 28, 0, 2.5 + tall])]),
  ]);

  it('si el primer radio que cabe vacía menos, sigue buscando uno que sí vacíe más', async () => {
    const obj = await solid(threeMushrooms([[2.9, 19.1, 9.5, 12.9], [2.4, 21.5, 8.6, 13.2], [2.6, 23.1, 13, 15.5]]));
    const { notes } = await drain(obj, 4.1, 2.1);
    const offers = notes.filter((w) => w.params.reason === 'smaller').map((w) => Number(w.params.maxRadius));
    expect(offers.length).toBeGreaterThan(0);
    for (const offer of offers) expect(stillThere((await drain(obj, offer, 2.1)).notes, 'HOLLOW_DRAIN_SKIPPED')).toBeLessThan(stillThere(notes, 'HOLLOW_DRAIN_SKIPPED'));
  }, 60_000);

  it('todos los huecos cerrados ofrecen un radio, y con él ninguno queda cerrado', async () => {
    const obj = await solid(threeMushrooms([[2.4, 16.7, 12.9, 12.3], [2.5, 21.5, 8, 10.6], [2.1, 12.9, 8.2, 12.4]]));
    const { notes } = await drain(obj, 3.8, 1.8);
    const unsolved = notes.filter((w) => w.code === 'HOLLOW_DRAIN_SKIPPED');
    expect(stillThere(notes, 'HOLLOW_DRAIN_SKIPPED')).toBe(2);
    expect(unsolved.every((w) => w.params.reason === 'smaller')).toBe(true);
    for (const { params } of unsolved) expect(stillThere((await drain(obj, Number(params.maxRadius), 1.8)).notes, 'HOLLOW_DRAIN_SKIPPED')).toBe(0);
  }, 60_000);

  it('un hueco que no admite ninguno no tapa el radio del otro, y no estorba a un tercero que ya estaba bien', async () => {
    // Bola sobre un alfiler macizo (ningún radio), hongo de sombrero angosto (sí con uno menor) y una caja.
    const pin: Build = (W) => W.Manifold.union([W.Manifold.sphere(5, 64).translate([0, 0, 24]), rod(W, 2, 20, [0, 0, 0])]);
    const cap: Build = (W) => W.Manifold.union([rod(W, 10, 15, [0, 0, 30]), rod(W, 2, 30.5, [0, 0, 0])]);
    const obj = await solid((W) => W.Manifold.union([
      box(W, [90, 30, 1.5], [0, 0, 0]), pin(W).translate([-30, 0, 1]), cap(W).translate([0, 0, 1]), box(W, [24, 24, 24], [30, 0, 0]),
    ]));
    const { notes } = await drain(obj, 4);
    const skipped = notes.filter((w) => w.code === 'HOLLOW_DRAIN_SKIPPED');
    expect(skipped.map((w) => [w.params.count, w.params.reason]).sort()).toEqual([[1, 'none'], [1, 'smaller']]);
    const offered = Number(skipped.find((w) => w.params.reason === 'smaller')!.params.maxRadius);
    const again = (await drain(obj, offered)).notes;
    expect(stillThere(again, 'HOLLOW_DRAIN_SKIPPED')).toBe(1);
    expect(stillThere(again, 'HOLLOW_DRAIN_ABOVE')).toBe(0);
  }, 60_000);

  /** Una pieza ya ahuecada a mano: bloques con su hueco, sobre patas macizas. Marco de impresión. */
  interface Block { x: number; width: number; depth?: number; tall: number; legs: Array<{ x: number; r: number; channel?: number }> }
  async function handmade(blocks: readonly Block[]) {
    const W = await initManifoldEngine();
    const outer = W.Manifold.union(blocks.flatMap((b, i) => [
      box(W, [b.width, b.depth ?? 20, 16], [b.x, 0, b.tall]), ...b.legs.map((leg) => rod(W, leg.r, b.tall + 0.5, [b.x + leg.x, 0, 0])),
      ...(i > 0 ? [box(W, [b.x - blocks[i - 1].x, 4, 1.5], [(b.x + blocks[i - 1].x) / 2, 0, b.tall + 14])] : []),
    ]));
    const cavities = blocks.map((b) => W.Manifold.union([
      box(W, [b.width - 4, (b.depth ?? 20) - 4, 12], [b.x, 0, b.tall + 2]),
      ...b.legs.flatMap((leg) => (leg.channel ? [rod(W, leg.channel, b.tall + 1, [b.x + leg.x, 0, 2])] : [])),
    ]));
    return { wasm: W, closed: outer.subtract(W.Manifold.union(cavities)), cavities, toPrint: FLAT, fromPrint: FLAT, wallMm: 2 };
  }
  type Input = Awaited<ReturnType<typeof handmade>>;
  const run = (input: Input, radiusMm: number, maxChecks?: number): DrainOutcome => {
    const outcome = drillDrains({ ...input, radiusMm, ...(maxChecks === undefined ? {} : { maxChecks }) });
    outcome.drained?.delete();
    return outcome;
  };
  const closedCount = (o: DrainOutcome) => o.skipped.reduce((sum, g) => sum + g.count, 0);

  const cramped = (x: number, r: number): Block => ({ x, width: 11, depth: 11, tall: 12, legs: [{ x: 0, r }] });
  const roomy = (x: number): Block => ({ x, width: 24, tall: 12, legs: [{ x: -6, r: 2 }, { x: 6, r: 2 }] });
  it.each<[string, Block[]]>([
    ['uno angosto y uno amplio', [cramped(-20, 1), roomy(8)]],
    ['dos angostos', [cramped(-14, 1), cramped(14, 1.6)]],
    ['tres, uno sin lugar', [cramped(-22, 1), cramped(0, 3.4), roomy(24)]],
    ['tres angostos', [cramped(-20, 0.8), cramped(0, 1.2), cramped(20, 1.4)]],
  ])('%s: ofrece un radio justo cuando probándolos todos hay alguno, y el que ofrece está entre ellos', async (_, blocks) => {
    const input = await handmade(blocks);
    const asked = run(input, 4);
    const works: number[] = [];
    for (let tenths = 10; tenths < 40; tenths++) if (closedCount(run(input, tenths / 10)) < closedCount(asked)) works.push(tenths / 10);
    const offers = asked.skipped.flatMap((g) => (g.offer ? [g.offer] : []));
    expect(closedCount(asked)).toBeGreaterThan(0);
    expect(offers.length > 0).toBe(works.length > 0);
    for (const offer of offers) expect(works).toContain(offer);
    // Los que no tienen arreglo lo dicen; ninguno queda en «no se sabe».
    expect(asked.skipped.every((g) => g.offer !== null)).toBe(true);
  }, 60_000);

  it('al llegar al tope en cualquier punto de la búsqueda no ofrece un radio que vacíe menos', async () => {
    const W = await initManifoldEngine();
    // Una cámara chica sobre un poste y, encima, una grande; las une un canal de 0,6 mm. Con radio 4 se vacía la grande; uno
    // menor cabe junto al poste, y la grande quedaría llena.
    const closed = W.Manifold.union([rod(W, 1.5, 8.5, [0, 0, 0]), box(W, [13, 13, 6.5], [0, 0, 8]), box(W, [40, 30, 20], [0, 0, 14])]);
    const cavities = [W.Manifold.union([box(W, [9, 9, 2], [0, 0, 10]), rod(W, 0.3, 5, [0, 0, 11.5]), box(W, [36, 26, 16], [0, 0, 16])])];
    const input = { wasm: W, closed: closed.subtract(cavities[0]), cavities, toPrint: FLAT, fromPrint: FLAT, wallMm: 2 };
    expect(run(input, 1.5).raised).toEqual([]);
    expect(run(input, 1.5).pools!.volumeMm3).toBeGreaterThan(14_000);
    for (let top = 1; top <= 60; top++) {
      const { raised } = run(input, 4, top);
      expect(raised.map((g) => g.offer), `tope ${top}`).toEqual(raised.map(() => null));
    }
    expect(run(input, 4).raised).toEqual([{ count: 1, heightMm: 6, offer: null }]);
  }, 60_000);

  it('un orificio no carga con lo que otro le quitó a una parte que él no toca', async () => {
    const W = await initManifoldEngine();
    // Una barra y una caja, una detrás de la otra y unidas por arriba: solo la barra pierde sección.
    const closed = W.Manifold.union([
      box(W, [12, 80, 10], [0, 0, 0]), box(W, [40, 40, 30], [40, 0, 0]), box(W, [60, 6, 4], [20, 17, 26]), box(W, [8, 6, 20], [0, 17, 9]),
    ]);
    const cavities = [box(W, [8, 76, 6], [0, 0, 2]), box(W, [36, 36, 26], [40, 0, 2])];
    const { thinned } = run({ wasm: W, closed: closed.subtract(W.Manifold.union(cavities)), cavities, toPrint: FLAT, fromPrint: FLAT, wallMm: 2 }, 4);
    expect(thinned.map((g) => [g.count, g.isFloor])).toEqual([[1, false]]);
  });

  it('para un hueco chico no ofrece un radio que deja sin vaciar el grande, sino uno que arregla los dos', async () => {
    const W = await initManifoldEngine();
    const small = { out: W.Manifold.union([rod(W, 1, 12.5, [-40, 0, 0]), box(W, [11, 11, 14], [-40, 0, 12]), box(W, [44, 4, 2], [-20, 0, 23])]), hole: box(W, [7, 7, 10], [-40, 0, 14]) };
    const big = {
      out: W.Manifold.union([rod(W, 1.5, 8.5, [0, 0, 0]), box(W, [13, 13, 6.5], [0, 0, 8]), box(W, [40, 30, 20], [0, 0, 14])]),
      hole: W.Manifold.union([box(W, [9, 9, 2], [0, 0, 10]), rod(W, 0.3, 5, [0, 0, 11.5]), box(W, [36, 26, 16], [0, 0, 16])]),
    };
    const cavities = [small.hole, big.hole];
    const input = { wasm: W, closed: W.Manifold.union([small.out, big.out]).subtract(W.Manifold.union(cavities)), cavities, toPrint: FLAT, fromPrint: FLAT, wallMm: 2 };
    const asked = run(input, 4);
    expect(asked.raised).toEqual([{ count: 1, heightMm: 6, offer: null }]);
    expect(asked.skipped).toEqual([{ count: 1, offer: expect.any(Number) }]);
    // Con 1,5 el chico también queda hecho, pero el otro deja 14.900 mm³ dentro.
    expect(run(input, 1.5).pools!.volumeMm3).toBeGreaterThan(14_000);
    const again = run(input, asked.skipped[0].offer!);
    expect(again.skipped).toEqual([]);
    expect(again.pools).toBeNull();
  }, 60_000);

  it('dos orificios lado a lado en la misma base: el porcentaje cuenta lo que quitan los dos', async () => {
    const W = await initManifoldEngine();
    // Dos huecos separados por un tabique; los dos orificios salen por la misma base.
    const closed = box(W, [26, 30, 7], [0, 0, 0]);
    const cavities = [-6.5, 6.5].map((x) => box(W, [9, 26, 3], [x, 0, 2]));
    const outcome = drillDrains({ wasm: W, closed: closed.subtract(W.Manifold.union(cavities)), cavities, toPrint: FLAT, fromPrint: FLAT, wallMm: 2, radiusMm: 3.5 });
    // Por donde se partiría: a lo largo, por el centro de los dos.
    const lengthwise = outcome.drained!.rotate([90, 0, 0]).slice(0), whole = closed.subtract(W.Manifold.union(cavities)).rotate([90, 0, 0]).slice(0);
    const left = lengthwise.area() / whole.area();
    expect(outcome.thinned.length).toBeGreaterThan(0);
    expect(Math.abs(Math.min(...outcome.thinned.map((g) => g.leftShare)) - left)).toBeLessThan(0.03);
    outcome.drained!.delete();
  });
});

describe('Orificio de drenaje: lo que queda después de perforar', () => {
  const cup: Build = (W) => W.Manifold.union([rod(W, 28, 5, [0, 0, 0]), rod(W, 4, 44, [0, 0, 4]), rod(W, 10, 40, [0, 0, 46], 30)]);

  it.each<[number]>([[0], [25]])('copa con escala 1,5 en X girada %d°: sale con los mismos cuerpos que sin orificio, y cerrada', async (degrees) => {
    const scale: Vec3 = [1.5, 1, 1];
    const obj = await solid(cup, [(degrees * Math.PI) / 180, 0, 0], scale);
    const bodies = async (mesh: SceneObject['mesh']) => (await shells(mesh, scale)).filter((v) => v > 0).length;
    expect(await bodies((await drain(obj, 4, 2.3, false)).mesh)).toBe(1);
    expect(await bodies((await drain(obj, 4, 2.3)).mesh)).toBe(1);
  }, 60_000);

  it('dos cuerpos de verdad, uno de menos de 1 mm³: los dos siguen después de perforar', async () => {
    const obj = await solid((W) => W.Manifold.union([box(W, [40, 40, 30], [0, 0, 0]), box(W, [0.8, 0.8, 0.8], [25, 0, 0])]));
    const { mesh } = await drain(obj, 4);
    const bodies = (await shells(mesh)).filter((v) => v > 0).sort((a, b) => a - b);
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toBeCloseTo(0.512, 2);
  });

  it('astilla es solo el material chico que no estaba: ni un cuerpo que ya venía ni un hueco', async () => {
    const W = await initManifoldEngine();
    const tiny = box(W, [0.8, 0.8, 0.8], [25, 0, 0]);
    const isSplinter = splinterTest(W.Manifold.union([box(W, [40, 40, 30], [0, 0, 0]), tiny]), 1);
    expect(isSplinter(tiny)).toBe(false);
    expect(isSplinter(box(W, [0.2, 0.2, 0.2], [0, 0, 0]))).toBe(true);
    expect(isSplinter(box(W, [2, 2, 2], [0, 0, 0]))).toBe(false);
  });

  it.each([[60, 60, 78], [30, 30, 70]])('caja de 60×60×%d con un orificio de radio 25: dice que pierde el piso, no una pata', async (tall) => {
    const { notes } = await drain(await solid((W) => box(W, [60, 60, tall], [0, 0, 0])), 25);
    expect(notes).toEqual([{ code: 'HOLLOW_DRAIN_THINNED', params: { count: 1, left: expect.any(Number), reason: 'floor' } }]);
    const { left } = notes[0].params;
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as const) {
      const text = localizeEngineWarning(lang, notes[0]);
      expect(text).toContain(String(left));
      expect(text).not.toMatch(/undefined|\{|HOLLOW/);
    }
    expect(localizeEngineWarning('es', notes[0])).toContain('piso');
    expect(localizeEngineWarning('es', notes[0])).not.toMatch(/pata|columna|barra/);
  });

  const thinned = async (build: Build, radius: number, wall = 2.2) =>
    (await drain(await solid(build), radius, wall)).notes.filter((w) => w.code === 'HOLLOW_DRAIN_THINNED').map((w) => w.params.reason ?? 'angosta');

  it.each<[string, Vec3, number]>([['100×40×30', [100, 40, 30], 16], ['150×40×30', [150, 40, 30], 16], ['130×50×20', [130, 50, 20], 20], ['160×60×40', [160, 60, 40], 25]])(
    'caja alargada de %s: también es su piso', async (_, size, radius) => {
      expect(await thinned((W) => box(W, size, [0, 0, 0]), radius)).toEqual(['floor']);
    },
  );

  it('barras de verdad: suelta, y dos largueros unidos por travesaños a ras de piso', async () => {
    expect(await thinned((W) => box(W, [80, 12, 12], [0, 0, 0]), 5)).toEqual(['angosta']);
    const frame: Build = (W) => W.Manifold.union([
      ...[-25, 25].map((y) => box(W, [90, 12, 7], [0, y, 0])), ...[-35, 35].map((x) => box(W, [4, 50, 7], [x, 0, 0])),
    ]);
    const found = await thinned(frame, 4, 2);
    expect(found.length).toBeGreaterThan(0);
    expect(new Set(found)).toEqual(new Set(['angosta']));
  });

  it('los dos avisos, el de una parte angosta y el del piso, salen aparte', () => {
    const outcome: DrainOutcome = { drained: null, moved: 0, raised: [], skipped: [], pools: null, thinned: [{ count: 1, leftShare: 0.7, isFloor: false }, { count: 2, leftShare: 0.6, isFloor: true }] };
    expect(drainWarnings(outcome, 4).map((w) => w.params)).toEqual([{ count: 1, left: 70 }, { count: 2, left: 60, reason: 'floor' }]);
  });
});
