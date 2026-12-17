/**
 * @file src/store/__tests__/piecesExportLlaveros.store.test.ts
 * @description Criterio 5 del lote feat/exportar-piezas-3mf con el modelo real `llaveros.3mf` de la carpeta local de
 * evaluación (no se copia al repositorio; si no existe, la prueba se omite): entran 60 piezas (35 con base y logo) y el
 * 3MF exportado trae 60 objetos, 35 de ellos con dos partes; con `piecesAsObjects` en falso, 95 como antes. Y los
 * criterios de «bandejas centradas al exportar a 3MF» (`docs/diseno/CENTRAR_BANDEJAS_3MF.md`): sin convertir en placas,
 * cada bandeja queda donde estaba en el archivo original (caja de lo impreso en coordenadas de su cama, < 0,01 mm) y
 * dentro de la cama; el comando `export_3mf` con bytes (MCP con la app conectada) da el mismo archivo; al reabrir, la
 * escena vuelve igual; con placas reales el archivo no cambia (huella fijada antes); un cubo sin grupo va en la placa 1.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveFileSet } from '../../utils/platformBridge';
import type { KuraCommandRequest } from '../../types/kura';
import { sha256 } from '../../engine/__tests__/piecesExportScenes';
import { trayBoxes, withoutKuraScene, type TrayBox } from '../../engine/__tests__/trayMeasure';
import { useKuraStore } from '../useKuraStore';
import { expectSameScene, sceneSnapshot } from './sceneSnapshot';
import { addBox, resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

interface NodeFs {
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
}
const fs = (globalThis as unknown as { process: { getBuiltinModule: (id: string) => NodeFs } }).process.getBuiltinModule('node:fs');
const MODEL = 'G:/proyectos/kura3d/.eval-tmp/modelos/llaveros.3mf';
const present = fs.existsSync(MODEL);

const savedBytes = () => vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
const modelOf = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)['3D/3dmodel.model']);
const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const BED = { widthMm: 256, depthMm: 256 };
/** Huella del 3MF de escena con las bandejas convertidas en placas reales, fijada con el escritor previo al centrado. */
const REAL_PLATES_SHA = '50a43f1e60f4faf1c28ef6c7d1b05d3326e2194b6a1443c2336bdc32ee3770ae';

async function importLlaveros() {
  const bytes = fs.readFileSync(MODEL);
  expect(await store().importModelFiles([{ name: 'llaveros.3mf', read: async () => toBuffer(bytes) }])).toBe(true);
}
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
/** El 3MF de escena por el comando con bytes (como lo pide MCP con la app conectada). */
async function commandBytes(piecesAsObjects: boolean): Promise<Uint8Array> {
  const request = { id: 'exp', command: 'export_3mf' as KuraCommandRequest['command'], params: { returnBytes: true, piecesAsObjects } };
  const res = await store().executeCommand(request, 'mcp') as { ok: boolean; result?: Record<string, unknown>; error?: string };
  expect(res.ok, res.error).toBe(true);
  return Uint8Array.from(atob(String(res.result!.bytesBase64)), (c) => c.charCodeAt(0));
}
const insideBed = (boxes: TrayBox[]) => boxes.every(([x0, x1, y0, y1]) => x0 >= 0 && y0 >= 0 && x1 <= BED.widthMm && y1 <= BED.depthMm);
/** Exporta la escena por la app y por el comando (mismos bytes) y la reabre: la escena queda igual. Devuelve los bytes. */
async function exportBothAndReopen(): Promise<Uint8Array> {
  const before = sceneSnapshot();
  let first: Uint8Array | null = null;
  for (const piecesAsObjects of [true, false]) {
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'llaveros', piecesAsObjects })).toBe(true);
    const app = savedBytes();
    expect(same(await commandBytes(piecesAsObjects), app), `comando = app (${piecesAsObjects})`).toBe(true);
    first ??= app;
  }
  useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
  expect(await store().importModelFiles([{ name: 'x.3mf', read: async () => toBuffer(first!) }])).toBe(true);
  expectSameScene(sceneSnapshot(), before, 1e-3);
  return first!;
}
const expectSameBoxes = (got: TrayBox[], want: TrayBox[]) => {
  expect(got).toHaveLength(want.length);
  got.forEach((b, p) => b.forEach((v, k) => expect(Math.abs(v - want[p][k]), `bandeja ${p + 1}, borde ${k}`).toBeLessThan(0.01)));
};

