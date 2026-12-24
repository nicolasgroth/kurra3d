/**
 * @file src/store/__tests__/exportObj.store.test.ts
 * @description OBJ con el eje hacia arriba elegido: `exportModel` lo lleva a un archivo, a uno por pieza y a uno por
 * placa; el comando `export_obj` entrega OBJ y MTL (Z por defecto, eje inválido con error claro, placas con `plateId`),
 * igual byte a byte que el MCP sin la app, y los comandos de STL y 3MF lo ignoran. Al importar, el resumen dice con qué
 * eje se leyó un OBJ de otro programa, y girar −90° en X lo endereza.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromUserRotation } from '../../core/scene/displayAxes';
import { t } from '../../i18n';
import type { KuraCommandRequest } from '../../types/kura';
import { saveFileSet } from '../../utils/platformBridge';
import { TOAST_SUMMARY_MAX } from '../toastSummary';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

type Res = { ok: boolean; result?: Record<string, unknown>; error?: string };
const run = (command: string, params: Record<string, unknown>) =>
  store().executeCommand({ id: 'exp', command: command as KuraCommandRequest['command'], params }, 'mcp') as Promise<Res>;
const textOf = (value: unknown) => new TextDecoder().decode(Uint8Array.from(atob(String(value)), (c) => c.charCodeAt(0)));
const saved = () => vi.mocked(saveFileSet).mock.calls.at(-1)![0] as Array<{ name: string; data: Uint8Array }>;
const zipObjs = (data: Uint8Array) => Object.entries(unzipSync(data)).filter(([name]) => name.endsWith('.obj')).map(([, bytes]) => strFromU8(bytes));
const headerOf = (text: string) => text.split('\n')[0];

/** Medida [x, y, z] de los vértices del texto OBJ. */
function sizeOf(text: string): number[] {
  const rows = text.split('\n').filter((l) => l.startsWith('v ')).map((l) => l.slice(2).split(' ').map(Number));
  return [0, 1, 2].map((k) => Math.max(...rows.map((r) => r[k])) - Math.min(...rows.map((r) => r[k])));
}

/** Caja de 10 (X) × 20 (fondo) × 30 (altura): cada eje del archivo se reconoce por su medida. */
const addSlab = (name: string, x = 0) => store().createPrimitive('box', { width: 10, depth: 20, height: 30 }, { position: [x, 0, 0], name });

beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', plateSolo: false, projectName: null, importPlacementMode: 'bed', toastHistory: [] });
  vi.mocked(saveFileSet).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('exportModel en OBJ', () => {
  it('un archivo: Z por defecto e Y si se pide', async () => {
    await addSlab('Losa');
    expect(await store().exportModel({ format: 'obj', scope: 'scene', fileName: 'x' })).toBe(true);
    expect(headerOf(strFromU8(saved()[0].data))).toMatch(/Z-up\)$/);
    expect(sizeOf(strFromU8(saved()[0].data))).toEqual([10, 20, 30]);
    expect(await store().exportModel({ format: 'obj', scope: 'scene', fileName: 'x', objUpAxis: 'y' })).toBe(true);
    expect(headerOf(strFromU8(saved()[0].data))).toMatch(/Y-up\)$/);
    expect(sizeOf(strFromU8(saved()[0].data))).toEqual([10, 30, 20]);
  });

  it('uno por pieza y uno por placa (ZIP): todos los OBJ llevan el eje elegido', async () => {
    await addSlab('A');
    const p2 = store().createPlate()!;
    await addSlab('B', p2.origin[0]);
    expect(await store().exportModel({ format: 'obj', scope: 'scene', fileName: 'x', objUpAxis: 'y' })).toBe(true);
    const perPlate = zipObjs(saved()[0].data);
    store().setSelection(store().objects.map((o) => o.id));
    expect(await store().exportModel({ format: 'obj', scope: 'selection', perObject: true, fileName: 'x', objUpAxis: 'y' })).toBe(true);
    const perPiece = zipObjs(saved()[0].data);
    for (const list of [perPlate, perPiece]) {
      expect(list).toHaveLength(2);
      for (const obj of list) {
        expect(headerOf(obj)).toMatch(/Y-up\)$/);
        expect(sizeOf(obj)).toEqual([10, 30, 20]);
      }
    }
  });
});

