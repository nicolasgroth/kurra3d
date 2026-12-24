/**
 * @file src/store/__tests__/toastReturnOnUndo.store.test.ts
 * @description El aviso de malla abierta con «Reparar malla» se va al reparar y vuelve al deshacer, a la vista y en el centro
 * de mensajes, sin duplicarse aunque se deshaga y rehaga varias veces; su botón sirve de nuevo. No vuelve lo que no ofrecía
 * arreglar la malla ni lo de otro proyecto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { APP_BUILD_POLICY, buildSceneObject } from '../../core/scene/sceneObjects';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

const NOTICE = 'La malla está abierta';

/** Cubo de 10 mm sin una cara, con el aviso con el que entraría al importarlo. */
function importOpenCube() {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? 10 : 0, i & 2 ? 10 : 0, i & 4 ? 10 : 0);
  const idx = [0, 2, 3, 0, 3, 1, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5];
  const obj = buildSceneObject(
    { id: 'open', name: 'abierto', source: 'import', mesh: { positions: new Float32Array(p), indices: new Uint32Array(idx), normals: new Float32Array(24) }, position: [0, 0, 0], color: '#38bdf8' } as never,
    APP_BUILD_POLICY,
  );
  useKuraStore.setState({ objects: [obj], selectedIds: [obj.id] } as never);
  store().addToast(NOTICE, 'warning', { label: 'Reparar malla', run: () => void store().repairObjectMesh('open'), targetIds: ['open'], watch: 'mesh' }, { objectIds: ['open'] });
}
const shown = () => store().toasts.filter((x) => x.text === NOTICE);
const kept = () => store().toastHistory.filter((x) => x.text === NOTICE);

beforeEach(async () => {
  await resetStore();
  store().resetMessages();
});

describe('aviso de reparar tras deshacer', () => {
  it('se va al reparar, vuelve al deshacer, se va al rehacer; nunca hay dos', async () => {
    importOpenCube();
    await store().repairObjectMesh('open');
    expect([shown(), kept()]).toEqual([[], []]);
    for (let i = 0; i < 3; i++) {
      store().undo();
      expect([shown().length, kept().length]).toEqual([1, 1]);
      store().redo();
      expect([shown().length, kept().length]).toEqual([0, 0]);
    }
  });

  it('también si se reparó con el botón del propio aviso, y el que vuelve repara de nuevo', async () => {
    importOpenCube();
    const repairFromNotice = async () => {
      store().runToastAction(shown()[0].id, shown()[0].action!);
      await expect.poll(() => store().objects[0].stats.isManifold).toBe(true);
      await expect.poll(() => store().busyOperation).toBeNull();
    };
    await repairFromNotice();
    store().undo();
    expect(kept()[0].applied).toBeUndefined();
    await repairFromNotice();
    expect(kept()).toEqual([]);
    store().undo();
    expect([shown().length, kept().length]).toEqual([1, 1]);
  });

  it('si la persona lo había cerrado, vuelve solo al centro de mensajes', async () => {
    importOpenCube();
    store().dismissToast(shown()[0].id);
    await store().repairObjectMesh('open');
    store().undo();
    expect([shown().length, kept().length]).toEqual([0, 1]);
  });

  it('borrar la pieza y deshacer también lo devuelve; una advertencia sin arreglo de malla no', () => {
    importOpenCube();
    store().addToast('Fuera de la cama', 'warning', undefined, { objectIds: ['open'] });
    store().deleteObjects(['open']);
    expect(kept()).toEqual([]);
    store().undo();
    expect(kept()).toHaveLength(1);
    expect(store().toastHistory.map((x) => x.text)).not.toContain('Fuera de la cama');
  });

  it('sin advertencia previa vuelve el error que ofrecía reparar; con ella, el error no se repite', async () => {
    const failCut = () => store().addToast('Error: malla abierta', 'error', { label: 'Reparar malla', run: () => undefined, targetIds: ['open'], watch: 'mesh' });
    const texts = () => store().toastHistory.filter((x) => x.actions?.some((a) => a.watch === 'mesh')).map((x) => x.text);
    importOpenCube();
    store().removeToastHistoryEntry(kept()[0].id);
    failCut();
    await store().repairObjectMesh('open');
    store().undo();
    expect(texts()).toEqual(['Error: malla abierta']);

    importOpenCube();
    failCut();
    await store().repairObjectMesh('open');
    store().undo();
    expect(texts()).toEqual([NOTICE]);
  });

  it('un proyecto nuevo olvida los avisos del anterior', async () => {
    importOpenCube();
    const before = store().objects;
    await store().repairObjectMesh('open');
    store().newProject();
    useKuraStore.setState({ objects: before } as never);
    expect(kept()).toEqual([]);
  });
});
