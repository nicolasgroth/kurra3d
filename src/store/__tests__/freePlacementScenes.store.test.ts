/**
 * @file src/store/__tests__/freePlacementScenes.store.test.ts
 * @description Lo nuevo cae en un lugar libre respecto de todas las piezas visibles (motor real): escenas de 1, 5 y 20
 * piezas de tamaños variados, con negativos, y encima primitivas, texto, imagen, SVG, rosca, copia y molde sin cruce de
 * cajas. Las mitades del molde quedan a `MOLD_GAP_MM` o más del original y de las vecinas, también con la cama llena.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { MOLD_GAP_MM, footprintOf } from '../../core/scene/freeSpot';
import type { SceneObject } from '../../types/kura';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

const fp = (o: SceneObject) => footprintOf(o.mesh, o.position, o.rotation, o.scale)!;
/** Distancia entre las cajas en planta; negativa si se cruzan. */
const distance = (a: SceneObject, b: SceneObject) => {
  const [p, q] = [fp(a), fp(b)];
  return Math.max(p.minX - q.maxX, q.minX - p.maxX, p.minZ - q.maxZ, q.minZ - p.maxZ);
};

function expectApart(news: readonly SceneObject[], others: readonly SceneObject[], gap = 0) {
  for (const a of news) {
    for (const b of others) {
      if (a.id !== b.id) expect(distance(a, b), `${a.name} / ${b.name}`).toBeGreaterThanOrEqual(gap - 1e-3);
    }
  }
}

/** Escena de `count` piezas de tamaños variados; cada cuarta es un negativo. */
async function sceneOf(count: number) {
  for (let i = 0; i < count; i += 1) {
    const [w, d] = [10 + ((i * 7) % 5) * 9, 8 + ((i * 11) % 6) * 8];
    await store().createPrimitive('box', { width: w, height: 12, depth: d }, { placement: 'free' });
    useKuraStore.setState({ selectedIds: [] });
    if (i % 4 === 3) store().setObjectsRole([store().objects.at(-1)!.id], 'negative');
  }
  expect(store().objects).toHaveLength(count);
  expectApart(store().objects, store().objects);
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0H10V10H0Z"/></svg>';
const moldOptions = (mode: string) => ({
  mode, wallMarginMm: 6, boxWallMm: 3, splitAxis: 'x', pourSpout: true, pourSpoutRadiusMm: 4, keyToleranceMm: 0.25, cavityWallMm: 3,
}) as never;

async function createEverything() {
  const flat = new Uint8ClampedArray(16 * 16 * 4).fill(180);
  await store().createPrimitive('cylinder', { radius: 9, height: 20 }, { placement: 'free' });
  await store().createPrimitive('text', { text: 'AB', fontSize: 14, height: 4 }, { placement: 'free' });
  await store().createThreadObject({ kind: 'bolt', diameterMm: 8, pitchMm: 1.25, lengthMm: 10, includeHead: true });
  await store().importSvgModel({ svgContent: SVG, name: 'Cuadro', depth: 3, targetWidth: 24, curveSegments: 6 });
  await store().generateImageRelief({
    name: 'Relieve', rgba: flat, pixelWidth: 16, pixelHeight: 16, widthMm: 30, depthMm: 30, baseThicknessMm: 1, reliefHeightMm: 2, invert: false, smoothing: 0, shapeMode: 'flat',
  });
}

describe('lo nuevo cae en un lugar libre', () => {
  beforeEach(() => resetStore());

  for (const count of [1, 5, 20]) {
    it(`escena de ${count}: primitiva, texto, rosca, SVG, imagen y copia no se cruzan con nada`, async () => {
      await sceneOf(count);
      const original = store().objects[0];
      await createEverything();
      expect(store().objects).toHaveLength(count + 5);
      store().duplicateObjects([original.id]);
      expect(store().objects).toHaveLength(count + 6);
      expectApart(store().objects, store().objects);
    }, 60_000);

    it(`escena de ${count}: las mitades del molde quedan a un lado del original, separadas de todo`, async () => {
      await sceneOf(count);
      const before = [...store().objects];
      const halves = await store().generateMoldForObject(before[0].id, moldOptions('direct_2part'));
      expect(halves).toHaveLength(2);
      expectApart(halves, before, MOLD_GAP_MM);
      expectApart(halves, halves);
    }, 60_000);
  }

  it('el molde con piezas encajadas (positivo dentro de su caja) también las separa de la escena', async () => {
    await sceneOf(5);
    const before = [...store().objects];
    const parts = await store().generateMoldForObject(before[0].id, moldOptions('silicone_master'));
    expect(parts.length).toBeGreaterThan(1);
    expectApart(parts, before, MOLD_GAP_MM);
    expectApart(parts, parts);
  }, 60_000);

  it('cama llena: el molde queda fuera de la cama, separado y con aviso', async () => {
    const { bedWidthMm, bedDepthMm } = store().printerProfile!;
    const plate = (await store().createPrimitive('box', { width: bedWidthMm, height: 4, depth: bedDepthMm }, { placement: 'free' }))!;
    const box = await addBox(20, [bedWidthMm, 0, 0]);
    const halves = await store().generateMoldForObject(box.id, moldOptions('direct_2part'));
    expect(halves).toHaveLength(2);
    expectApart(halves, [plate, box], MOLD_GAP_MM);
  }, 60_000);

  it('las piezas ocultas y las de referencia no ocupan lugar', async () => {
    const hidden = await addBox(30);
    store().updateObjectMeta(hidden.id, { visible: false });
    const reference = await addBox(30);
    store().setObjectsRole([reference.id], 'reference');
    useKuraStore.setState({ selectedIds: [] });
    const created = await store().createPrimitive('box', { width: 10, height: 10, depth: 10 }, { placement: 'free' });
    expect(created!.position[0]).toBe(0);
    expect(created!.position[2]).toBe(0);
  });
});