describe('comando export_obj', () => {
  it('entrega OBJ y MTL, con Z por defecto; el OBJ nombra al MTL que informa', async () => {
    await addSlab('Losa');
    const z = await run('export_obj', { returnBytes: true });
    expect(z.ok, z.error).toBe(true);
    expect(z.result).toMatchObject({ format: 'obj', upAxis: 'z', triangleCount: 12 });
    expect(headerOf(textOf(z.result!.bytesBase64))).toMatch(/Z-up\)$/);
    const y = await run('export_obj', { returnBytes: true, upAxis: 'y', fileName: 'mi losa.obj' });
    expect(y.result).toMatchObject({ upAxis: 'y', mtlFileName: 'mi_losa.mtl' });
    expect(textOf(y.result!.bytesBase64)).toContain('\nmtllib mi_losa.mtl\n');
    expect(sizeOf(textOf(y.result!.bytesBase64))).toEqual([10, 30, 20]);
    expect(textOf(y.result!.mtlBase64)).toContain('newmtl kura_');
  });

  it('un eje que no existe es un error claro; STL y 3MF no tienen esa opción y la ignoran', async () => {
    await addSlab('Losa');
    for (const upAxis of ['x', 'Z', 1]) {
      const res = await run('export_obj', { returnBytes: true, upAxis });
      expect(res.ok, String(upAxis)).toBe(false);
      expect(res.error).toContain('upAxis');
    }
    for (const command of ['export_stl', 'export_3mf']) {
      const plain = await run(command, { returnBytes: true });
      expect((await run(command, { returnBytes: true, upAxis: 'y' })).result!.bytesBase64, command).toBe(plain.result!.bytesBase64);
    }
  });

  it('con piezas en dos placas pide plateId, nombrando el formato', async () => {
    await addSlab('A');
    const p2 = store().createPlate()!;
    await addSlab('B', p2.origin[0]);
    const res = await run('export_obj', { returnBytes: true });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('OBJ');
    expect((await run('export_obj', { returnBytes: true, plateId: p2.id })).result).toMatchObject({ plateCount: 1, triangleCount: 12 });
  });

  it('sin bytes, la app guarda con el eje y el nombre pedidos', async () => {
    await addSlab('Losa');
    vi.stubGlobal('document', {});
    const res = await run('export_obj', { upAxis: 'y', fileName: 'losa' });
    expect(res.ok, res.error).toBe(true);
    expect(saved().map((f) => f.name)).toEqual(['losa.obj', 'losa.mtl']);
    expect(headerOf(strFromU8(saved()[0].data))).toMatch(/Y-up\)$/);
  });
});

