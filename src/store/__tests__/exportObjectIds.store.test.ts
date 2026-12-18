/**
 * @file src/store/__tests__/exportObjectIds.store.test.ts
 * @description `export_stl` / `export_3mf` del bus con la app (lo que pide el MCP conectado): `objectIds` exporta solo
 * esos objetos (sólidos visibles, en pose de impresión) con los mismos triángulos y la misma caja que el MCP sin la app;
 * id inexistente, solo no exportables, lista vacía, `plateId` y `onlySelected` como casos borde; el 3MF parcial no lleva
 * los datos de escena y el de escena completa sigue siendo el archivo de la app; `binary: false` da STL en texto;
 * exportar no cambia selección, escena ni historial; sin bytes, `objectIds` es un error y no se descarga nada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRAND } from '../../brand';
import { binaryStlToAscii, exportSceneToBinarySTL, stlBrandHeader } from '../../engine';
import { t } from '../../i18n';
import type { KuraCommandRequest, SceneObject } from '../../types/kura';
import { saveFileSet } from '../../utils/platformBridge';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

type Res = { ok: boolean; result?: Record<string, unknown>; error?: string };
const run = (command: string, params: Record<string, unknown>) =>
  store().executeCommand({ id: 'exp', command: command as KuraCommandRequest['command'], params }, 'mcp') as Promise<Res>;
const bytesOf = (res: Res) => Uint8Array.from(atob(String(res.result!.bytesBase64)), (c) => c.charCodeAt(0));
const stlBody = (bytes: Uint8Array) => Array.from(bytes.subarray(84));
const modelOf = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)['3D/3dmodel.model']);
const entries = (bytes: Uint8Array) => Object.keys(unzipSync(bytes));
const triangleCount3mf = (bytes: Uint8Array) => (modelOf(bytes).match(/<triangle /g) ?? []).length;

/** Caja [min, max] de los vértices del modelo de un 3MF, aplicando la traslación de cada ítem del build. */
function box3mf(bytes: Uint8Array) {
  const xml = modelOf(bytes);
  const offsets = new Map<string, number[]>();
  for (const m of xml.matchAll(/<item objectid="(\d+)"[^>]*transform="([^"]+)"/g)) offsets.set(m[1], m[2].split(' ').slice(9, 12).map(Number));
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const obj of xml.matchAll(/<object id="(\d+)"[\s\S]*?<\/object>/g)) {
    const off = offsets.get(obj[1]) ?? [0, 0, 0];
    for (const v of obj[0].matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)) {
      for (let i = 0; i < 3; i++) {
        const c = Number(v[i + 1]) + off[i];
        min[i] = Math.min(min[i], c);
        max[i] = Math.max(max[i], c);
      }
    }
  }
  return [min, max].map((p) => p.map((c) => Math.round(c * 1000) / 1000));
}

async function threeBoxes() {
  const a = await addBox(10, [-40, 0, 0], { name: 'A' });
  const b = await addBox(20, [0, 0, 0], { name: 'B' });
  const c = await addBox(30, [50, 0, 0], { name: 'C' });
  return { a, b, c };
}

beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', plateSolo: false, projectName: null });
  vi.mocked(saveFileSet).mockClear();
});

afterEach(() => vi.unstubAllGlobals());

