/**
 * @file src/engine/__tests__/cavityAssignment.test.ts
 * @description Reparto de los huecos entre partes que se cruzan sin unir (`../cavityAssignment.ts`): cada hueco queda en
 * una parte que lo contiene y sin cruzarse con otro de la misma. Casos medidos del anexo (dos cubos de 40 con hueco de
 * 30, encimados y desplazados), tres cubos, un cuerpo dentro de la cavidad de otro, un hueco con un vértice en una
 * parte que no lo contiene y dos huecos que se cruzan en una sola parte (no se puede decidir: volumen aproximado).
 * Medir, Dividir y el corte por zonas comparten el reparto. El volumen esperado sale de fórmulas, no del motor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { MeshData, Vec3 } from '../../types/kura';
import { assignCavities, filledCavity } from '../cavityAssignment';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { bodiesWithCavities } from '../meshCavities';
import { computeRealVolume, realVolumeNeedsCheck } from '../measure/realVolume';
import { shownRealVolume } from '../measure/realVolumeShown';
import { computeMeshStats } from '../primitives';
import { concat } from '../split/__tests__/crossedShellsFixtures';
import { executeBedSplitGeometry, planBedSplit } from '../split';
import { makeObject } from './geometryTestUtils';
import { ballsWithHoles, surfacePockets } from './cavityFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

interface Part { size: Vec3; at: Vec3; hole?: boolean }

/** Una malla con cajas centradas en `at`, sin unir; las de `hole` con las caras hacia dentro. */
function boxes(parts: Part[]): MeshData {
  const made = parts.map((p) => {
    const cube = w.Manifold.cube(p.size, true);
    const m = cube.translate(p.at);
    cube.delete();
    return { m, flip: p.hole };
  });
  try {
    return concat(made);
  } finally {
    for (const { m } of made) m.delete();
  }
}

const BED = { widthMm: 40, depthMm: 80, heightMm: 80 };
const cubed = (n: number): Vec3 => [n, n, n];
/** Cubos de 40 con hueco de 30, uno por posición; primero todos los cubos y después los huecos. */
const hollowCubes = (at: Vec3[]): MeshData =>
  boxes([...at.map((p) => ({ size: cubed(40), at: p })), ...at.map((p) => ({ size: cubed(30), at: p, hole: true }))]);

function withComps<T>(mesh: MeshData, run: (comps: Manifold[]) => T): T {
  const m = meshDataToManifold(w, mesh);
  const comps = m.decompose();
  try {
    return run(comps);
  } finally {
    for (const c of [m, ...comps]) c.delete();
  }
}

const within = (value: number | undefined, expected: number, rel = 0.005) => {
  expect(value).toBeGreaterThan(expected * (1 - rel));
  expect(value).toBeLessThan(expected * (1 + rel));
};

/** Unión de dos cubos de 40 corridos (3, 2, 1) menos lo común de sus huecos: 128 000 − 37·38·39 − 27·28·29. */
const SHIFTED_MM3 = 128_000 - 37 * 38 * 39 - 27 * 28 * 29;

describe('Volumen real con huecos que se superponen', () => {
  it('dos cubos de 40 con hueco de 30, encimados: 37 000, no 64 000', async () => {
    const r = await computeRealVolume(hollowCubes([[0, 0, 0], [0, 0, 0]]));
    expect(r.kind).toBe('united');
    within(r.realMm3, 37_000);
  });

  it('los mismos cubos desplazados 3, 2 y 1: 51 242, no 73 166', async () => {
    const r = await computeRealVolume(hollowCubes([[0, 0, 0], [3, 2, 1]]));
    expect(SHIFTED_MM3).toBe(51_242);
    expect(r.kind).toBe('united');
    within(r.realMm3, SHIFTED_MM3);
  });

  it('tres cubos encimados: 37 000', async () => {
    const r = await computeRealVolume(hollowCubes([[0, 0, 0], [0, 0, 0], [0, 0, 0]]));
    expect(r.kind).toBe('united');
    within(r.realMm3, 37_000);
  });

  it('huecos que no se tocan en partes que se cruzan: el hueco se llena donde la otra parte es maciza', async () => {
    // El hueco de cada cubo queda dentro de las dos partes: la otra lo ocupa entero.
    const mesh = boxes([
      { size: cubed(40), at: [0, 0, 0] }, { size: cubed(40), at: [2, 0, 0] },
      { size: cubed(8), at: [-8, 0, 0], hole: true }, { size: cubed(8), at: [8, 0, 0], hole: true },
    ]);
    const r = await computeRealVolume(mesh);
    expect(r.kind).toBe('united');
    within(r.realMm3, 42 * 1600);
  });
});