describe('importar un OBJ', () => {
  /** Pirámide de 30 mm de alto con la punta en +Z y sin decir el eje, como la guardan muchos programas de CAD. */
  const FOREIGN = ['v 0 0 0', 'v 10 0 0', 'v 10 20 0', 'v 0 20 0', 'v 5 10 30',
    'f 1 4 3 2', 'f 1 2 5', 'f 2 3 5', 'f 3 4 5', 'f 4 1 5', ''].join('\n');
  const source = (name: string, text: string) => ({ name, size: text.length, read: async () => new TextEncoder().encode(text).buffer as ArrayBuffer });
  const summary = () => store().toastHistory.find((n) => n.text.startsWith('Importado') || n.text.startsWith('Se importaron'))!.text;

  it('de otro programa: el resumen dice que se leyó con Y y cómo enderezarlo, y ese giro lo deja parado', async () => {
    expect(await store().importModelFiles([source('cad.obj', FOREIGN)])).toBe(true);
    expect(summary()).toContain(t('es', 'import.objAxisAssumed'));
    const [piece] = store().objects;
    // Acostada: lo que el archivo tenía de alto (30) quedó en el fondo.
    expect(piece.stats.dimensionsMm.map(Math.round)).toEqual([10, 20, 30]);
    store().setObjectTransform(piece.id, { rotation: fromUserRotation([-Math.PI / 2, 0, 0]) }, true);
    const rows = textOf((await run('export_obj', { returnBytes: true })).result!.bytesBase64).split('\n')
      .filter((l) => l.startsWith('v ')).map((l) => Number(l.split(' ')[3])).sort((x, y) => x - y);
    // Parada y derecha: cuatro vértices abajo y la punta sola, 30 mm más arriba.
    expect(rows).toHaveLength(5);
    expect(rows[3]).toBeCloseTo(rows[0], 3);
    expect(rows[4] - rows[0]).toBeCloseTo(30, 3);
  });

  it('con varias piezas: el resumen manda al manipulador, y ese giro las endereza juntas', async () => {
    const cube = (z0: number, z1: number, first: number) => [
      ...[z0, z1].flatMap((z) => [`v 0 0 ${z}`, `v 10 0 ${z}`, `v 10 10 ${z}`, `v 0 10 ${z}`]),
      ...['1 4 3 2', '5 6 7 8', '1 2 6 5', '2 3 7 6', '3 4 8 7', '4 1 5 8'].map((f) => `f ${f.split(' ').map((n) => Number(n) + first).join(' ')}`),
    ];
    const stacked = ['o base', ...cube(0, 10, 0), 'o tapa', ...cube(10, 35, 8), ''].join('\n');
    store().setImportPlacementMode('original');
    expect(await store().importModelFiles([source('torre.obj', stacked)])).toBe(true);
    expect(store().objects).toHaveLength(2);
    expect(summary()).toContain(t('es', 'import.objAxisAssumedSet'));
    // Lo que hace el manipulador con las dos elegidas.
    store().transformSelectionRigid({ rotation: [-Math.PI / 2, 0, 0] });
    const text = textOf((await run('export_obj', { returnBytes: true })).result!.bytesBase64);
    const heights = text.split('\no ').slice(1).map((part) => {
      const z = part.split('\n').filter((l) => l.startsWith('v ')).map((l) => Number(l.split(' ')[3]));
      return [Math.min(...z), Math.max(...z)];
    });
    expect(heights[0][1] - heights[0][0]).toBeCloseTo(10, 3);
    expect(heights[1][1] - heights[1][0]).toBeCloseTo(25, 3);
    // La tapa sigue apoyada sobre la base.
    expect(heights[1][0]).toBeCloseTo(heights[0][1], 3);
  });

  it.each(['es', 'en', 'de', 'fr', 'hi', 'zh'] as const)('el resumen cabe entero en el aviso, sin recortar cómo enderezar: %s', (language) => {
    for (const [head, axis] of [['import.importedOne', 'import.objAxisAssumed'], ['import.importedParts', 'import.objAxisAssumedSet']] as const) {
      const summaryText = `${t(language, head, { name: 'soporte_cable.obj', count: 12 })} · ${t(language, 'import.trisSuffix', { tris: '124.000' })}. ${t(language, axis)}`;
      expect(summaryText.length, summaryText).toBeLessThanOrEqual(TOAST_SUMMARY_MAX);
    }
  });

  it('exportado por Kurra (con Z o con Y): el resumen no dice nada del eje', async () => {
    await addSlab('Losa');
    for (const upAxis of ['z', 'y']) {
      const text = textOf((await run('export_obj', { returnBytes: true, upAxis })).result!.bytesBase64);
      useKuraStore.setState({ objects: [], selectedIds: [], toasts: [], toastHistory: [] });
      expect(await store().importModelFiles([source('losa.obj', text)])).toBe(true);
      expect(summary()).not.toContain('hacia arriba');
      expect(byId(store().objects[0].id)!.stats.dimensionsMm.map(Math.round)).toEqual([10, 30, 20]);
    }
  });

  it('en un lote nombra solo los OBJ sin eje declarado', async () => {
    const own = `# Wavefront OBJ Export (Units: mm, Z-up)\n${FOREIGN}`;
    expect(await store().importModelFiles([source('cad.obj', FOREIGN), source('propio.obj', own)])).toBe(true);
    expect(summary()).toContain('cad.obj: leído con Y hacia arriba');
    expect(summary()).not.toContain('propio.obj');
  });
});

it('app y MCP sin la app: los mismos archivos', async () => {
  // Especificadores en variables: los tipos de Node y del servidor no entran al tsconfig de la app.
  const [fsPath, osPath, serverPath] = ['node:fs', 'node:os', '../../../mcp-server/src/headlessExport'];
  const fs = await import(/* @vite-ignore */ fsPath);
  const os = await import(/* @vite-ignore */ osPath);
  const server = await import(/* @vite-ignore */ serverPath);
  await addBox(10, [0, 0, 0], { name: 'A' });
  const dir: string = fs.mkdtempSync(`${os.tmpdir()}/kura-obj-`);
  try {
    for (const upAxis of ['z', 'y'] as const) {
      const app = await run('export_obj', { returnBytes: true, upAxis, fileName: 'mi pieza.obj' });
      const written = await server.writeObjFile(`${dir}/mi pieza.obj`, store().objects, upAxis);
      expect(fs.readFileSync(written.path, 'utf8')).toBe(textOf(app.result!.bytesBase64));
      expect(fs.readFileSync(`${dir}/mi_pieza.mtl`, 'utf8')).toBe(textOf(app.result!.mtlBase64));
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
