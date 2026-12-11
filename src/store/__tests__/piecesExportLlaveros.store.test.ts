/**
 * @file src/store/__tests__/piecesExportLlaveros.store.test.ts
 * @description Criterio 5 del lote feat/exportar-piezas-3mf con el modelo real `llaveros.3mf` de la carpeta local de
 * evaluación (no se copia al repositorio; si no existe, la prueba se omite): entran 60 piezas (35 con base y logo) y el
 * 3MF exportado trae 60 objetos, 35 de ellos con dos partes; con `piecesAsObjects` en falso, 95 como antes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveFileSet } from '../../utils/platformBridge';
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
});
