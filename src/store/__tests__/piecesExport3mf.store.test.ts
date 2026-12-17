/**
 * @file src/store/__tests__/piecesExport3mf.store.test.ts
 * @description Exportar a 3MF cada pieza como un objeto con sus partes desde la app (lote feat/exportar-piezas-3mf):
 * criterio 1 con el 3MF fijo de 3 piezas de dos partes y 2 sueltas (5 ítems; al reimportar, mismos vínculos, colores y
 * posiciones, por el 3MF de escena y por el de selección), criterio 4 (la app, el comando `export_3mf` y el MCP sin
 * interfaz dan el mismo archivo, con y sin `piecesAsObjects`), criterio 7 por la app (en falso, 8 ítems), las reglas de
 * borde por placas («Un archivo por placa») y la vista previa del diálogo (`piecesInExport`) contra el archivo real.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BRAND } from '../../brand';
import { exportSceneTo3MF } from '../../engine';
import { keptPairs, logoPairs, multiPart3mf, relativeOffsets, LOGO_COLOR } from '../../engine/__tests__/pieceFixtures';
import { applyTransformToMesh } from '../../engine/primitives';
import type { KuraCommandRequest, SceneObject } from '../../types/kura';
import { saveFileSet } from '../../utils/platformBridge';
import { piecesInExport } from '../pieceExportPreview';
import { slicerOptionsOf } from '../plateExportFlow';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

const savedBytes = () => vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const file = (name: string, data: ArrayBuffer) => ({ name, read: async () => data });
const modelOf = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)['3D/3dmodel.model']);
const itemCount = (bytes: Uint8Array) => (modelOf(bytes).match(/<item objectid=/g) ?? []).length;
const containerCount = (bytes: Uint8Array) => (modelOf(bytes).match(/<components>/g) ?? []).length;
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const refCounts = () => {
  const refs = new Map<string, number>();
  for (const o of store().objects) if (o.pieceRef) refs.set(o.pieceRef, (refs.get(o.pieceRef) ?? 0) + 1);
  return [...refs.values()];
};
/** Caja mundial de cada objeto por nombre. */
const boxesByName = () => new Map(store().objects.map((o) => [o.name, box(o)]));
function box(o: SceneObject) {
  const p = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale).positions;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) {
    lo[a] = Math.min(lo[a], p[i + a]);
    hi[a] = Math.max(hi[a], p[i + a]);
  }
  return [...lo, ...hi];
}
const run = (command: string, params: Record<string, unknown>) =>
  store().executeCommand({ id: 'exp', command: command as KuraCommandRequest['command'], params }, 'mcp') as Promise<{ ok: boolean; result?: Record<string, unknown>; error?: string }>;
const bytesOf = (res: { result?: Record<string, unknown> }) => Uint8Array.from(atob(String(res.result!.bytesBase64)), (c) => c.charCodeAt(0));

async function importPieces(plates = false) {
  expect(await store().importModelFiles([file('piezas.3mf', multiPart3mf({ plates }))])).toBe(true);
  expect(refCounts()).toEqual([2, 2, 2]);
  // Placas del laminador del archivo: grupos «Placa N» que pasan a ser placas reales.
  if (plates) expect(store().convertGroupsToPlates(store().groups.map((g) => g.id), { dissolve: true })).not.toBeNull();
}

