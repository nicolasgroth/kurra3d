/**
 * @file src/store/__tests__/focoTransforms.store.test.ts
 * @description Atomicidad, historial y orientación de las transformaciones compartidas por ambos diseños.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import type { SceneObject } from '../../types/kura';
import { MAX_SCALE, MIN_SCALE, type TransformPatch } from '../transformLimits';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

beforeEach(() => resetStore());

async function pair() {
  await addBox(10, [0, 0, 0]);
  await addBox(10, [30, 0, 0]);
  return store().objects;
}

describe('setObjectTransforms', () => {
  it('aplica dos cambios distintos con un solo paso de deshacer y rehacer', async () => {
    const [a, b] = await pair();
    const steps = store().past.length;
    const changes = new Map<SceneObject, TransformPatch>([
      [a, { position: [12, 0, 0] }],
      [b, { scale: [2, 3, 4] }],
    ]);
    expect(store().setObjectTransforms(changes)).toBe(true);
    expect(store().past).toHaveLength(steps + 1);
    expect(byId(a.id)?.position).toEqual([12, 0, 0]);
    expect(byId(b.id)?.scale).toEqual([2, 3, 4]);
    store().undo();
    expect(byId(a.id)?.position).toEqual(a.position);
    expect(byId(b.id)?.scale).toEqual(b.scale);
    store().redo();
    expect(byId(a.id)?.position).toEqual([12, 0, 0]);
    expect(byId(b.id)?.scale).toEqual([2, 3, 4]);
  });

  it.each(['sustituida', 'bloqueada', 'no finita', 'sin cambios'])(
    'descarta el lote entero si la segunda pieza está %s', async reason => {
      const [a, b] = await pair();
      if (reason === 'sustituida') useKuraStore.setState({ objects: [a, { ...b }] });
      if (reason === 'bloqueada') useKuraStore.setState({ objects: [a, { ...b, locked: true }] });
      const { objects, past } = store();
      const patch: TransformPatch = reason === 'sin cambios' ? {} : { scale: [1, reason === 'no finita' ? NaN : 2, 1] };
      const changes = new Map<SceneObject, TransformPatch>([
        [a, { position: [12, 0, 0] }],
        [reason === 'bloqueada' ? objects[1] : b, patch],
      ]);
      expect(store().setObjectTransforms(changes)).toBe(false);
      expect(store().objects).toBe(objects);
      expect(store().past).toBe(past);
    });

  it('rechaza un lote vacío y evita intercalar pasos durante un arrastre', async () => {
    const [a, b] = await pair();
    const steps = store().past.length;
    expect(store().setObjectTransforms(new Map())).toBe(false);
    store().setObjectTransform(a.id, { position: [5, 0, 0] });
    expect(store().setObjectTransforms(new Map([[b, { position: [15, 0, 0] }]]))).toBe(false);
    store().commitTransformSnapshot();
    expect(store().past).toHaveLength(steps + 1);
    expect(byId(b.id)?.position).toEqual(b.position);
    store().undo();
    expect(byId(a.id)?.position).toEqual(a.position);
  });
});

describe('escala de una pieza reflejada', () => {
  it('aplica los límites de magnitud sin invertir otros ejes', async () => {
    const box = await addBox(10);
    const part: SceneObject = { ...box, scale: [-1, 1, 1] };
    useKuraStore.setState({ objects: [part] });
    expect(store().setObjectTransforms(new Map([[part, { scale: [2, -1, MAX_SCALE + 1] }]]))).toBe(true);
    expect(byId(box.id)?.scale).toEqual([-2, MIN_SCALE, MAX_SCALE]);
    store().setObjectTransform(box.id, { scale: [-3, 2, 1] }, true);
    expect(byId(box.id)?.scale).toEqual([-3, 2, 1]);
  });

  it('transform_object vía MCP cambia el tamaño y conserva la orientación original', async () => {
    const box = await addBox(10);
    useKuraStore.setState({ objects: [{ ...box, scale: [-1, 1, 1] }] });
    const result = await store().executeCommand({
      id: 'escala', command: 'transform_object', params: { id: box.id, scale: [2, 2, 2] },
    }, 'mcp');
    expect(result.ok).toBe(true);
    expect(byId(box.id)?.scale).toEqual([-2, 2, 2]);
    store().undo();
    expect(byId(box.id)?.scale).toEqual([-1, 1, 1]);
  });
});