describe('export con objectIds (app conectada)', () => {
  it('STL: solo las dos pedidas, los mismos bytes que el motor con esas dos', async () => {
    const { a, c } = await threeBoxes();
    const res = await run('export_stl', { returnBytes: true, objectIds: [a.id, c.id] });
    expect(res.ok, res.error).toBe(true);
    expect(res.result!.triangleCount).toBe(24);
    expect(stlBody(bytesOf(res))).toEqual(stlBody(exportSceneToBinarySTL([byId(a.id)!, byId(c.id)!], stlBrandHeader(BRAND))));
  });

  it('3MF: solo las dos pedidas y sin los datos de escena de Kurra Studio', async () => {
    const { a, c } = await threeBoxes();
    const res = await run('export_3mf', { returnBytes: true, objectIds: [a.id, c.id] });
    expect(res.ok, res.error).toBe(true);
    expect(triangleCount3mf(bytesOf(res))).toBe(24);
    expect(entries(bytesOf(res))).not.toContain('Metadata/kura_scene.json');
  });

  it('id inexistente: error y sin bytes', async () => {
    const { a } = await threeBoxes();
    const res = await run('export_stl', { returnBytes: true, objectIds: [a.id, 'no-existe'] });
    expect(res.ok).toBe(false);
    expect(res.error).toContain(t('es', 'bus.error.notFound', { id: 'no-existe' }));
    expect(res.result?.bytesBase64).toBeUndefined();
    const res3 = await run('export_3mf', { returnBytes: true, objectIds: ['no-existe'] });
    expect(res3.ok).toBe(false);
  });

  it('solo ocultos, negativos o referencias: «nada que exportar»', async () => {
    const hidden = await addBox(10, [0, 0, 0], { name: 'H' });
    store().updateObjectMeta(hidden.id, { visible: false });
    expect(byId(hidden.id)!.visible).toBe(false);
    const neg = await addBox(10, [30, 0, 0], { role: 'negative', name: 'N' });
    const ref = await addBox(10, [60, 0, 0], { role: 'reference', name: 'R' });
    await addBox(10, [90, 0, 0], { name: 'S' });
    for (const command of ['export_stl', 'export_3mf']) {
      const res = await run(command, { returnBytes: true, objectIds: [hidden.id, neg.id, ref.id] });
      expect(res.ok, command).toBe(false);
      expect(res.error, command).toContain(t('es', 'toast.nothingToExport'));
    }
  });

  it('lista vacía = sin lista: el mismo archivo que la escena completa', async () => {
    await threeBoxes();
    for (const command of ['export_stl', 'export_3mf']) {
      const full = await run(command, { returnBytes: true });
      const empty = await run(command, { returnBytes: true, objectIds: [] });
      expect(empty.ok, empty.error).toBe(true);
      expect(Array.from(bytesOf(empty)), command).toEqual(Array.from(bytesOf(full)));
    }
  });

  it('sin objectIds ni plateId el 3MF es el de escena completa de la app (con kura_scene.json)', async () => {
    await threeBoxes();
    const res = await run('export_3mf', { returnBytes: true });
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    const app = vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
    expect(Array.from(bytesOf(res))).toEqual(Array.from(app));
    expect(entries(app)).toContain('Metadata/kura_scene.json');
  });

  it('con plateId: solo las pedidas que están en esa placa', async () => {
    const a = await addBox(10, [10, 0, 0], { name: 'A' });
    await addBox(10, [40, 0, 0], { name: 'B' });
    const p2 = store().createPlate()!;
    const c = await addBox(20, [p2.origin[0] + 10, 0, 0], { name: 'C' });
    await addBox(20, [p2.origin[0] + 50, 0, 0], { name: 'D' });
    const res = await run('export_stl', { returnBytes: true, objectIds: [a.id, c.id], plateId: p2.id });
    expect(res.ok, res.error).toBe(true);
    expect(res.result!.triangleCount).toBe(12);
    const all = await run('export_stl', { returnBytes: true, plateId: p2.id });
    expect(all.result!.triangleCount).toBe(24);
    const c3 = await run('export_3mf', { returnBytes: true, objectIds: [a.id, c.id], plateId: p2.id });
    expect(c3.ok, c3.error).toBe(true);
    expect(triangleCount3mf(bytesOf(c3))).toBe(12);
    const none = await run('export_stl', { returnBytes: true, objectIds: [a.id], plateId: p2.id });
    expect(none.ok).toBe(false);
  });

  it('objectIds junto con onlySelected: error claro', async () => {
    const { a } = await threeBoxes();
    for (const command of ['export_stl', 'export_3mf']) {
      const res = await run(command, { returnBytes: true, objectIds: [a.id], onlySelected: true });
      expect(res.ok, command).toBe(false);
      expect(res.error, command).toContain('onlySelected');
    }
  });

  it('exportar no cambia la selección, la escena ni el historial', async () => {
    const { a, b, c } = await threeBoxes();
    store().setSelection([b.id]);
    const before = { sel: [...store().selectedIds], objs: store().objects, past: store().past.length, future: store().future.length };
    expect((await run('export_stl', { returnBytes: true, objectIds: [a.id, c.id] })).ok).toBe(true);
    expect((await run('export_3mf', { returnBytes: true, objectIds: [a.id, c.id] })).ok).toBe(true);
    expect((await run('export_stl', { returnBytes: true, objectIds: [a.id], binary: false })).ok).toBe(true);
    expect(store().selectedIds).toEqual(before.sel);
    expect(store().objects).toBe(before.objs);
    expect(store().past.length).toBe(before.past);
    expect(store().future.length).toBe(before.future);
  });

  it('sin bytes (descarga del navegador) con objectIds: error y no descarga', async () => {
    const { a } = await threeBoxes();
    vi.stubGlobal('document', {});
    const exportSceneStl = vi.fn(async () => true);
    const exportScene3mf = vi.fn(async () => true);
    useKuraStore.setState({ exportSceneStl, exportScene3mf } as never);
    for (const command of ['export_stl', 'export_3mf']) {
      const res = await run(command, { objectIds: [a.id] });
      expect(res.ok, command).toBe(false);
      expect(res.error, command).toContain('objectIds');
    }
    expect(exportSceneStl).not.toHaveBeenCalled();
    expect(exportScene3mf).not.toHaveBeenCalled();
    expect(saveFileSet).not.toHaveBeenCalled();
  });
});