describe('Reparto de los huecos', () => {
  it.each<[string, Vec3[]]>([
    ['encimados', [[0, 0, 0], [0, 0, 0]]],
    ['desplazados', [[0, 0, 0], [3, 2, 1]]],
    ['tres desplazados', [[0, 0, 0], [3, 2, 1], [-2, 3, 2]]],
  ])('cubos %s: un hueco por cubo', (_name, at) => {
    withComps(hollowCubes(at), (comps) => {
      const { host, undecided } = assignCavities(w, comps);
      const holes = comps.map((c, i) => (c.volume() < 0 ? i : -1)).filter((i) => i >= 0);
      expect(holes).toHaveLength(at.length);
      expect(new Set(holes.map((h) => host[h])).size).toBe(at.length);
      for (const h of holes) expect(comps[host[h]].volume()).toBeGreaterThan(0);
      expect(undecided).toBe(0);
    });
  });

  it('corridos: cada hueco va con su propio cubo, el que lo tiene centrado', () => {
    withComps(hollowCubes([[0, 0, 0], [3, 2, 1]]), (comps) => {
      const { host } = assignCavities(w, comps);
      const middle = (c: Manifold) => {
        const b = c.boundingBox();
        return (b.min[0] + b.max[0]) / 2;
      };
      comps.forEach((c, i) => {
        if (c.volume() < 0) expect(middle(comps[host[i]])).toBeCloseTo(middle(c), 3);
      });
    });
  });

  it('un cuerpo hueco dentro de la cavidad de otro sigue igual: cada hueco con el que lo rodea de cerca', () => {
    const mesh = boxes([
      { size: cubed(40), at: [0, 0, 0] }, { size: cubed(30), at: [0, 0, 0], hole: true },
      { size: cubed(20), at: [0, 0, 0] }, { size: cubed(10), at: [0, 0, 0], hole: true },
    ]);
    withComps(mesh, (comps) => {
      const { host, undecided } = assignCavities(w, comps);
      const of = (v: number) => comps.findIndex((c) => Math.abs(c.volume() - v) < 1);
      expect(host[of(-27_000)]).toBe(of(64_000));
      expect(host[of(-1000)]).toBe(of(8000));
      expect(undecided).toBe(0);
    });
  });

  it('un hueco que asoma fuera de una parte más chica va con la que lo contiene entero', () => {
    const big = w.Manifold.cylinder(40, 30, 30, 64, true);
    // Caja grande en L: su caja envolvente contiene al hueco, pero solo una esquina del hueco cae en su material.
    const L = w.CrossSection.ofPolygons([[[-29, -29], [29, -29], [29, 0], [0, 0], [0, 29], [-29, 29]]]);
    const flat = L.extrude(38);
    const el = flat.translate([0, 0, -19]);
    const hole = w.Manifold.cube([20, 20, 20], true);
    try {
      withComps(concat([{ m: big }, { m: el }, { m: hole, flip: true }]), (comps) => {
        const { host } = assignCavities(w, comps);
        const h = comps.findIndex((c) => c.volume() < 0);
        const cylinder = comps.reduce((best, c, i) => (c.volume() > comps[best].volume() ? i : best), 0);
        expect(host[h]).toBe(cylinder);
      });
    } finally {
      for (const m of [big, L, flat, el, hole]) m.delete();
    }
  });
});

