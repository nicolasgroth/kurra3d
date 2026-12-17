/**
 * @file src/store/__tests__/importBodiesSeed.store.test.ts
 * @description Criterio 4 de «importar sin pausa»: tras importar, «Separar cuerpos» se habilita o no igual que antes
 * sin contar cuerpos en pantalla. La cuenta del Worker (`analysis.bodies`) se siembra para la malla ya colocada; un
 * espía sobre `countMeshBodies` comprueba que la disponibilidad no la llama, y la cuenta sembrada se compara con la de
 * `countMeshBodies` sobre la malla final (varios cuerpos, uno, con cavidad, escena de Kurra Studio). Si el Worker no
 * pudo contar (`null`, malla demasiado grande), se cuenta en pantalla como siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as MeshBodiesModule from '../../engine/io/meshBodies';

const spy = vi.hoisted(() => ({ count: null as null | ReturnType<typeof vi.fn> }));

vi.mock('../../engine/io/meshBodies', async (importOriginal) => {
  const real = await importOriginal<typeof MeshBodiesModule>();
  const count = vi.fn(real.countMeshBodies);
  spy.count = count;
  return { ...real, countMeshBodies: count };
});

const real = await vi.importActual<typeof MeshBodiesModule>('../../engine/io/meshBodies');
const { cachedMeshBodies } = await import('../../core/scene/meshBodies');
const { exportSceneTo3MF } = await import('../../engine/ioFormats');
const { actionAvailability } = await import('../actionsCatalog');
const { resetStore, store } = await import('./storeTestUtils');

type Box = [[number, number, number], [number, number, number]];
const TRIS = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

/** STL ASCII con cajas; las marcadas `inward` van invertidas (cavidades). */
function boxesStl(boxes: Array<{ box: Box; inward?: boolean }>): ArrayBuffer {
  const lines = ['solid c'];
  for (const { box: [a, b], inward } of boxes) {
    const v = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
    for (const [i, j, k] of TRIS) {
      const t = inward ? [i, k, j] : [i, j, k];
      lines.push('facet normal 0 0 0', 'outer loop', ...t.map((n) => `vertex ${v[n].join(' ')}`), 'endloop', 'endfacet');
    }
  }
  lines.push('endsolid c');
  return new TextEncoder().encode(lines.join('\n')).buffer as ArrayBuffer;
}

const OUTER: Box = [[0, 0, 0], [60, 60, 40]];
const CAVITY: Box = [[5, 5, 5], [25, 25, 25]];
const LOOSE: Box = [[100, 0, 0], [120, 20, 20]];

const CASES: Array<{ name: string; boxes: Array<{ box: Box; inward?: boolean }>; bodies: number }> = [
  { name: 'varios cuerpos', boxes: [{ box: OUTER }, { box: LOOSE }], bodies: 2 },
  { name: 'un cuerpo', boxes: [{ box: OUTER }], bodies: 1 },
  { name: 'un cuerpo con cavidad', boxes: [{ box: OUTER }, { box: CAVITY, inward: true }], bodies: 1 },
  { name: 'dos cuerpos, uno hueco', boxes: [{ box: OUTER }, { box: CAVITY, inward: true }, { box: LOOSE }], bodies: 2 },
];

/** Disponibilidad de «Separar cuerpos» que daba `main`: contando sobre la malla final. */
const expectedSplit = (mesh: { positions: Float32Array; indices: Uint32Array }) =>
  (real.countMeshBodies(mesh) === 1 ? { enabled: false, reason: 'rediseno.reason.singleBody' } : { enabled: true });

describe('«Separar cuerpos» tras importar usa la cuenta del Worker', () => {
  beforeEach(async () => {
    await resetStore();
    spy.count!.mockClear();
  });

  for (const c of CASES) {
    it(`${c.name}: misma disponibilidad que antes, sin contar en pantalla`, async () => {
      await store().importModelFiles([{ name: `${c.name}.stl`, read: async () => boxesStl(c.boxes) }]);
      expect(store().objects).toHaveLength(1);
      // El Worker contó una vez, al importar (aquí corre en el mismo hilo).
      expect(spy.count!).toHaveBeenCalledTimes(1);
      spy.count!.mockClear();
      const obj = store().objects[0];
      store().setSelection([obj.id]);
      const availability = actionAvailability(store(), 'splitParts');
      expect(cachedMeshBodies(obj.mesh)).toBe(c.bodies);
      expect(spy.count!).not.toHaveBeenCalled();
      // Igual que antes: la cuenta del Worker coincide con la de la malla final, y la disponibilidad también.
      expect(real.countMeshBodies(obj.mesh)).toBe(c.bodies);
      expect(availability).toEqual(expectedSplit(obj.mesh));
    });
  }

  it('una escena de Kurra Studio (3MF con escena) también llega con la cuenta sembrada', async () => {
    await store().importModelFiles([
      { name: 'dos.stl', read: async () => boxesStl([{ box: OUTER }, { box: LOOSE }]) },
      { name: 'uno.stl', read: async () => boxesStl([{ box: OUTER }, { box: CAVITY, inward: true }]) },
    ]);
    const bytes = exportSceneTo3MF(store().objects, 'mm', undefined, undefined, { groups: [] });
    await resetStore();
    spy.count!.mockClear();
    await store().importModelFiles([{ name: 'escena.3mf', read: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
    expect(store().objects).toHaveLength(2);
    spy.count!.mockClear();
    for (const obj of store().objects) {
      store().setSelection([obj.id]);
      const availability = actionAvailability(store(), 'splitParts');
      expect(spy.count!).not.toHaveBeenCalled();
      expect(cachedMeshBodies(obj.mesh)).toBe(real.countMeshBodies(obj.mesh));
      expect(availability).toEqual(expectedSplit(obj.mesh));
    }
    expect(store().objects.map((o) => cachedMeshBodies(o.mesh)).sort()).toEqual([1, 2]);
  });

  it('si el Worker no pudo contar (null), se cuenta en pantalla como siempre', async () => {
    spy.count!.mockReturnValueOnce(null);
    await store().importModelFiles([{ name: 'grande.stl', read: async () => boxesStl([{ box: OUTER }, { box: LOOSE }]) }]);
    spy.count!.mockClear();
    const obj = store().objects[0];
    store().setSelection([obj.id]);
    expect(actionAvailability(store(), 'splitParts')).toEqual({ enabled: true });
    expect(spy.count!).toHaveBeenCalledTimes(1);
    expect(cachedMeshBodies(obj.mesh)).toBe(2);
  });
});
