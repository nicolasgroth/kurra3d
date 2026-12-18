/**
 * @file src/store/__tests__/plateNoteFiles.store.test.ts
 * @description Notas de placa en archivos, con el store real: un `.kura` con una nota de tipo inválido o de más de
 * 500 caracteres (o de una versión interior más nueva) se rechaza sin tocar la escena abierta y con el mensaje que
 * corresponde; en un 3MF de escena la nota larga se recorta a 500 y la inválida se descarta sola (placas, otras notas y
 * posiciones intactas); lo
 * impreso (modelo y ajustes del laminador) es idéntico con y sin notas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_PLATE_DESCRIPTION } from '../../core/scene/plates';
import { t } from '../../i18n';
import { compressImageSync, inflateImage } from '../../project/kuraEnvelope';
import { repackKura } from '../../project/__tests__/legacyKura';
import { encodeProject, PLATE_DESCRIPTION_FORMAT_VERSION } from '../../project/projectCodec';
import { saveFileSet } from '../../utils/platformBridge';
import { captureProject, useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

const savedBytes = () => vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
type Plates = { current: { plates: Record<string, unknown>[] } };

beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', plateSolo: false, projectName: null });
  vi.mocked(saveFileSet).mockClear();
});

/** `.kura` con nota en la primera placa, reescrito con `description` = `value` (sobre v6 como guarda la app). */
async function kuraWithNote(value: unknown, version = PLATE_DESCRIPTION_FORMAT_VERSION): Promise<Uint8Array> {
  await addBox(20, [5, 0, 5], { name: 'Archivo' });
  store().editPlateDetails(null, 'Base', 'nota buena');
  const image = inflateImage(encodeProject(captureProject(store())));
  await resetStore();
  return compressImageSync(repackKura(image, version, (m) => { (m as unknown as Plates).current.plates[0].description = value; }));
}

/** Escena abierta distinta de la del archivo, con su propia nota. */
async function openScene() {
  await addBox(10, [30, 0, -10], { name: 'Abierta' });
  store().editPlateDetails(null, 'Mía', 'mi nota');
  return { snapshot: captureProject(store()), past: store().past.length };
}

describe('.kura con una nota hostil', () => {
  it.each([
    ['número', 23], ['objeto', { a: 1 }], ['lista', ['x']], ['null', null], ['booleano', true],
    ['501 caracteres', 'x'.repeat(MAX_PLATE_DESCRIPTION + 1)],
  ])('nota de tipo %s: se rechaza como dañado sin tocar la escena abierta', async (_label, value) => {
    const bytes = await kuraWithNote(value);
    const { snapshot, past } = await openScene();
    expect(await store().openProject(async () => ({ name: 'hostil.kura', bytes }))).toBe(false);
    expect(captureProject(store())).toEqual(snapshot);
    expect(store().past.length).toBe(past);
    const error = store().toasts.filter((x) => x.kind === 'error').map((x) => x.text).join(' ');
    expect(error).toContain(t('es', 'fileProject.invalid'));
  });

  it('una nota de 500 caracteres justos abre idéntica', async () => {
    const note = 'ñ'.repeat(MAX_PLATE_DESCRIPTION);
    const bytes = await kuraWithNote(note);
    await openScene();
    expect(await store().openProject(async () => ({ name: 'justa.kura', bytes }))).toBe(true);
    expect(store().plates[0]).toMatchObject({ name: 'Base', description: note });
  });

  it('una versión interior más nueva dice que necesita una versión compatible, sin tocar la escena', async () => {
    const bytes = await kuraWithNote('ok', PLATE_DESCRIPTION_FORMAT_VERSION + 1);
    const { snapshot } = await openScene();
    expect(await store().openProject(async () => ({ name: 'futuro.kura', bytes }))).toBe(false);
    expect(captureProject(store())).toEqual(snapshot);
    const error = store().toasts.filter((x) => x.kind === 'error').map((x) => x.text).join(' ');
    expect(error).toContain(t('es', 'fileProject.unsupported'));
    expect(error).not.toContain(t('es', 'fileProject.invalid'));
  });
});

