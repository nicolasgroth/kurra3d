/**
 * @file src/store/__tests__/detectStructuresReuse.store.test.ts
 * @description Detectar sub-partes no corre dos veces: con la misma malla y la misma sensibilidad devuelve lo ya
 * detectado (con su aviso) sin llamar al motor ni tomar el bloqueo, por la interfaz y por el bus. Con otra sensibilidad,
 * otra pieza o la malla cambiada sí recalcula; mover, girar o escalar la pieza no cambia su malla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getEngineClient, type EngineClient } from '../../core/operations/engineClient';
import { t } from '../../i18n';
import { setStoreEngineClient } from '../storeContext';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

let calls: string[] = [];
const detections = () => calls.filter((name) => name === 'detectStructures').length;

describe('detectar sub-partes no repite el cálculo', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ segmentationCreaseDeg: 28 });
    calls = [];
    const real = getEngineClient();
    const counting = Object.create(real) as EngineClient;
    counting.run = ((ctx, name, args, onProgress) => {
      calls.push(name);
      return real.run(ctx, name, args, onProgress);
    }) as EngineClient['run'];
    setStoreEngineClient(counting);
  });
  afterEach(() => setStoreEngineClient(null));

  it('misma malla y sensibilidad: una sola llamada, el mismo resultado y sin tomar el bloqueo', async () => {
    const box = await addBox(20);
    const first = await store().detectObjectStructures(box.id, 28);
    expect(first!.creaseAngleDeg).toBe(28);
    useKuraStore.setState({ toasts: [] });
    const pending = store().detectObjectStructures(box.id, 28);
    expect(store().busyOperation).toBeNull();
    expect(await pending).toBe(first);
    expect(detections()).toBe(1);
    expect(store().toasts.at(-1)?.text).toBe(t('es', 'toast.structuresDetected.one', { count: 1 }));
  });

  it('mover, girar y escalar no obliga a detectar de nuevo', async () => {
    const box = await addBox(20);
    await store().detectObjectStructures(box.id);
    store().setObjectTransform(box.id, { position: [10, 0, 5], rotation: [0, 1, 0], scale: [2, 1, 1] }, true);
    await store().detectObjectStructures(box.id);
    expect(detections()).toBe(1);
  });

  it('otra sensibilidad, otra pieza o la malla cambiada sí recalculan', async () => {
    const box = await addBox(20);
    const other = await addBox(12, [50, 0, 0]);
    await store().detectObjectStructures(box.id, 28);
    expect((await store().detectObjectStructures(box.id, 40))!.creaseAngleDeg).toBe(40);
    expect(detections()).toBe(2);
    expect((await store().detectObjectStructures(other.id, 40))!.objectId).toBe(other.id);
    expect(detections()).toBe(3);
    expect(await store().refineSelectedMesh(other.id, 4)).toBe(true);
    await store().detectObjectStructures(other.id, 40);
    expect(detections()).toBe(4);
  });

  it('el comando detect_structures usa lo ya detectado y responde lo mismo', async () => {
    const box = await addBox(20);
    const run = (id: string) => store().executeCommand({ id, command: 'detect_structures', params: { objectId: box.id, creaseAngleDeg: 30 } }, 'mcp');
    const first = await run('1');
    const second = await run('2');
    expect(first.ok).toBe(true);
    expect(second.result).toEqual(first.result);
    expect(detections()).toBe(1);
  });
});
