/**
 * @file src/store/recentModelPersistence.test.ts
 * @description Verifica la integridad de las copias, los fallos de cuota y el borrado concurrente.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recentPreference } from '../utils/recentProjects';
import { recentStorage, type StoredModel } from './recentModelStorage';
import {
  captureRecentFiles, clearRecentModels, hydrateRecentModels, rememberModelImports, removeRecentModel, subscribeRecentModels, useRecentModels,
} from './recentModelImports';

vi.mock('../utils/platformBridge', () => ({ isTauriRuntime: () => false }));
vi.mock('../utils/recentProjects', () => ({ RECENT_REMEMBER_KEY: 'remember', recentPreference: vi.fn(() => true) }));
vi.mock('./recentModelStorage', async original => ({
  ...await original<typeof import('./recentModelStorage')>(), recentStorage: vi.fn(),
}));

const store = vi.mocked(recentStorage);
const state = () => useRecentModels.getState();
const row: StoredModel = {
  id: 'una', time: 1, order: 0, asReference: false,
  file: { name: 'copia.stl', data: new Blob(['STL']) }, materials: [],
};

describe('Persistencia de recientes', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', {});
    store.mockReset().mockResolvedValue([]);
    useRecentModels.setState({ items: [], status: 'idle' });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('una preferencia ilegible impide leer y borrar copias del perfil', async () => {
    vi.mocked(recentPreference).mockReturnValueOnce(null);
    await hydrateRecentModels();
    expect(state().status).toBe('unavailable');
    expect(state().items).toEqual([]);
    expect(store).not.toHaveBeenCalled();
  });

  it('desactivar recientes limpia las copias existentes al iniciar', async () => {
    vi.mocked(recentPreference).mockReturnValueOnce(false);
    await hydrateRecentModels();
    expect(store).toHaveBeenCalledWith({ type: 'clear', ifPresent: true });
    expect(state().items).toEqual([]);
  });

  it('no confirma un borrado sin disco aunque la lista aún no se haya cargado', async () => {
    vi.stubGlobal('indexedDB', undefined);
    expect(await clearRecentModels()).toBe(false);
    expect(state().status).toBe('error');
    expect(store).not.toHaveBeenCalled();
  });

  it('una copia que se abrió durante un borrado lento no puede reaparecer con otro ID', async () => {
    store.mockResolvedValueOnce([row]);
    await hydrateRecentModels();
    const { file } = state().items[0];
    let finish!: () => void;
    const wait = new Promise<StoredModel[]>(resolve => { finish = () => resolve([]); });
    store.mockReturnValueOnce(wait);
    const clearing = clearRecentModels();
    expect(state().status).toBe('deleting');
    const capture = captureRecentFiles();
    capture.capture(file, row.file.data);
    finish();
    expect(await clearing).toBe(true);
    await rememberModelImports([file], false, capture);
    expect(state().items).toEqual([]);
    expect(store).toHaveBeenCalledTimes(2);
  });

  it('no escribe un modelo en cola si otra pestaña desactiva Recientes', async () => {
    const events = new EventTarget();
    vi.stubGlobal('window', events);
    const unsubscribe = subscribeRecentModels();
    let finish!: (rows: StoredModel[]) => void;
    store.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const loading = hydrateRecentModels();
    try {
      await vi.waitFor(() => expect(store).toHaveBeenCalledWith({ type: 'load' }));
      const file = { name: row.file.name, read: async () => row.file.data };
      const capture = captureRecentFiles();
      capture.capture(file, row.file.data);
      const saving = rememberModelImports([file], false, capture);
      await vi.waitFor(() => expect(state().status).toBe('saving'));
      events.dispatchEvent(Object.assign(new Event('storage'), { key: 'remember', newValue: '0' }));
      finish([]);
      await Promise.all([loading, saving]);
      expect(state().items).toEqual([]);
      expect(store).toHaveBeenCalledTimes(1);
    } finally {
      finish([]);
      unsubscribe();
    }
  });

  it('confirma A aunque otra pestaña quite B durante el guardado y elimina A incluso con saved desactualizado', async () => {
    vi.stubGlobal('window', new EventTarget());
    let listener!: Channel;
    class Channel {
      onmessage?: (event: MessageEvent) => void;
      constructor() { listener = this; }
      postMessage() {}
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', Channel);
    const unsubscribe = subscribeRecentModels();
    let disk = [row];
    store.mockImplementation(async change => {
      if (change.type === 'save') {
        // El disco ya confirmó A, pero la promesa aún no devolvió el resultado.
        const committed = [...change.rows, ...disk];
        disk = committed.filter(item => item.id !== row.id);
        listener.onmessage?.(new MessageEvent('message', {
          data: { sender: 'otra', type: 'remove', id: row.id },
        }));
        return committed;
      }
      if (change.type === 'remove') disk = disk.filter(item => item.id !== change.id);
      return disk;
    });
    try {
      await hydrateRecentModels();
      expect(state().items[0].id).toBe(row.id);
      const file = { name: 'A.stl', read: async () => row.file.data };
      const capture = captureRecentFiles();
      capture.capture(file, row.file.data);
      await rememberModelImports([file], false, capture);
      const [{ id }] = disk;
      expect(id).not.toBe(row.id);
      expect.soft(state().items).toMatchObject([{ id, saved: true }]);

      // Simula una vista antigua que todavía muestra A como temporal.
      useRecentModels.setState({ items: state().items.map(item => ({ ...item, saved: false })) });
      expect(await removeRecentModel(id)).toBe(true);
      expect.soft(store).toHaveBeenCalledWith({ type: 'remove', id });
      expect(state().items).toEqual([]);
      await hydrateRecentModels();
      expect(state().items).toEqual([]);
    } finally {
      unsubscribe();
    }
  });

  it('mantiene la fila para reintentar si falla el borrado individual', async () => {
    store.mockResolvedValueOnce([row]).mockRejectedValueOnce(new Error('AbortError'));
    await hydrateRecentModels();
    expect(await removeRecentModel(row.id)).toBe(false);
    expect(state()).toMatchObject({ status: 'error', items: [{ id: row.id, saved: true }] });
    expect(await removeRecentModel(row.id)).toBe(true);
    expect(store).toHaveBeenLastCalledWith({ type: 'remove', id: row.id });
    expect(state().items).toEqual([]);
  });

  it('reutiliza el identificador guardado por una pestaña posterior a la carga inicial', async () => {
    await hydrateRecentModels();
    const file = { name: row.file.name, read: async () => new Blob(['STL']) };
    const capture = captureRecentFiles();
    capture.capture(file, await file.read());
    store.mockResolvedValueOnce([row]).mockResolvedValueOnce([row]);
    await rememberModelImports([file], false, capture);
    expect(store).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'save', updating: new Set([row.id]), rows: [expect.objectContaining({ id: row.id })],
    }));
    expect(state().items).toMatchObject([{ id: row.id, saved: true }]);
  });

  it('si se pierde el disco antes de quitar una copia no basta una marca temporal para ocultarla', async () => {
    store.mockResolvedValueOnce([row]);
    await hydrateRecentModels();
    useRecentModels.setState({ items: state().items.map(item => ({ ...item, saved: false })) });
    vi.stubGlobal('indexedDB', undefined);
    expect(await removeRecentModel(row.id)).toBe(false);
    expect(state()).toMatchObject({ status: 'error', items: [{ id: row.id }] });
  });

  it('una escritura fallida avisa del problema y deja el origen disponible solo en la sesión', async () => {
    const file = { name: row.file.name, read: async () => row.file.data };
    const capture = captureRecentFiles();
    capture.capture(file, row.file.data);
    store.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('QuotaExceededError'));
    await rememberModelImports([file], false, capture);
    expect(state().status).toBe('error');
    expect(state().items[0]).toMatchObject({ saved: false, file });
  });

  it('conserva los bytes originales aunque el Worker reciba la propiedad del ArrayBuffer', () => {
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    const file = { name: row.file.name, read: async () => bytes };
    const capture = captureRecentFiles();
    capture.capture(file, bytes);
    structuredClone(bytes, { transfer: [bytes] });
    expect(bytes.byteLength).toBe(0);
    expect(capture.files.get(file)?.size).toBe(3);
  });
});
