/**
 * @file src/store/__tests__/plateHistoryImplicit.store.test.ts
 * @description Nombre en el historial del paso de 0 a 1 placa: solo editar la placa implícita (lápiz de la tira) se
 * llama «Editar placa», también tras deshacer y rehacer; convertir un grupo en placa e importar un 3MF de una placa en
 * una escena vacía se llaman «Crear placa» (convertir lleva además su propio nombre en la sesión).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveFileSet } from '../../utils/platformBridge';
import { historyTimeline } from '../historyLabels';
import { describePlateChange } from '../plateHistoryLabels';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

const labels = () => historyTimeline('es', store()).entries.map((e) => e.label);
const last = () => labels().at(-1);
const clean = () => useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', plateSolo: false, projectName: null });

beforeEach(async () => {
  await resetStore();
  clean();
  vi.mocked(saveFileSet).mockClear();
});

describe('historial: de 0 a 1 placa', () => {
  it('editar la placa implícita es «Editar placa», también tras deshacer y rehacer', async () => {
    await addBox(20);
    expect(store().editPlateDetails(null, 'Base', 'PLA')).toBe(true);
    expect(last()).toBe('Editar placa «Base»');
    store().undo();
    expect(historyTimeline('es', store()).entries.at(-1)).toMatchObject({ label: 'Editar placa «Base»', undone: true });
    store().redo();
    expect(last()).toBe('Editar placa «Base»');
  });

  it('convertir un grupo en placa (sin mover piezas) es «Crear placa»', async () => {
    const a = await addBox(20, [0, 0, 0], { name: 'A' });
    useKuraStore.setState({
      groups: [{ id: 'g1', name: 'Llavero', visible: true, locked: false, collapsed: false }],
      objects: store().objects.map((o) => (o.id === a.id ? { ...o, groupRef: 'g1' } : o)),
    });
    const before = { plates: store().plates, objects: store().objects };
    expect(store().convertGroupsToPlates(['g1'])).not.toBeNull();
    expect(store().plates).toHaveLength(1);
    // En la sesión lo nombra su propia acción; sin ese nombre (p. ej., al reabrir el proyecto) es «Crear placa».
    expect(last()).toBe('Convertir 1 grupos en placas');
    const after = { plates: store().plates, objects: store().objects };
    expect(describePlateChange('es', before, after)).toBe(`Crear placa «${store().plates[0].name}»`);
    expect(store().plates[0].name).toMatch(/^Llavero/);
  });

  it('importar un 3MF de una placa en una escena vacía es «Crear placa»', async () => {
    await addBox(20, [10, 0, 0], { name: 'A' });
    expect(store().editPlateDetails(null, 'Única', '')).toBe(true);
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    const data = vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
    await resetStore();
    clean();
    const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    expect(await store().importModelFiles([{ name: 'x.3mf', size: data.byteLength, read: async () => buffer }])).toBe(true);
    expect(store().plates.map((p) => p.name)).toEqual(['Única']);
    expect(last()).toBe('Crear placa «Única»');
  });
});
