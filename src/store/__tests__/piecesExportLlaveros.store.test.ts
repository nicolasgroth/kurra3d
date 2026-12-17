/**
 * @file src/store/__tests__/piecesExportLlaveros.store.test.ts
 * @description Criterio 5 del lote feat/exportar-piezas-3mf con el modelo real `llaveros.3mf` de la carpeta local de
 * evaluación (no se copia al repositorio; si no existe, la prueba se omite): entran 60 piezas (35 con base y logo) y el
 * 3MF exportado trae 60 objetos, 35 de ellos con dos partes; con `piecesAsObjects` en falso, 95 como antes. Y los
 * criterios de «bandejas centradas al exportar a 3MF» (`docs/diseno/CENTRAR_BANDEJAS_3MF.md`): sin convertir en placas,
 * cada bandeja queda donde estaba en el archivo original (caja de lo impreso en coordenadas de su cama, < 0,01 mm) y
 * dentro de la cama; al reabrir, la escena vuelve igual; con placas reales el archivo no cambia (huella fijada antes).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveFileSet } from '../../utils/platformBridge';
import { applyTransformToMesh } from '../../engine/primitives';
import type { SceneObject } from '../../types/kura';
import { sha256 } from '../../engine/__tests__/piecesExportScenes';
import { trayBoxes, withoutKuraScene, type TrayBox } from '../../engine/__tests__/trayMeasure';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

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
/** Estado de cada objeto por nombre: caja de mundo (6 números), grupo (por nombre), visible, bloqueado, rol, color. */
function sceneState() {
  const groupName = new Map(store().groups.map((g) => [g.id, g.name]));
  return new Map(store().objects.map((o: SceneObject) => {
    const p = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale).positions;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) {
      box[a] = Math.min(box[a], p[i + a]);
      box[a + 3] = Math.max(box[a + 3], p[i + a]);
    }
    return [o.name, { box, group: groupName.get(o.groupRef ?? ''), visible: o.visible, locked: o.locked, role: o.role, color: o.color }];
  }));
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
    const before = sceneState();
    for (const piecesAsObjects of [true, false]) {
      expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'llaveros', piecesAsObjects })).toBe(true);
      const exported = savedBytes();
      const boxes = trayBoxes(withoutKuraScene(exported), BED);
      expectSameBoxes(boxes, original);
      // Ninguna pieza fuera de la cama.
      for (const [x0, x1, y0, y1] of boxes) expect(x0 >= 0 && y0 >= 0 && x1 <= BED.widthMm && y1 <= BED.depthMm).toBe(true);
      if (!piecesAsObjects) continue;
      // Criterio 3: al reabrir, la escena queda igual (posiciones, grupos y estado).
      useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
      expect(await store().importModelFiles([{ name: 'x.3mf', read: async () => toBuffer(exported) }])).toBe(true);
      const after = sceneState();
      expect(after.size).toBe(before.size);
      for (const [name, b] of before) {
        const a = after.get(name)!;
        expect({ ...a, box: undefined }, name).toEqual({ ...b, box: undefined });
        a.box.forEach((v, k) => expect(Math.abs(v - b.box[k]), name).toBeLessThan(1e-3));
      }
    }
    // Criterio 2: con las bandejas convertidas en placas reales, el archivo es el de antes del cambio. Sobre la escena
    // recién importada: la reabierta difiere en el último bit de algunas posiciones (posición − corrimiento + corrimiento).
    useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
    await importLlaveros();
    expect(store().convertGroupsToPlates(store().groups.filter((g) => g.parentId === undefined).map((g) => g.id))).not.toBeNull();
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'llaveros' })).toBe(true);
    expect(await sha256(savedBytes())).toBe(REAL_PLATES_SHA);
    expectSameBoxes(trayBoxes(withoutKuraScene(savedBytes()), BED), original);
  }, 240_000);
});
