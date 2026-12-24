/**
 * @file src/store/__tests__/recentModelImport.store.test.ts
 * @description Comprueba la captura de Recientes al importar STL desde Foco y Clásico.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cubeStlBinary } from '../../engine/__tests__/ioFixtures';
import { listNativeRecents, type NativeRecentList } from '../../project/nativeRecents';
import { useFocoLayout } from '../focoLayout';
import * as recents from '../recentModelImports';
import { addBox, resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async original => ({
  ...await original<typeof import('../../utils/platformBridge')>(), isTauriRuntime: () => true,
}));
vi.mock('../../project/nativeRecents', () => ({ listNativeRecents: vi.fn() }));

const list = vi.mocked(listNativeRecents);
const stl = () => ({ name: 'cubo.stl', read: vi.fn(async () => cubeStlBinary()) });
const copied = vi.fn();

describe('Recientes al importar desde el store', () => {
  beforeEach(async () => {
    await resetStore();
    useFocoLayout.setState({ enabled: true });
    recents.useRecentModels.setState({ items: [], status: 'idle' });
    list.mockReset().mockResolvedValue({ enabled: false, items: [] });
    vi.stubGlobal('indexedDB', {});
    copied.mockClear();
    vi.stubGlobal('Blob', class extends Blob {
      constructor(...args: ConstructorParameters<typeof Blob>) {
        super(...args);
        copied();
      }
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useFocoLayout.setState({ enabled: false });
  });

  it('Foco inserta el STL sin crear un Blob con Recientes apagado', async () => {
    expect(await store().importModelFiles([stl()])).toBe(true);
    expect(list).toHaveBeenCalledOnce();
    expect(store().objects).toHaveLength(1);
    expect(store().past).toHaveLength(1);
    expect(copied).not.toHaveBeenCalled();
  });

  it('cancelar mientras responde el puente conserva la escena y el historial sin copiar', async () => {
    await addBox(5);
    const { objects, past } = store();
    let finish!: (value: NativeRecentList) => void;
    list.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const file = stl();
    const action = store().importModelFiles([file]);
    await vi.waitFor(() => expect(file.read).toHaveBeenCalledOnce());
    expect(list).toHaveBeenCalledOnce();
    expect(store().cancelBusyOperation()).toBe(true);
    expect(await action).toBe(false);
    finish({ enabled: true, items: [] });
    await Promise.resolve();
    expect(store().objects).toEqual(objects);
    expect(store().past).toEqual(past);
    expect(copied).not.toHaveBeenCalled();
  });

  it('una autorización inicial fuera de plazo deja importar sin archivar el STL', async () => {
    vi.useFakeTimers();
    let finish!: (value: NativeRecentList) => void;
    list.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const file = stl();
    const action = store().importModelFiles([file]);
    await vi.waitFor(() => expect(file.read).toHaveBeenCalledOnce());
    await vi.advanceTimersByTimeAsync(recents.NATIVE_RECENTS_TIMEOUT_MS + 1);
    vi.useRealTimers();
    finish({ enabled: true, items: [] });

    expect(await action).toBe(true);
    expect(store().objects).toHaveLength(1);
    expect(store().past).toHaveLength(1);
    expect(list).toHaveBeenCalledOnce();
    expect(copied).not.toHaveBeenCalled();
    expect(recents.useRecentModels.getState()).toMatchObject({ items: [], status: 'unavailable' });
  });

  it('Clásico importa sin iniciar la captura de Recientes', async () => {
    useFocoLayout.setState({ enabled: false });
    const capture = vi.spyOn(recents, 'captureRecentFiles');
    expect(await store().importModelFiles([stl()])).toBe(true);
    expect(capture).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
  });
});