describe('llaveros.3mf (modelo real)', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print' });
    vi.mocked(saveFileSet).mockClear();
  });

  it.skipIf(!present)('60 objetos al exportar, 35 con dos partes; en falso, 95 sueltos', async () => {
    const bytes = fs.readFileSync(MODEL);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    expect(await store().importModelFiles([{ name: 'llaveros.3mf', read: async () => buffer }])).toBe(true);
    const refs = new Map<string, number>();
    for (const o of store().objects) if (o.pieceRef) refs.set(o.pieceRef, (refs.get(o.pieceRef) ?? 0) + 1);
    expect(store().objects).toHaveLength(95);
    expect([...refs.values()].filter((n) => n === 2)).toHaveLength(35);

    useKuraStore.setState({ selectedIds: store().objects.map((o) => o.id) });
    expect(await store().exportModel({ format: '3mf', scope: 'selection', fileName: 'llaveros' })).toBe(true);
    const model = modelOf(savedBytes());
    expect(model.match(/<item objectid=/g)).toHaveLength(60);
    const containers = [...model.matchAll(/<components>([\s\S]*?)<\/components>/g)].map((m) => (m[1].match(/<component /g) ?? []).length);
    expect(containers).toHaveLength(35);
    expect(containers.every((n) => n === 2)).toBe(true);

    // El 3MF de escena (con los grupos «Placa N» del archivo como placas del laminador) junta igual las partes.
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'llaveros' })).toBe(true);
    expect(modelOf(savedBytes()).match(/<item objectid=/g)).toHaveLength(60);

    expect(await store().exportModel({ format: '3mf', scope: 'selection', fileName: 'llaveros', piecesAsObjects: false })).toBe(true);
    expect(modelOf(savedBytes()).match(/<item objectid=/g)).toHaveLength(95);
  }, 120_000);

  it.skipIf(!present)('bandejas: sin convertir en placas quedan donde estaban en el original; con placas, sin cambios', async () => {
    useKuraStore.setState({ customBedDimensions: { width: BED.widthMm, depth: BED.depthMm, height: 256 } });
    const original = trayBoxes(fs.readFileSync(MODEL), BED);
    expect(original).toHaveLength(2);
    await importLlaveros();
    const before = sceneSnapshot();
    for (const piecesAsObjects of [true, false]) {
      expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'llaveros', piecesAsObjects })).toBe(true);
      const app = savedBytes();
      const boxes = trayBoxes(withoutKuraScene(app), BED);
      expectSameBoxes(boxes, original);
      expect(insideBed(boxes)).toBe(true);
      // El comando con bytes (MCP con la app conectada) escribe el mismo archivo.
      expect(same(await commandBytes(piecesAsObjects), app), `comando = app (${piecesAsObjects})`).toBe(true);
    }
    // Criterio 3: al reabrir, la escena queda igual (posiciones, grupos, estado, piezas).
    useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
    expect(await store().importModelFiles([{ name: 'x.3mf', read: async () => toBuffer(savedBytes()) }])).toBe(true);
    // savedBytes() es el último de la app (piecesAsObjects en falso): también restaura la escena entera.
    expectSameScene(sceneSnapshot(), before, 1e-3);
    // Criterio 2: con las bandejas convertidas en placas reales, el archivo es el de antes del cambio. Sobre la escena
    // recién importada: la reabierta difiere en el último bit de algunas posiciones (posición − corrimiento + corrimiento).
    useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
    await importLlaveros();
    expect(store().convertGroupsToPlates(store().groups.filter((g) => g.parentId === undefined).map((g) => g.id))).not.toBeNull();
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'llaveros' })).toBe(true);
    expect(await sha256(savedBytes())).toBe(REAL_PLATES_SHA);
    expectSameBoxes(trayBoxes(withoutKuraScene(savedBytes()), BED), original);
  }, 240_000);

  it.skipIf(!present)('bandejas con un cubo sin grupo: centradas, el cubo en la placa 1 y la ida y vuelta igual', async () => {
    useKuraStore.setState({ customBedDimensions: { width: BED.widthMm, depth: BED.depthMm, height: 256 } });
    const original = trayBoxes(fs.readFileSync(MODEL), BED);
    await importLlaveros();
    // Cubo de 10 mm en el centro de la cama de Kurra Studio, fuera de los grupos: en la placa 1 cae en 123..133.
    await addBox(10, [0, 0, 0], { name: 'Cubo suelto' });
    expect(store().objects.find((o) => o.name === 'Cubo suelto')!.groupRef).toBeUndefined();
    const bytes = await exportBothAndReopen();
    const boxes = trayBoxes(withoutKuraScene(bytes), BED);
    // El cubo queda dentro de la caja de la bandeja 1, así que las cajas son las del original.
    expectSameBoxes(boxes, original);
    expect(insideBed(boxes)).toBe(true);
    const model = modelOf(bytes);
    expect(model.match(/<item objectid=/g)).toHaveLength(61);
    // El cubo: en la primera placa y en la celda de la placa 1 sin corrimiento (su malla va tal cual, en mundo).
    const cubeId = /<object id="(\d+)" type="model" name="Cubo suelto"/.exec(model)![1];
    expect(model).toContain(`<item objectid="${cubeId}" transform="1 0 0 0 1 0 0 0 1 128 128 0" />`);
    const settings = strFromU8(unzipSync(bytes)['Metadata/model_settings.config']);
    const plates = [...settings.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].map((m) => [...m[1].matchAll(/key="object_id" value="(\d+)"/g)].map((i) => i[1]));
    expect(plates).toHaveLength(2);
    expect(plates[0]).toContain(cubeId);
  }, 240_000);
});
