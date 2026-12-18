/**
 * @file src/store/recentModelImports.test.ts
 * @description Prueba la lista de importaciones, su orden y la preferencia de privacidad.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isTauriRuntime } from '../utils/platformBridge';
import { recentPreference } from '../utils/recentProjects';
import { listNativeRecents, type NativeRecentList } from '../project/nativeRecents';
import { clearRecentModels, rememberModelImports, useRecentModels } from './recentModelImports';

vi.mock('../utils/platformBridge', () => ({ isTauriRuntime: vi.fn() }));
vi.mock('../utils/recentProjects', () => ({ recentPreference: vi.fn() }));
vi.mock('../project/nativeRecents', () => ({ listNativeRecents: vi.fn() }));

const source = (name: string) => ({ name, read: vi.fn(async () => new ArrayBuffer(0)) });
const items = () => useRecentModels.getState().items;

describe('rememberModelImports', () => {
  beforeEach(() => {
    clearRecentModels();
    vi.mocked(isTauriRuntime).mockReturnValue(false);
    vi.mocked(recentPreference).mockReturnValue(true);
    vi.mocked(listNativeRecents).mockReset();
  });

  it('conserva seis entradas en orden de lote y desplaza la última al importar otra', async () => {
    const files = Array.from({ length: 8 }, (_, i) => source(i + '.stl'));
    await rememberModelImports(files, false);
    expect(items().map(item => item.file)).toEqual(files.slice(0, 6));
    const next = source('extra.3mf');
    await rememberModelImports([next], false);
    expect(items().map(item => item.file)).toEqual([next, ...files.slice(0, 5)]);
  });

  it('mueve el mismo origen al inicio y conserva el homónimo de otra carpeta', async () => {
    const a = source('pieza.stl');
    const b = source('pieza.stl');
    await rememberModelImports([a, b], false);
    await rememberModelImports([b], true);
    expect(items()).toHaveLength(2);
    expect(items()[0]?.file).toBe(b);
    expect(items()[0]?.asReference).toBe(true);
    expect(items()[1]?.file).toBe(a);
    expect(items()[1]?.asReference).toBe(false);
  });

  it('asocia los MTL solo al OBJ y recuerda referencias sin leer archivos', async () => {
    const files = ['a.MTL', 'b.mtl', 'pieza.OBJ', 'otra.ply', 'nota.txt'].map(source);
    await rememberModelImports(files, true);
    expect(items().map(item => item.file)).toEqual(files.slice(2, 4));
    expect(items()[0]?.materials).toEqual(files.slice(0, 2));
    expect(items()[1]?.materials).toEqual([]);
    expect(items().every(item => item.asReference)).toBe(true);
    for (const file of files) expect(file.read).not.toHaveBeenCalled();
  });

  it.each([true, false])('vacía el historial al desactivarlo con Tauri=%s', async native => {
    await rememberModelImports([source('antes.obj')], false);
    vi.mocked(isTauriRuntime).mockReturnValue(native);
    vi.mocked(recentPreference).mockReturnValue(native);
    vi.mocked(listNativeRecents).mockResolvedValue({ enabled: !native, items: [] });
    await rememberModelImports([source('después.obj')], false);
    expect(items()).toEqual([]);
  });

  it('descarta una consulta nativa pendiente si se limpia el historial', async () => {
    vi.mocked(isTauriRuntime).mockReturnValue(true);
    let resolve!: (list: NativeRecentList) => void;
    vi.mocked(listNativeRecents).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const pending = rememberModelImports([source('anterior.stl')], false);
    clearRecentModels();
    resolve({ enabled: true, items: [] });
    await pending;
    expect(items()).toEqual([]);
  });

  it('no publica modelos si la preferencia web es ilegible', async () => {
    vi.mocked(recentPreference).mockReturnValue(null);
    await rememberModelImports([source('privado.stl')], false);
    expect(items()).toEqual([]);
    expect(useRecentModels.getState().status).toBe('unavailable');
  });

  it('omite la entrada si falla la consulta nativa', async () => {
    vi.mocked(isTauriRuntime).mockReturnValue(true);
    vi.mocked(listNativeRecents).mockRejectedValueOnce(new Error('IPC'));
    await rememberModelImports([source('pieza.stl')], false);
    expect(items()).toEqual([]);
  });
});