describe('3MF con cada pieza como un objeto con sus partes (app)', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
    vi.mocked(saveFileSet).mockClear();
  });

  it('criterio 1 (escena): 5 ítems; al reimportar, mismos vínculos, colores y posiciones (≤ 1e-6 mm)', async () => {
    await importPieces();
    const before = boxesByName();
    const colors = new Map(store().objects.map((o) => [o.name, o.color]));
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    const bytes = savedBytes();
    expect(itemCount(bytes)).toBe(5);
    expect(containerCount(bytes)).toBe(3);
    useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
    expect(await store().importModelFiles([file('x.3mf', toBuffer(bytes))])).toBe(true);
    expect(refCounts()).toEqual([2, 2, 2]);
    expect(store().objects).toHaveLength(8);
    for (const o of store().objects) {
      expect(o.color).toBe(colors.get(o.name));
      box(o).forEach((v, k) => expect(Math.abs(v - before.get(o.name)![k]), o.name).toBeLessThanOrEqual(1e-6));
    }
  });

  it('criterio 1 (sin metadatos de escena): los vínculos salen de los componentes; cada logo sigue sobre su base', async () => {
    await importPieces();
    const pairs = logoPairs(store().objects);
    const offsets = relativeOffsets(store().objects, pairs);
    useKuraStore.setState({ selectedIds: store().objects.map((o) => o.id) });
    expect(await store().exportModel({ format: '3mf', scope: 'selection', fileName: 'x' })).toBe(true);
    const bytes = savedBytes();
    expect(itemCount(bytes)).toBe(5);
    expect(unzipSync(bytes)['Metadata/kura_scene.json']).toBeUndefined();
    useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
    expect(await store().importModelFiles([file('x.3mf', toBuffer(bytes))])).toBe(true);
    expect(refCounts()).toEqual([2, 2, 2]);
    expect(store().objects.filter((o) => o.color.toLowerCase() === LOGO_COLOR)).toHaveLength(3);
    const back = logoPairs(store().objects);
    expect(back.every((p) => p.base !== null)).toBe(true);
    // Mismo logo sobre la misma base: la pareja de partes de cada vínculo es la de la geometría.
    for (const p of back) expect(store().objects.find((o) => o.id === p.logo)!.pieceRef).toBe(store().objects.find((o) => o.id === p.base)!.pieceRef);
    expect(keptPairs(offsets, relativeOffsets(store().objects, back))).toBe(3);
  });

  it('criterio 7 (app): con piecesAsObjects en falso, 8 ítems y ningún contenedor', async () => {
    await importPieces();
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x', piecesAsObjects: false })).toBe(true);
    expect(itemCount(savedBytes())).toBe(8);
    expect(containerCount(savedBytes())).toBe(0);
  });

  it('criterio 4: la app, el comando export_3mf y el MCP sin interfaz dan el mismo archivo', async () => {
    await importPieces();
    useKuraStore.setState({ selectedIds: store().objects.map((o) => o.id) });
    const HEADLESS_PATH = ['..', '..', '..', 'mcp-server', 'src', 'headlessEngine'].join('/');
    const mod = (await import(/* @vite-ignore */ HEADLESS_PATH)) as {
      KuraHeadlessEngine: new () => {
        addObject(o: SceneObject): unknown;
        export3mf(input: { outputPath: string; piecesAsObjects?: boolean }): Promise<{ path: string }>;
        setPrinterProfile(id: string): unknown;
        plates: { projectBed(): { widthMm: number; depthMm: number } };
      };
    };
    const headless = new mod.KuraHeadlessEngine();
    for (const o of store().objects) headless.addObject(structuredClone(o));
    const nodeFs = (globalThis as unknown as { process: { getBuiltinModule: (id: string) => { readFileSync(p: string): Uint8Array; mkdtempSync(p: string): string } } }).process;
    const fs = nodeFs.getBuiltinModule('node:fs');
    const os = nodeFs.getBuiltinModule('node:os') as unknown as { tmpdir(): string };
    const dir = fs.mkdtempSync(`${os.tmpdir()}/kura-piezas-`);
    // La misma cama en los tres: la del proyecto del MCP.
    const bed = headless.plates.projectBed();
    useKuraStore.setState({ customBedDimensions: { width: bed.widthMm, depth: bed.depthMm, height: 256 } });
    for (const piecesAsObjects of [undefined, false] as const) {
      const flag = piecesAsObjects === undefined ? {} : { piecesAsObjects };
      expect(await store().exportModel({ format: '3mf', scope: 'selection', fileName: 'x', ...flag })).toBe(true);
      const app = savedBytes();
      const cmd = await run('export_3mf', { returnBytes: true, onlySelected: true, ...flag });
      expect(cmd.ok, cmd.error).toBe(true);
      const written = await headless.export3mf({ outputPath: `${dir}/m.3mf`, ...flag });
      const mcp = fs.readFileSync(written.path);
      expect(itemCount(app)).toBe(piecesAsObjects === false ? 8 : 5);
      expect(same(bytesOf(cmd), app)).toBe(true);
      expect(same(new Uint8Array(mcp), app)).toBe(true);
      // Y el mismo que el escritor llamado directamente con esos objetos.
      const direct = exportSceneTo3MF(store().objects, 'mm', undefined, BRAND, undefined, undefined, undefined, { ...slicerOptionsOf(store()), ...flag });
      expect(same(direct, app)).toBe(true);
    }
  });

  it('borde: piezas con placas del laminador; cada placa de un 3MF por placa lleva sus piezas con sus partes', async () => {
    await importPieces(true);
    expect(store().plates.filter((p) => store().objects.some((o) => o.plateRef === p.id))).toHaveLength(2);
    // Un archivo con todas las placas: 5 ítems, 3 contenedores, en 2 placas.
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    expect(itemCount(savedBytes())).toBe(5);
    expect(containerCount(savedBytes())).toBe(3);
    expect(piecesInExport(store(), { format: '3mf', scope: 'scene' })).toBe(3);
    // Un 3MF por placa: placa 1 con 2 piezas y una suelta, placa 2 con 1 pieza y una suelta.
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x', plateMode: 'perPlate' })).toBe(true);
    const zip = unzipSync(savedBytes());
    const perPlate = Object.values(zip).map((b) => [itemCount(b), containerCount(b)]);
    expect(perPlate.sort()).toEqual([[2, 1], [3, 2]]);
    expect(piecesInExport(store(), { format: '3mf', scope: 'scene', plateMode: 'perPlate' })).toBe(3);
  });

  it('borde: partes de una pieza en placas distintas salen sueltas, cada una en su placa', async () => {
    await importPieces(true);
    const [p1, p2] = store().plates.filter((p) => store().objects.some((o) => o.plateRef === p.id));
    // Un logo de la placa 1 pasa a la placa 2: su pieza queda partida entre placas.
    const logo = store().objects.find((o) => o.color.toLowerCase() === LOGO_COLOR && o.plateRef === p1.id)!;
    useKuraStore.setState({ objects: store().objects.map((o) => (o.id === logo.id ? { ...o, plateRef: p2.id, position: [o.position[0] + p2.origin[0] - p1.origin[0], o.position[1], o.position[2] + p2.origin[1] - p1.origin[1]] } : o)) });
    expect(piecesInExport(store(), { format: '3mf', scope: 'scene' })).toBe(2);
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    expect(containerCount(savedBytes())).toBe(2);
    expect(itemCount(savedBytes())).toBe(6);
  });

  it('vista previa del diálogo: calza con lo que se escribe (alcance, una sola parte, no 3MF)', async () => {
    await importPieces();
    expect(piecesInExport(store(), { format: '3mf', scope: 'scene' })).toBe(3);
    expect(piecesInExport(store(), { format: 'stl', scope: 'scene' })).toBe(0);
    // Selección de una sola parte de cada pieza: nada sale junto.
    const firstOfEach = new Map<string, string>();
    for (const o of store().objects) if (o.pieceRef && !firstOfEach.has(o.pieceRef)) firstOfEach.set(o.pieceRef, o.id);
    useKuraStore.setState({ selectedIds: [...firstOfEach.values()] });
    expect(piecesInExport(store(), { format: '3mf', scope: 'selection' })).toBe(0);
    expect(await store().exportModel({ format: '3mf', scope: 'selection', fileName: 'x' })).toBe(true);
    expect(containerCount(savedBytes())).toBe(0);
    // Ocultar un logo: esa pieza sale suelta.
    const ref = [...firstOfEach.keys()][0];
    useKuraStore.setState({ objects: store().objects.map((o) => (o.pieceRef === ref && o.id !== firstOfEach.get(ref) ? { ...o, visible: false } : o)) });
    expect(piecesInExport(store(), { format: '3mf', scope: 'scene' })).toBe(2);
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    expect(containerCount(savedBytes())).toBe(2);
  });
});
