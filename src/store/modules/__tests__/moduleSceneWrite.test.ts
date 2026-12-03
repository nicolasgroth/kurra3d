/**
 * @file src/store/modules/__tests__/moduleSceneWrite.test.ts
 * @description La capacidad `runSceneWrite` de los comandos de módulos (la usa `split_by_zones`, el primer comando de
 * escritura de un módulo): aplica el cambio en un solo paso de historial que un deshacer revierte entero; rechaza el
 * cambio si el objeto cambió mientras calculaba (objeto obsoleto) y, si la tarea del motor falla, deja la escena y el
 * historial como estaban y el error tipado llega al bus; cancelar no es un error (aviso informativo y error tipado
 * `cancelled`); con otra operación en curso responde `busy`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { coarseMannequinMesh } from '../../../engine/zones/__tests__/zoneFixtures';
import { useKuraStore } from '../../useKuraStore';
import { store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { runCommand, useModuleTestEnvironment } from './moduleTestUtils';

useModuleTestEnvironment();

/** El muñeco en la escena, con el módulo encendido; sin conectores el corte es rápido. */
async function withMannequin() {
  const obj = { ...makeObject('muneco', await coarseMannequinMesh()), name: 'Muñeco' };
  useKuraStore.setState({ objects: [obj] });
  setModuleEnabled('kura.split-zones', true);
  return obj;
}
const ARGS = { objectId: 'muneco', connectorType: 'none' };

describe('runSceneWrite (escritura de escena de un módulo)', () => {
  it('un solo paso de historial; deshacer devuelve la escena original', async () => {
    const obj = await withMannequin();
    const depth = store().past.length;
    const res = await runCommand('split_by_zones', ARGS);
    expect(res.ok, res.error).toBe(true);
    expect(store().objects).toHaveLength(6);
    expect(store().objects.some((o) => o.id === obj.id)).toBe(false);
    expect(store().past).toHaveLength(depth + 1);
    // Las piezas quedan seleccionadas.
    expect(store().selectedIds).toEqual(store().objects.map((o) => o.id));
    store().undo();
    expect(store().objects).toHaveLength(1);
    expect(store().objects[0].id).toBe(obj.id);
    expect(store().objects[0].mesh.positions).toEqual(obj.mesh.positions);
    expect(store().past).toHaveLength(depth);
  }, 60_000);

  it('rechaza el cambio si el objeto cambió mientras calculaba', async () => {
    await withMannequin();
    const depth = store().past.length;
    const pending = runCommand('split_by_zones', ARGS);
    // Mientras corre, el objeto se mueve: el resultado ya no corresponde a la escena.
    const moved = { ...store().objects[0], position: [5, 0, 0] as [number, number, number] };
    useKuraStore.setState({ objects: [moved] });
    const res = await pending;
    expect(res.ok).toBe(false);
    expect(store().objects).toEqual([moved]);
    expect(store().past).toHaveLength(depth);
  }, 60_000);

  it('si la tarea falla, la escena y el historial quedan igual y el error tipado llega al bus', async () => {
    await withMannequin();
    const before = store().objects;
    const depth = store().past.length;
    const res = await runCommand('split_by_zones', { ...ARGS, meshFingerprint: 'otra-malla' });
    expect(res).toMatchObject({ ok: false, errorCode: 'ZONES_STALE' });
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(depth);
    expect(store().busyOperation).toBeNull();
  }, 60_000);

  it('cancelar no es un error: aviso informativo, error tipado cancelled y la escena igual', async () => {
    await withMannequin();
    const before = store().objects;
    const depth = store().past.length;
    const pending = runCommand('split_by_zones', ARGS);
    await vi.waitFor(() => expect(store().busyProgress?.cancellable).toBe(true));
    expect(store().cancelBusyOperation()).toBe(true);
    const res = await pending;
    expect(res).toMatchObject({ ok: false, errorCode: 'cancelled' });
    expect(store().toasts.some((t) => t.kind === 'info')).toBe(true);
    expect(store().toasts.some((t) => t.kind === 'error')).toBe(false);
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(depth);
    expect(store().busyOperation).toBeNull();
  }, 60_000);

  it('con otra operación en curso responde busy sin tocar la escena', async () => {
    await withMannequin();
    const before = store().objects;
    useKuraStore.setState({ busyOperation: 'otra' });
    const res = await runCommand('split_by_zones', ARGS);
    expect(res).toMatchObject({ ok: false, errorCode: 'busy' });
    expect(store().objects).toBe(before);
    useKuraStore.setState({ busyOperation: null });
  });
});
