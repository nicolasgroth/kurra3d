/**
 * @file src/engine/__tests__/cutConnectorSections.test.ts
 * @description La comprobación de conectores con y sin cortes guardados (`CutSections`) da lo mismo: se repite cada
 * sugerencia, cabida y centros quitándole el caché a `layoutForCut` y se comparan los valores exactos en caja, toro, dos
 * islas, sección angosta y pieza girada, por tres ejes y tres tipos de conector. También que lo guardado se libera al
 * terminar, falle o no el cálculo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneObject } from '../../types/kura';
import type * as Layout from '../cutConnectorLayout';
import { CutSections } from '../cutConnectorSections';
import { checkCutConnectors, suggestCutConnectors } from '../cutConnectorSuggest';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { createPrimitiveMesh } from '../primitives';
import { makeObject } from './geometryTestUtils';

/** `plain`: `layoutForCut` corre sin el caché que le pasan. `fail`: lanza después de tantas llamadas. */
const mode = vi.hoisted(() => ({ plain: false, failAfter: Infinity, cached: 0 }));
vi.mock('../cutConnectorLayout', async (original) => {
  const real = await original<typeof Layout>();
  return {
    ...real,
    layoutForCut: (...args: Parameters<typeof real.layoutForCut>) => {
      if (mode.failAfter-- <= 0) throw new Error('fallo a propósito');
      if (args[5]) mode.cached++;
      return mode.plain ? real.layoutForCut(args[0], args[1], args[2], args[3], args[4]) : real.layoutForCut(...args);
    },
  };
});

/** Lo mismo sin caché. */
async function plainly<T>(run: () => Promise<T>): Promise<T> {
  mode.plain = true;
  try {
    return await run();
  } finally {
    mode.plain = false;
  }
}

async function solid(id: string, build: (M: typeof Manifold) => Manifold): Promise<SceneObject> {
  const wasm = await initManifoldEngine();
  const m = build(wasm.Manifold);
  const mesh = manifoldToMeshData(m);
  m.delete();
  return makeObject(id, mesh);
}

const shapes: Record<string, () => Promise<SceneObject>> = {
  caja: async () => makeObject('caja', await createPrimitiveMesh('box', { width: 40, height: 24, depth: 30 })),
  toro: async () => makeObject('toro', await createPrimitiveMesh('torus', { outerRadius: 18, tubeRadius: 5.5 })),
  // Un puente con dos patas de distinto grosor: dos islas en el corte horizontal.
  'dos islas': () => solid('islas', (M) => M.union([M.cube([40, 6, 14]).translate([0, 20, 0]), M.cube([12, 20, 14]), M.cube([5, 20, 14]).translate([35, 0, 0])])),
  angosta: () => solid('angosta', (M) => M.cube([50, 20, 3], true)),
  girada: async () => makeObject('girada', await createPrimitiveMesh('box', { width: 36, height: 20, depth: 16 }), { rotation: [0.4, 0.7, 0.2], position: [5, 12, -7], scale: [1, 1.3, 0.8] }),
};

/** Lo que pide el panel al llegar a un plano: recomendación y máximos. */
const ask = (piece: SceneObject) =>
  checkCutConnectors({ piece, axis: 'y', offset: 0, type: 'dowel', params: { size: 4, depth: 6, tolerance: 0.25, count: 2 }, suggest: true });

describe('conectores del corte: con caché = sin caché', () => {
  beforeAll(async () => void (await initManifoldEngine()));
  beforeEach(() => void (mode.failAfter = Infinity));

  for (const [name, make] of Object.entries(shapes)) {
    for (const axis of ['x', 'y', 'z'] as const) {
      it(`${name}, eje ${axis}: misma sugerencia, cabida y centros con los tres conectores`, async () => {
        const obj = await make();
        for (const type of ['dowel', 'peg', 'dovetail'] as const) {
          const suggest = () => suggestCutConnectors(obj, axis, 1.3, { type, tolerance: 0.2 });
          const suggestion = await suggest();
          expect(await plainly(suggest)).toEqual(suggestion);
          for (const params of [{ size: 1, depth: 2, tolerance: 0.2, count: 3 }, { size: 4, depth: 6, tolerance: 0.25, count: 2 }]) {
            const check = () => checkCutConnectors({ piece: obj, axis, offset: 1.3, type, params, suggest: false });
            expect(await plainly(check)).toEqual(await check());
          }
        }
      });
    }
  }

  it('la comparación usa de verdad el caché', async () => {
    mode.cached = 0;
    await ask(await shapes.caja());
    expect(mode.cached).toBeGreaterThan(5);
  });
});

describe('memoria de los cortes guardados', () => {
  it('se libera una vez al terminar y también si el cálculo lanza', async () => {
    const obj = await shapes['dos islas']();
    const dispose = vi.spyOn(CutSections.prototype, 'dispose');
    await ask(obj);
    // Una por la comprobación entera: ninguna ubicación crea la suya.
    expect(dispose).toHaveBeenCalledTimes(1);
    mode.failAfter = 6;
    await expect(ask(obj)).rejects.toThrow('fallo a propósito');
    expect(dispose).toHaveBeenCalledTimes(2);
    mode.failAfter = Infinity;
    dispose.mockRestore();
  });

  it('entrega cada corte y contracción una sola vez y borra todo lo que creó', async () => {
    const wasm = await initManifoldEngine();
    const cube = wasm.Manifold.cube([20, 20, 20], true);
    const sections = new CutSections(cube, 'y');
    const at = sections.at(1);
    expect(sections.at(1)).toBe(at);
    expect(sections.inset(1, 2)).toBe(sections.inset(1, 2));
    const [island] = sections.islands(1);
    expect(sections.islands(1)[0]).toBe(island);
    expect(sections.insetIsland(island, 2)).toBe(sections.insetIsland(island, 2));
    expect(island.area).toBeCloseTo(400, 6);
    expect(sections.isTooNarrow(island, 10.1)).toBe(true);
    // Justo en la mitad se calcula: el descarte solo actúa cuando la contracción es vacía con seguridad.
    expect(sections.isTooNarrow(island, 10)).toBe(false);
    sections.dispose();
    expect(() => at.area()).toThrow();
    expect(() => island.section.area()).toThrow();
    // La pieza es de quien la creó.
    expect(cube.volume()).toBeCloseTo(8000, 3);
    cube.delete();
  });
});