describe('export_stl con binary: false (app conectada)', () => {
  it('STL en texto con los mismos triángulos que el binario', async () => {
    const { a, b } = await threeBoxes();
    const bin = await run('export_stl', { returnBytes: true, objectIds: [a.id, b.id] });
    const txt = await run('export_stl', { returnBytes: true, objectIds: [a.id, b.id], binary: false });
    expect(txt.ok, txt.error).toBe(true);
    const text = new TextDecoder().decode(bytesOf(txt));
    expect(text.startsWith('solid ')).toBe(true);
    expect((text.match(/facet normal/g) ?? []).length).toBe(24);
    expect(text).toBe(binaryStlToAscii(bytesOf(bin), BRAND.name));
    expect(txt.result!.triangleCount).toBe(24);
  });
});

describe('equivalencia con el MCP sin la app: 3 piezas, 2 ids', () => {
  it('mismos triángulos y la misma caja en STL (binario y texto) y 3MF', async () => {
    const { a, c } = await threeBoxes();
    const HEADLESS_PATH = ['..', '..', '..', 'mcp-server', 'src', 'headlessEngine'].join('/');
    const mod = (await import(/* @vite-ignore */ HEADLESS_PATH)) as {
      KuraHeadlessEngine: new () => {
        addObject(o: SceneObject): unknown;
        exportStl(input: { outputPath: string; objectIds?: string[]; binary?: boolean }): Promise<{ path: string; triangles: number }>;
        export3mf(input: { outputPath: string; objectIds?: string[] }): Promise<{ path: string; triangles: number }>;
      };
    };
    const headless = new mod.KuraHeadlessEngine();
    for (const o of store().objects) headless.addObject(structuredClone(o));
    const proc = (globalThis as unknown as { process: { getBuiltinModule: (id: string) => unknown } }).process;
    const fs = proc.getBuiltinModule('node:fs') as {
      readFileSync(p: string): Uint8Array; mkdtempSync(p: string): string; rmSync(p: string, o: { recursive: boolean; force: boolean }): void;
    };
    const os = proc.getBuiltinModule('node:os') as { tmpdir(): string };
    const dir = fs.mkdtempSync(`${os.tmpdir()}/kura-ids-`);
    try {
      const ids = [a.id, c.id];

      const appStl = bytesOf(await run('export_stl', { returnBytes: true, objectIds: ids }));
      const mcpStl = fs.readFileSync((await headless.exportStl({ outputPath: `${dir}/m.stl`, objectIds: ids })).path);
      expect(stlBody(new Uint8Array(mcpStl))).toEqual(stlBody(appStl));

      const appAscii = new TextDecoder().decode(bytesOf(await run('export_stl', { returnBytes: true, objectIds: ids, binary: false })));
      const mcpAscii = new TextDecoder().decode(fs.readFileSync((await headless.exportStl({ outputPath: `${dir}/m-a.stl`, objectIds: ids, binary: false })).path));
      expect(appAscii).toBe(mcpAscii);

      const app3mf = bytesOf(await run('export_3mf', { returnBytes: true, objectIds: ids }));
      const mcp3mf = new Uint8Array(fs.readFileSync((await headless.export3mf({ outputPath: `${dir}/m.3mf`, objectIds: ids })).path));
      expect(triangleCount3mf(app3mf)).toBe(triangleCount3mf(mcp3mf));
      expect(triangleCount3mf(app3mf)).toBe(24);
      expect(box3mf(app3mf)).toEqual(box3mf(mcp3mf));

      // El orden de los ids no cambia el archivo: los dos exportan en el orden de la escena.
      const reversed = [c.id, a.id];
      const appRev = bytesOf(await run('export_stl', { returnBytes: true, objectIds: reversed }));
      const mcpRev = fs.readFileSync((await headless.exportStl({ outputPath: `${dir}/r.stl`, objectIds: reversed })).path);
      expect(stlBody(appRev)).toEqual(stlBody(appStl));
      expect(stlBody(new Uint8Array(mcpRev))).toEqual(stlBody(appStl));

      // Ids repetidos: los dos caminos exportan cada objeto una vez (se quitan los repetidos, conservando el orden).
      const dup = [a.id, c.id, a.id, c.id];
      const appDup = await run('export_stl', { returnBytes: true, objectIds: dup });
      expect(appDup.ok, appDup.error).toBe(true);
      const mcpDup = fs.readFileSync((await headless.exportStl({ outputPath: `${dir}/d.stl`, objectIds: dup })).path);
      expect(stlBody(bytesOf(appDup))).toEqual(stlBody(appStl));
      expect(stlBody(new Uint8Array(mcpDup))).toEqual(stlBody(appStl));
      const app3mfDup = await run('export_3mf', { returnBytes: true, objectIds: [a.id, a.id] });
      expect(app3mfDup.ok, app3mfDup.error).toBe(true);
      expect(triangleCount3mf(bytesOf(app3mfDup))).toBe(12);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