describe('Huecos que se cruzan en una sola parte: no se puede decidir', () => {
  const crossedHoles = () => boxes([
    { size: cubed(40), at: [0, 0, 0] }, { size: [30, 10, 10], at: [0, 0, 0], hole: true }, { size: [10, 30, 10], at: [0, 0, 0], hole: true },
  ]);

  it('Medir lo da como aproximado', async () => {
    expect(realVolumeNeedsCheck(crossedHoles())).toBe(true);
    const r = await computeRealVolume(crossedHoles());
    expect(r).toEqual({ kind: 'cavities', sumMm3: r.sumMm3 });
    // El aviso habla de los huecos: el modelo tiene una sola parte y nada se cruza con ella.
    expect(shownRealVolume(r.sumMm3, r, [1, 1, 1])).toMatchObject({ approximate: true, noteKey: 'realVolume.cavities' });
  });

  it('un hueco que se sale de la parte que lo lleva, sin otra que lo contenga: también aproximado', () => {
    // Dos marcos, uno dentro del otro sin tocarse; el hueco atraviesa la cara interior del chico.
    const frame = (outer: number, inner: number) => {
      const block = w.Manifold.cube([outer, outer, outer], true), core = w.Manifold.cube([inner, inner, 2 * outer], true);
      const ring = block.subtract(core);
      for (const m of [block, core]) m.delete();
      return ring;
    };
    const small = frame(60, 40), big = frame(80, 62), hole = w.Manifold.cube([10, 10, 10], true).translate([-20, 0, 0]);
    try {
      withComps(concat([{ m: small }, { m: big }, { m: hole, flip: true }]), (comps) => {
        expect(assignCavities(w, comps).undecided).toBe(1);
      });
    } finally {
      for (const m of [small, big, hole]) m.delete();
    }
  });

  it('dos huecos separados siguen sin aviso ni cálculo caro', async () => {
    const apart = boxes([
      { size: cubed(40), at: [0, 0, 0] }, { size: cubed(8), at: [-10, 0, 0], hole: true }, { size: cubed(8), at: [10, 0, 0], hole: true },
    ]);
    expect(realVolumeNeedsCheck(apart)).toBe(false);
    expect((await computeRealVolume(apart)).kind).toBe('none');
  });

  it('huecos con cajas que se cruzan pero sin tocarse: sin aviso', async () => {
    // Una U y una barra dentro de la U: las cajas comparten volumen, los huecos no.
    const base = w.Manifold.cube([20, 20, 6], true), cut = w.Manifold.cube([12, 20, 8], true).translate([0, 5, 0]);
    const u = base.subtract(cut), bar = w.Manifold.cube([6, 14, 4], true).translate([0, 4, 0]), body = w.Manifold.cube([40, 40, 40], true);
    try {
      const mesh = concat([{ m: body }, { m: u, flip: true }, { m: bar, flip: true }]);
      expect(realVolumeNeedsCheck(mesh)).toBe(true);
      expect((await computeRealVolume(mesh)).kind).toBe('none');
    } finally {
      for (const m of [base, cut, u, bar, body]) m.delete();
    }
  });

  it('Dividir avisa que el volumen es aproximado', async () => {
    const obj = makeObject('huecos', crossedHoles());
    const plan = await planBedSplit(obj, BED);
    const out = await executeBedSplitGeometry(obj, plan);
    const codes = out.warnings.map((x) => x.code);
    expect(codes).toContain('CAVITIES_CROSSED');
  });
});

describe('Dividir con huecos superpuestos', () => {
  it('las piezas de los dos cubos desplazados suman el volumen correcto', async () => {
    const obj = makeObject('cubos', hollowCubes([[0, 0, 0], [3, 2, 1]]));
    const plan = await planBedSplit(obj, BED);
    const out = await executeBedSplitGeometry(obj, plan);
    const codes = out.warnings.map((x) => x.code);
    expect(codes).toContain('SPLIT_SHELLS_UNITED');
    expect(codes).not.toContain('CAVITIES_CROSSED');
    const { realMm3 } = await computeRealVolume(obj.mesh);
    const pieces = out.parts.reduce((sum, p) => sum + computeMeshStats(p.mesh).volumeMm3, 0);
    expect(Math.abs(pieces + out.clearanceVolumeMm3 + out.engravedVolumeMm3 - realMm3!)).toBeLessThan(0.005 * realMm3!);
  });

  it('`bodiesWithCavities` deja los dos cubos huecos', () => {
    const src = meshDataToManifold(w, hollowCubes([[0, 0, 0], [0, 0, 0]]));
    const bodies = bodiesWithCavities(w, src.decompose(), 1e-6);
    try {
      expect(bodies.map((b) => Math.round(b.volume()))).toEqual([37_000, 37_000]);
    } finally {
      for (const b of [src, ...bodies]) b.delete();
    }
  });
});

