/**
 * @file src/store/__tests__/pieceLink3mfRoundTrip.store.test.ts
 * @description Vínculo de partes en el 3MF de escena de la app (lote fix/repartir-partes-juntas, extra fuera de los
 * criterios): exportar y volver a importar recupera los vínculos con ids nuevos (dos aperturas no se unen) y Repartir
 * los respeta; un número de vínculo fuera de rango en los metadatos los descarta (lectura estricta).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseKuraSceneMeta } from '../../engine/io/kuraSceneMeta';
import { keptPairs, logoPairs, multiPart3mf, relativeOffsets } from '../../engine/__tests__/pieceFixtures';
import { saveFileSet } from '../../utils/platformBridge';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';
import { strFromU8, unzipSync } from 'fflate';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

const savedBytes = () => vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const file = (name: string, data: ArrayBuffer) => ({ name, read: async () => data });

describe('vínculo de partes en el 3MF de escena', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
    vi.mocked(saveFileSet).mockClear();
  });

  it('exportar y reimportar recupera los vínculos con ids nuevos; Repartir los respeta', async () => {
    expect(await store().importModelFiles([file('piezas.3mf', multiPart3mf())])).toBe(true);
    const original = new Set(store().objects.map((o) => o.pieceRef).filter(Boolean));
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    const bytes = savedBytes();
    useKuraStore.setState({ objects: [], selectedIds: [], groups: [] });
    expect(await store().importModelFiles([file('x.3mf', toBuffer(bytes))])).toBe(true);
    const refs = new Map<string, number>();
    for (const o of store().objects) if (o.pieceRef) refs.set(o.pieceRef, (refs.get(o.pieceRef) ?? 0) + 1);
    expect([...refs.values()]).toEqual([2, 2, 2]);
    expect([...refs.keys()].some((r) => original.has(r))).toBe(false);
    const pairs = logoPairs(store().objects);
    const before = relativeOffsets(store().objects, pairs);
    expect(await store().arrangeOnPlatesApply({}, { quiet: true })).not.toBeNull();
    expect(keptPairs(before, relativeOffsets(store().objects, pairs))).toBe(3);
  });

  it('un número de vínculo fuera de rango descarta los metadatos', async () => {
    expect(await store().importModelFiles([file('piezas.3mf', multiPart3mf())])).toBe(true);
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    const raw = strFromU8(unzipSync(savedBytes())['Metadata/kura_scene.json']);
    expect(parseKuraSceneMeta(raw, 1000)).not.toBeNull();
    const meta = JSON.parse(raw);
    meta.objects[0].piece = meta.objects.length;
    expect(parseKuraSceneMeta(JSON.stringify(meta), 1000)).toBeNull();
    meta.objects[0].piece = 'a';
    expect(parseKuraSceneMeta(JSON.stringify(meta), 1000)).toBeNull();
  });
});
