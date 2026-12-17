/**
 * @file src/store/__tests__/trayCentering.store.test.ts
 * @description Bandejas centradas al exportar a 3MF desde la app (`docs/diseno/CENTRAR_BANDEJAS_3MF.md`, criterio 3): con
 * dos bandejas de grupos raíz sin convertir en placas, el 3MF de escena centra cada una en su cama y, al reabrirlo en
 * Kurra Studio, la escena queda igual que antes de exportar: posiciones, grupos (anidados y plegados), estado, piezas
 * de dos partes, ocultas y negativas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trayBoxes, withoutKuraScene } from '../../engine/__tests__/trayMeasure';
import { TRAY_BED, TRAY_GROUPS, twoTrays } from '../../engine/__tests__/trayScenes';
import { applyTransformToMesh } from '../../engine/primitives';
import { saveFileSet } from '../../utils/platformBridge';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

const savedBytes = () => vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/** Escena por nombre: caja de mundo, ruta de grupos, estado y con qué otro objeto comparte pieza. */
function sceneState() {
  const { objects, groups } = store();
  const byId = new Map(groups.map((g) => [g.id, g]));
  const path = (id?: string): string => {
    const g = id ? byId.get(id) : undefined;
    return g ? `${path(g.parentId)}/${g.name}(${g.visible ? 'v' : 'h'}${g.locked ? 'l' : ''}${g.collapsed ? 'c' : ''})` : '';
  };
  return new Map(objects.map((o) => {
    const p = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale).positions;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) {
      box[a] = Math.min(box[a], p[i + a]);
      box[a + 3] = Math.max(box[a + 3], p[i + a]);
    }
    const partner = o.pieceRef ? objects.find((x) => x.id !== o.id && x.pieceRef === o.pieceRef)?.name : undefined;
    return [o.name, { box, group: path(o.groupRef), visible: o.visible, locked: o.locked, role: o.role, color: o.color, partner }];
  }));
}

describe('bandejas centradas: ida y vuelta por la app', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({
      plates: [], activePlateId: null, layout: 'print', customBedDimensions: { width: TRAY_BED.widthMm, depth: TRAY_BED.depthMm, height: 256 },
      objects: twoTrays(), groups: TRAY_GROUPS.map((g) => ({ ...g })), selectedIds: [],
    });
    vi.mocked(saveFileSet).mockClear();
  });

  it.each([[true], [false]])('piecesAsObjects %s: bandejas centradas y, al reabrir, la escena queda igual', async (piecesAsObjects) => {
    const before = sceneState();
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'bandejas', piecesAsObjects })).toBe(true);
    const bytes = savedBytes();
    const boxes = trayBoxes(withoutKuraScene(bytes), TRAY_BED);
    expect(boxes.map((b) => b.map((v) => Math.round(v * 1000) / 1000))).toEqual([[68, 188, 98, 158], [78, 178, 108, 148]]);

    useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
    expect(await store().importModelFiles([{ name: 'bandejas.3mf', read: async () => toBuffer(bytes) }])).toBe(true);
    const after = sceneState();
    expect([...after.keys()].sort()).toEqual([...before.keys()].sort());
    for (const [name, b] of before) {
      const a = after.get(name)!;
      expect({ ...a, box: null }, name).toEqual({ ...b, box: null });
      a.box.forEach((v, k) => expect(Math.abs(v - b.box[k]), `${name} ${k}`).toBeLessThan(1e-4));
    }
  });
});