describe('Reparto contra la unión de cada parte con su hueco ya restado', () => {
  /** Volumen por el reparto y el exacto de `parts` (cada una con su hueco, o maciza). */
  const volumes = (parts: Array<{ body: Manifold; holes?: Manifold[] }>) => {
    const own: Manifold[] = [];
    const keep = (m: Manifold) => (own.push(m), m);
    try {
      const exact = keep(w.Manifold.union(parts.map(({ body, holes }) => (holes?.length ? keep(body.subtract(keep(w.Manifold.union(holes)))) : body)))).volume();
      const mesh = concat(parts.flatMap(({ body, holes = [] }) => [{ m: body }, ...holes.map((m) => ({ m, flip: true }))]));
      let got = 0, undecided = 0;
      withComps(mesh, (comps) => {
        const r = assignCavities(w, comps);
        undecided = r.undecided;
        const carved = comps.flatMap((c, i) => {
          if (c.volume() < 0) return [];
          const fills = comps.filter((_, h) => h !== i && r.host[h] === i).map((h) => keep(filledCavity(w, h)));
          return [fills.length > 0 ? keep(c.subtract(keep(w.Manifold.union(fills)))) : c];
        });
        got = keep(w.Manifold.union(carved)).volume();
      });
      return { got, exact, undecided };
    } finally {
      for (const m of own) m.delete();
      for (const { body, holes = [] } of parts) for (const m of [body, ...holes]) m.delete();
    }
  };

  it('un cubo macizo girado contiene solo algunas esquinas del hueco: el hueco es del cubo grande', () => {
    const r = volumes([
      { body: w.Manifold.cube([60, 60, 60], true), holes: [w.Manifold.cube([20, 20, 20], true)] },
      { body: w.Manifold.cube([30, 30, 30], true).rotate([0, 45, 0]).translate([0, 0, -8]) },
    ]);
    expect(r.undecided).toBe(0);
    expect(r.got).toBeCloseTo(r.exact, 1);
  });

  it('modelos al azar de 2 a 6 partes: el volumen es el exacto, o se declara aproximado', () => {
    let seed = 20261224;
    const rnd = (lo: number, hi: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return lo + (seed / 2147483648) * (hi - lo);
    };
    let undecided = 0;
    for (let n = 0; n < 150; n++) {
      const parts = Array.from({ length: 2 + Math.floor(rnd(0, 5)) }, () => {
        const size = rnd(12, 40), inner = size * rnd(0.3, 0.85);
        const turn: [number, number, number] = [rnd(0, 90), rnd(0, 90), rnd(0, 90)], at: [number, number, number] = [rnd(-15, 15), rnd(-15, 15), rnd(-15, 15)];
        const shape = (s: number) => {
          const cube = w.Manifold.cube([s, s, s], true), turned = cube.rotate(turn), placed = turned.translate(at);
          for (const m of [cube, turned]) m.delete();
          return placed;
        };
        return { body: shape(size), ...(rnd(0, 1) < 0.8 ? { holes: [shape(inner)] } : {}) };
      });
      const r = volumes(parts);
      if (r.undecided > 0) undecided++;
      else expect(Math.abs(r.got - r.exact) / r.exact, `modelo ${n}`).toBeLessThan(1e-4);
    }
    expect(undecided).toBeLessThan(8);
  }, 60_000);

  /** Bloque entre `x0` y `x1`, de sección cuadrada y centrado en Y y Z. */
  const block = (x0: number, x1: number, side: number): Manifold => {
    const cube = w.Manifold.cube([x1 - x0, side, side], true);
    try {
      return cube.translate([(x0 + x1) / 2, 0, 0]);
    } finally {
      cube.delete();
    }
  };

  it('un hueco que cambió de parte cuenta al repartir los siguientes', () => {
    const r = volumes([
      { body: block(-40, 10, 40), holes: [block(-12, 6, 20)] },
      { body: block(-10, 40, 40), holes: [block(-6, 12, 20)] },
      { body: block(-50, 50, 60), holes: [block(-30, -2, 20.5), block(8, 30, 20.5)] },
    ]);
    expect(r.undecided).toBe(0);
    expect(r.exact).toBeCloseTo(356_800, 0);
    expect(r.got).toBeCloseTo(r.exact, 1);
  });

  it('modelos al azar con varios huecos por parte: el volumen es el exacto, o se declara aproximado', () => {
    let seed = 20261225;
    const rnd = (lo: number, hi: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return lo + (seed / 2147483648) * (hi - lo);
    };
    let undecided = 0;
    for (let n = 0; n < 400; n++) {
      const parts = Array.from({ length: 3 + Math.floor(rnd(0, 3)) }, () => {
        const x0 = rnd(-50, 0), x1 = x0 + rnd(40, 80), side = rnd(30, 60), slots = 1 + Math.floor(rnd(0, 3));
        const step = (x1 - x0 - 4) / slots;
        // Un hueco por tramo, separados: dentro de su parte no se cruzan.
        const holes = Array.from({ length: slots }, (_, k) => block(x0 + 2 + step * k + rnd(0.5, 3), x0 + 2 + step * (k + 1) - rnd(0.5, 3), side * rnd(0.3, 0.8)));
        return { body: block(x0, x1, side), holes };
      });
      const r = volumes(parts);
      if (r.undecided > 0) undecided++;
      else expect(Math.abs(r.got - r.exact) / r.exact, `modelo ${n}`).toBeLessThan(1e-4);
    }
    expect(undecided).toBeLessThan(20);
  }, 120_000);

  it('si una booleana falla a la mitad, libera lo temporal y los cuerpos que consumía', () => {
    const mesh = concat([{ m: block(-20, 20, 40) }, { m: block(-15, 15, 30), flip: true }, { m: block(-17, 23, 40) }, { m: block(-12, 18, 30), flip: true }]);
    const source = meshDataToManifold(w, mesh);
    const comps = source.decompose();
    const proto = Object.getPrototypeOf(comps[0]) as Manifold;
    const made: Manifold[] = [];
    const realSubtract = proto.subtract;
    const subtract = vi.spyOn(proto, 'subtract').mockImplementation(function (this: Manifold, other: Manifold) {
      const m = realSubtract.call(this, other);
      made.push(m);
      vi.spyOn(m, 'volume').mockImplementation(() => { throw new Error('sin memoria'); });
      return m;
    });
    try {
      expect(() => bodiesWithCavities(w, comps, 0)).toThrow('sin memoria');
      expect(made.length).toBeGreaterThan(0);
      for (const m of [...made, ...comps]) expect((m as unknown as { isDeleted(): boolean }).isDeleted()).toBe(true);
    } finally {
      subtract.mockRestore();
      source.delete();
    }
  });
});