/** 3MF de escena exportado por la app con una nota, y sus entradas descomprimidas. */
async function scene3mf(note: string | null, firstNote?: string) {
  await addBox(20, [10, 0, 0], { name: 'A' });
  const p2 = store().createPlate({ name: 'Chicas' })!;
  await addBox(20, [p2.origin[0] + 5, 0, -7], { name: 'B' });
  if (note) store().editPlateDetails(p2.id, 'Chicas', note);
  if (firstNote) store().editPlateDetails(store().plates[0].id, store().plates[0].name, firstNote);
  expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
  const entries = unzipSync(savedBytes());
  poses = store().objects.map((o) => [o.name, ...o.position]).sort();
  origins = store().plates.map((p) => [p.name, ...p.origin]);
  await resetStore();
  useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', plateSolo: false, projectName: null });
  return { entries, p2 };
}

async function importEntries(entries: Record<string, Uint8Array>) {
  const bytes = zipSync(entries);
  return store().importModelFiles([{ name: 'x.3mf', size: bytes.byteLength, read: async () => toBuffer(bytes) }]);
}

let poses: unknown[] = [];
let origins: unknown[] = [];
const SCENE_JSON = 'Metadata/kura_scene.json';
function withNote(entries: Record<string, Uint8Array>, value: unknown, plate = 1) {
  const meta = JSON.parse(strFromU8(entries[SCENE_JSON]));
  meta.plates[plate].description = value;
  return { ...entries, [SCENE_JSON]: strToU8(JSON.stringify(meta)) };
}

describe('3MF de escena con una nota hostil', () => {
  it('una nota de 600 caracteres se recorta a 500 y las piezas vuelven en su placa', async () => {
    const { entries } = await scene3mf('corta');
    expect(await importEntries(withNote(entries, 'y'.repeat(600)))).toBe(true);
    expect(store().plates).toHaveLength(2);
    expect(store().plates[1].description).toBe('y'.repeat(MAX_PLATE_DESCRIPTION));
    expect(store().objects.map((o) => o.name).sort()).toEqual(['A', 'B']);
    expect(store().objects.find((o) => o.name === 'B')!.plateRef).toBe(store().plates[1].id);
  });

  it.each([['número', 7], ['objeto', { a: 1 }], ['lista', ['x']], ['null', null]])(
    'una nota de tipo %s se descarta sola: placas, la otra nota y posiciones intactas',
    async (_label, value) => {
      const { entries } = await scene3mf('válida', 'se pierde');
      expect(await importEntries(withNote(entries, value, 0))).toBe(true);
      expect(store().plates.map((p) => [p.name, ...p.origin])).toEqual(origins);
      expect(store().plates.map((p) => p.description ?? null)).toEqual([null, 'válida']);
      expect(store().objects.map((o) => [o.name, ...o.position]).sort()).toEqual(poses);
      expect(store().objects.find((o) => o.name === 'B')!.plateRef).toBe(store().plates[1].id);
    },
  );

  it('notas inválidas en las dos placas (7 y null): las dos placas vuelven sin nota, sin recentrar', async () => {
    const { entries } = await scene3mf('una', 'otra');
    expect(await importEntries(withNote(withNote(entries, 7, 0), null, 1))).toBe(true);
    expect(store().plates.map((p) => [p.name, ...p.origin])).toEqual(origins);
    expect(store().plates.every((p) => !('description' in p))).toBe(true);
    expect(store().objects.map((o) => [o.name, ...o.position]).sort()).toEqual(poses);
  });

  it('lo impreso es idéntico con y sin nota: solo cambian los datos de Kurra', async () => {
    const plain = (await scene3mf(null)).entries;
    const noted = (await scene3mf('PETG\n<azul> & 文')).entries;
    expect(Object.keys(noted).sort()).toEqual(Object.keys(plain).sort());
    const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
    const changed = Object.keys(plain).filter((k) => !same(plain[k], noted[k]));
    expect(changed).toEqual([SCENE_JSON]);
    expect(JSON.parse(strFromU8(noted[SCENE_JSON])).plates[1].description).toBe('PETG\n<azul> & 文');
  });
});
