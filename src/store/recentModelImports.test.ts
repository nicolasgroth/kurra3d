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
import { captureRecentFiles, clearRecentModels, rememberModelImports, removeRecentModel, useRecentModels } from './recentModelImports';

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

describe('Identidad de modelos en la sesión sin acceso a IndexedDB', () => {
  const pick = (name: string, content: Blob) => ({ name, read: vi.fn(async () => content), content });

  async function remember(...files: ReturnType<typeof pick>[]) {
    const capture = captureRecentFiles();
    for (const file of files) capture.capture(file, file.content);
    await rememberModelImports(files, false, capture);
    for (const file of files) expect(file.read).not.toHaveBeenCalled();
  }

  beforeEach(() => {
    useRecentModels.setState({ items: [], status: 'idle' });
    vi.mocked(isTauriRuntime).mockReturnValue(false);
    vi.mocked(recentPreference).mockReturnValue(true);
  });

  it('permite quitar una fila que nunca pudo escribirse', async () => {
    await remember(pick('temporal.stl', new Blob(['pieza'])));
    expect(await removeRecentModel(items()[0].id)).toBe(true);
    expect(items()).toHaveLength(0);
  });

  it('no repone otra fila de sesión que se quitó mientras se comparaban los bytes', async () => {
    const a = pick('A.stl', new Blob(['A']));
    await remember(a, pick('B.stl', new Blob(['B'])));
    const b = items()[1].id;
    const block = a.content.slice();
    const bytes = await block.arrayBuffer();
    vi.spyOn(a.content, 'slice').mockReturnValue(block);
    const read = vi.spyOn(block, 'arrayBuffer').mockImplementationOnce(async () => {
      await removeRecentModel(b);
      return bytes;
    });
    await remember(pick('A.stl', new Blob(['A'])));
    expect(read).toHaveBeenCalledOnce();
    expect(items().map(item => item.file.name)).toEqual(['A.stl']);
  });

  it('recoloca un archivo idéntico sin expulsar otra pieza y respeta el orden de lote', async () => {
    const batch = Array.from({ length: 6 }, (_, i) => pick(i + '.ply', new Blob([String(i)])));
    await remember(...batch);
    const id = items()[5].id;
    await remember(pick('5.ply', new Blob(['5'])), pick('5.ply', new Blob(['5'])));
    expect(items().map(item => item.file.name)).toEqual(['5.ply', '0.ply', '1.ply', '2.ply', '3.ply', '4.ply']);
    expect(items()[0].id).toBe(id);
  });

  it('compara hasta el último bloque incluso con igual nombre y tamaño', async () => {
    const prefix = new Uint8Array(1024 * 1024);
    const large = (end: string) => pick('pieza.3mf', new Blob([prefix, end]));
    const first = large('a');
    const readEntireBlob = vi.spyOn(first.content, 'arrayBuffer');
    await remember(first);
    const id = items()[0].id;
    await remember(large('b'));
    expect(items()).toHaveLength(2);
    await remember(large('a'));
    expect(items()).toHaveLength(2);
    expect(items()[0].id).toBe(id);
    expect(readEntireBlob).not.toHaveBeenCalled();
  });

  it('distingue el mismo OBJ con distintos materiales y reconoce la combinación exacta', async () => {
    const obj = () => pick('pieza.obj', new Blob(['modelo']));
    const material = (text: string) => pick('color.mtl', new Blob([text]));
    await remember(obj(), material('Kd 1 0 0'));
    const id = items()[0].id;
    await remember(obj(), material('Kd 0 0 1'));
    await remember(obj(), material('Kd 1 0 0'));
    expect(items()).toHaveLength(2);
    expect(items()[0].id).toBe(id);
  });
});
