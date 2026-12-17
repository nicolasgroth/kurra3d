/**
 * @file src/store/__tests__/trayCentering.store.test.ts
 * @description Bandejas centradas al exportar a 3MF desde la app (`docs/diseno/CENTRAR_BANDEJAS_3MF.md`): con dos
 * bandejas de grupos raíz sin convertir en placas, el 3MF de escena centra cada una en su cama y, al reabrirlo en Kurra
 * Studio, la escena queda igual (criterio 3: posiciones, grupos anidados y plegados, estado, piezas, ocultas y
 * negativas). El comando `export_3mf` con bytes sobre la escena completa (lo que usa MCP con la app conectada) da el
 * mismo archivo que la app. Lo impreso sin grupo va con la primera bandeja, sin moverse ni contar para su centro.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { part } from '../../engine/__tests__/piecesExportScenes';
import { trayBoxes, withoutKuraScene } from '../../engine/__tests__/trayMeasure';
import { TRAY_BED, TRAY_GROUPS, twoTrays } from '../../engine/__tests__/trayScenes';
import type { KuraCommandRequest } from '../../types/kura';
import { saveFileSet } from '../../utils/platformBridge';
import { useKuraStore } from '../useKuraStore';
import { expectSameScene, sceneSnapshot } from './sceneSnapshot';
import { resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

const savedBytes = () => vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const rounded = (boxes: number[][]) => boxes.map((b) => b.map((v) => Math.round(v * 1000) / 1000));

/** El 3MF de escena por el comando con bytes (como lo pide MCP con la app conectada). */
async function commandBytes(piecesAsObjects: boolean): Promise<Uint8Array> {
  const request = { id: 'exp', command: 'export_3mf' as KuraCommandRequest['command'], params: { returnBytes: true, piecesAsObjects } };
  const res = await store().executeCommand(request, 'mcp') as { ok: boolean; result?: Record<string, unknown>; error?: string };
  expect(res.ok, res.error).toBe(true);
  return Uint8Array.from(atob(String(res.result!.bytesBase64)), (c) => c.charCodeAt(0));
}

async function exportAndReopen(piecesAsObjects: boolean): Promise<Uint8Array> {
  const before = sceneSnapshot();
  expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'bandejas', piecesAsObjects })).toBe(true);
  const bytes = savedBytes();
  expect(same(await commandBytes(piecesAsObjects), bytes)).toBe(true);
  useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
  expect(await store().importModelFiles([{ name: 'bandejas.3mf', read: async () => toBuffer(bytes) }])).toBe(true);
  expectSameScene(sceneSnapshot(), before, 1e-4);
  return bytes;
}

describe('bandejas centradas: app y comando con bytes', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({
      plates: [], activePlateId: null, layout: 'print', customBedDimensions: { width: TRAY_BED.widthMm, depth: TRAY_BED.depthMm, height: 256 },
      objects: twoTrays(), groups: TRAY_GROUPS.map((g) => ({ ...g })), selectedIds: [],
    });
    vi.mocked(saveFileSet).mockClear();
  });

  it.each([[true], [false]])('piecesAsObjects %s: centradas, el comando da los mismos bytes y al reabrir la escena queda igual', async (piecesAsObjects) => {
    const bytes = await exportAndReopen(piecesAsObjects);
    expect(rounded(trayBoxes(withoutKuraScene(bytes), TRAY_BED))).toEqual([[68, 188, 98, 158], [78, 178, 108, 148]]);
  });

  it('un objeto impreso sin grupo va con la primera bandeja, sin moverse ni contar para su centro', async () => {
    // Cubo de 10 mm fuera de los grupos, en X −100 y Z 100 de la cama de Kurra Studio (centrada en el origen).
    useKuraStore.setState({ objects: [...store().objects, part('Suelto', 10, '#123456', [-100, 0, 100])] });
    const bytes = await exportAndReopen(true);
    // El cubo cae en la placa 1 donde estaba respecto de la cama (X 23..33, Y 23..33): amplía la caja de la placa 1 sin
    // mover lo de la bandeja 1 (que sigue en X ..188, Y ..158); la bandeja 2 no cambia.
    expect(rounded(trayBoxes(withoutKuraScene(bytes), TRAY_BED))).toEqual([[23, 188, 23, 158], [78, 178, 108, 148]]);
  });
});