describe('Reparto con muchos huecos: el trabajo tiene tope', () => {
  /** Reparto de `mesh`, con las restas que hizo y los triángulos de las partes que restó. */
  const counted = (mesh: MeshData) =>
    withComps(mesh, (comps) => {
      const subtract = vi.spyOn(Object.getPrototypeOf(comps[0]) as Manifold, 'subtract');
      try {
        const { host, undecided } = assignCavities(w, comps);
        const holes = comps.map((_, i) => i).filter((i) => comps[i].volume() < 0);
        return {
          undecided, holes: holes.length, perPart: comps.map((_, i) => holes.filter((h) => host[h] === i).length).filter((n) => n > 0),
          checks: subtract.mock.calls.length, triangles: subtract.mock.calls.reduce((sum, [other]) => sum + (other as Manifold).numTri(), 0),
        };
      } finally {
        subtract.mockRestore();
      }
    });

  it('62 huecos en dos esferas encimadas: se comprueban juntos, una vez por parte', () => {
    const r = counted(ballsWithHoles(w, 48, 31));
    expect(r.holes).toBe(62);
    expect(r.undecided).toBe(0);
    expect(r.perPart).toEqual([31, 31]);
    // Uno por uno serían 124 restas o más.
    expect(r.checks).toBeLessThanOrEqual(4);
  });

  it('huecos que se salen de partes pesadas: se corta en el tope y todos quedan como aproximados', () => {
    const r = counted(surfacePockets(w, 200, 62));
    expect(r.holes).toBe(62);
    expect(r.undecided).toBe(62);
    expect(r.triangles).toBeLessThanOrEqual(3e6);
  }, 30_000);
});
