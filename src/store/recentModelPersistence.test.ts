/**
 * @file src/store/recentModelPersistence.test.ts
 * @description Verifica la integridad de las copias, los fallos de cuota y el borrado concurrente.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recentStorage, type StoredModel } from './recentModelStorage';
import {
  captureRecentFiles, clearRecentModels, hydrateRecentModels, rememberModelImports, useRecentModels,
} from './recentModelImports';

vi.mock('../utils/platformBridge', () => ({ isTauriRuntime: () => false }));
vi.mock('../utils/recentProjects', () => ({ recentPreference: () => true }));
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

  it('una escritura fallida avisa del problema y deja el origen disponible solo en la sesión', async () => {
    const file = { name: row.file.name, read: async () => row.file.data };
    const capture = captureRecentFiles();
    capture.capture(file, row.file.data);
    store.mockRejectedValueOnce(new Error('QuotaExceededError'));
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
