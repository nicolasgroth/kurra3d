/**
 * @file src/store/recentModelNativeCapture.test.ts
 * @description Verifica que la captura de modelos respete la preferencia nativa antes de copiar bytes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listNativeRecents, type NativeRecentList } from '../project/nativeRecents';
import {
  captureRecentFiles, hydrateRecentModels, NATIVE_RECENTS_TIMEOUT_MS, rememberModelImports, useRecentModels,
} from './recentModelImports';
import { recentStorage } from './recentModelStorage';

vi.mock('../utils/platformBridge', () => ({ isTauriRuntime: () => true }));
vi.mock('../project/nativeRecents', () => ({ listNativeRecents: vi.fn() }));
vi.mock('./recentModelStorage', async original => ({
  ...await original<typeof import('./recentModelStorage')>(), recentStorage: vi.fn(),
}));

const list = vi.mocked(listNativeRecents);
const model = (name: string, byte = 1) => ({ name, read: async () => new Uint8Array([byte]).buffer });
const copied = vi.fn();

async function guardarAnterior() {
  const file = model('anterior.stl');
  const batch = captureRecentFiles();
  await batch.capture(file, await file.read());
  await rememberModelImports([file], false, batch);
  const [previous] = useRecentModels.getState().items;
  expect(previous).toMatchObject({ saved: true, file: { name: file.name } });
  vi.mocked(recentStorage).mockClear();
  copied.mockClear();
  return previous;
}

describe('Captura de modelos recientes en Tauri', () => {
  beforeEach(() => {
    list.mockReset().mockResolvedValue({ enabled: true, items: [] });
    vi.mocked(recentStorage).mockReset().mockImplementation(async change => change.type === 'save' ? change.rows : []);
    useRecentModels.setState({ items: [], status: 'idle' });
    vi.stubGlobal('indexedDB', {});
    copied.mockClear();
    vi.stubGlobal('Blob', class extends Blob {
      constructor(...args: ConstructorParameters<typeof Blob>) {
        super(...args);
        copied();
      }
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it.each(['desactivados', 'con error nativo'])('no copia ni publica modelos con Recientes %s', async mode => {
    // La consulta siguiente ya respondería «sí». Una negativa previa sigue protegiendo este lote.
    if (mode === 'desactivados') list.mockResolvedValueOnce({ enabled: false, items: [] });
    else list.mockRejectedValueOnce(new Error('IPC'));

    const file = model('pieza.stl');
    const batch = captureRecentFiles();
    await batch.capture(file, await file.read());
    await rememberModelImports([file], false, batch);
    expect(list).toHaveBeenCalledTimes(1);
    expect(copied).not.toHaveBeenCalled();
    expect(batch.files.size).toBe(0);
    expect(useRecentModels.getState().items).toEqual([]);
    expect(recentStorage).not.toHaveBeenCalled();
  });

  it('consulta una vez por lote y conserva los bytes tras transferir cada archivo', async () => {
    const files = [model('uno.stl'), model('dos.stl', 2)];
    const batch = captureRecentFiles();
    for (const [index, file] of files.entries()) {
      const buffer = await file.read();
      await batch.capture(file, buffer);
      structuredClone(buffer, { transfer: [buffer] });
      expect(buffer.byteLength).toBe(0);
      expect(await batch.files.get(file)?.arrayBuffer()).toEqual(new Uint8Array([index + 1]).buffer);
    }
    expect(list).toHaveBeenCalledTimes(1);
    await rememberModelImports(files, false, batch);
    expect(useRecentModels.getState().items.map(item => item.file.name)).toEqual(['uno.stl', 'dos.stl']);
  });

  it('vuelve a comprobar la preferencia si se desactivó mientras se analizaba el modelo', async () => {
    await guardarAnterior();
    const file = model('pieza.stl');
    const batch = captureRecentFiles();
    await batch.capture(file, await file.read());
    expect(copied).toHaveBeenCalledOnce();
    list.mockResolvedValue({ enabled: false, items: [] });
    await rememberModelImports([file], false, batch);
    expect(recentStorage).not.toHaveBeenCalled();
    expect(useRecentModels.getState().items).toHaveLength(0);
  });

  it('conserva la copia visible si falla la consulta al importar o recargar', async () => {
    const previous = await guardarAnterior();
    list.mockRejectedValue(new Error('IPC'));
    const file = model('fallido.stl');
    const batch = captureRecentFiles();
    await batch.capture(file, await file.read());
    await rememberModelImports([file], false, batch);
    expect(useRecentModels.getState().items).toEqual([previous]);
    await hydrateRecentModels();
    expect(useRecentModels.getState().items).toEqual([previous]);
    expect(useRecentModels.getState().status).toBe('unavailable');
    expect(copied).not.toHaveBeenCalled();
    expect(recentStorage).not.toHaveBeenCalled();
  });

  it('limita la consulta al abrir Recientes e ignora una respuesta tardía', async () => {
    const previous = await guardarAnterior();
    vi.useFakeTimers();
    let finish!: (value: NativeRecentList) => void;
    list.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const hydration = hydrateRecentModels();
    await vi.advanceTimersByTimeAsync(NATIVE_RECENTS_TIMEOUT_MS);
    expect(useRecentModels.getState()).toMatchObject({ status: 'unavailable', preferenceFailed: true });
    await hydration;
    finish({ enabled: false, items: [] });
    await vi.advanceTimersByTimeAsync(0);
    expect(useRecentModels.getState().items).toEqual([previous]);
    expect(recentStorage).not.toHaveBeenCalled();
  });

  it('conserva el modelo previo sin copiar el nuevo si la autorización inicial llega tarde', async () => {
    const previous = await guardarAnterior();
    vi.useFakeTimers();
    let finish!: (value: NativeRecentList) => void;
    list.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const file = model('lento.stl');
    const batch = captureRecentFiles();
    const pending = batch.capture(file, await file.read());
    await vi.advanceTimersByTimeAsync(NATIVE_RECENTS_TIMEOUT_MS);
    finish({ enabled: true, items: [] });
    await pending;
    await rememberModelImports([file], false, batch);
    expect(copied).not.toHaveBeenCalled();
    expect(recentStorage).not.toHaveBeenCalled();
    expect(useRecentModels.getState().items).toEqual([previous]);
    expect(useRecentModels.getState().status).toBe('unavailable');
  });

  it('mantiene la lista previa si vence la verificación final tras copiar el archivo', async () => {
    const previous = await guardarAnterior();
    vi.useFakeTimers();
    const file = model('pieza.stl');
    const batch = captureRecentFiles();
    await batch.capture(file, await file.read());
    let finish!: (value: NativeRecentList) => void;
    list.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const pending = rememberModelImports([file], false, batch);
    await vi.advanceTimersByTimeAsync(NATIVE_RECENTS_TIMEOUT_MS);
    // Una respuesta afirmativa fuera de plazo ya no puede publicar el lote.
    finish({ enabled: true, items: [] });
    await pending;
    expect(recentStorage).not.toHaveBeenCalled();
    expect(useRecentModels.getState().items).toEqual([previous]);
    expect(useRecentModels.getState().status).toBe('unavailable');
  });

  it('descarta la respuesta nativa tardía si se canceló la importación', async () => {
    let finish!: (value: NativeRecentList) => void;
    list.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const controller = new AbortController();
    const file = model('pieza.stl');
    const batch = captureRecentFiles(controller.signal);
    const pending = batch.capture(file, await file.read());
    expect(list).toHaveBeenCalledTimes(1);
    controller.abort();
    finish({ enabled: true, items: [] });
    await pending;
    expect(copied).not.toHaveBeenCalled();
    expect(batch.files.size).toBe(0);
  });
});
