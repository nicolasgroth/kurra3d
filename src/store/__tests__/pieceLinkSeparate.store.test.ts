/**
 * @file src/store/__tests__/pieceLinkSeparate.store.test.ts
 * @description «Mantener juntas las partes de cada pieza» desmarcada en Repartir (lote feat/repartir-separar-partes,
 * criterios 2 a 4): con «una placa por color» y el 3MF fijo de piezas de dos colores, ninguna placa queda con dos
 * colores; al aplicar, las partes movidas pierden el vínculo en el mismo paso de Deshacer (Rehacer las vuelve a
 * soltar); la vista previa no toca nada; después, Repartir trata esas partes como sueltas; guardar y reabrir el `.kura`
 * y exportar a 3MF de escena y reimportar conservan el resultado. Con `.eval-tmp/modelos/llaveros.3mf` (modelo de
 * terceros, solo lectura, fuera de git) se repite la comprobación de colores; si el archivo no está, se salta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { multiPart3mf } from '../../engine/__tests__/pieceFixtures';
import { decodeProject, encodeProject, encodeProjectImage, PIECES_FORMAT_VERSION } from '../../project/projectCodec';
import type { KuraCommandRequest, SceneObject } from '../../types/kura';
import type { CommandBusResponse } from '../commandBus';
import { saveFileSet } from '../../utils/platformBridge';
import {
  applyPlateArrange, closePlateArrangePanel, openPlateArrangePanel, plateArrangeLinkedPieces, plateArrangeOptionsOf, plateArrangeWouldSeparate,
  refreshPlateArrangePreview, setPlateArrangeOptions, usePlateArrangePanel,
} from '../plateArrangePanel';
import { captureProject } from '../projectDocument';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

const file = (name: string, data: ArrayBuffer) => ({ name, read: async () => data });
const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const SEPARATE = { criterion: 'byColor', keepPartsTogether: false } as const;
interface NodeProcess { cwd(): string; getBuiltinModule(id: 'node:fs'): { existsSync(p: string): boolean; readFileSync(p: string): Uint8Array } }
const proc = (globalThis as unknown as { process: NodeProcess }).process;
const fs = proc.getBuiltinModule('node:fs');
/** Desde la raíz del repositorio (vitest corre ahí). Un worktree sin el modelo salta la prueba. */
const LLAVEROS = `${proc.cwd()}/.eval-tmp/modelos/llaveros.3mf`;

/** Colores base (sólidos) por placa. */
function colorsByPlate(objects: readonly SceneObject[]): Map<string | undefined, Set<string>> {
  const out = new Map<string | undefined, Set<string>>();
  for (const o of objects) {
    if (o.role !== 'solid') continue;
    const set = out.get(o.plateRef) ?? new Set<string>();
    set.add(o.color.trim().toLowerCase());
    out.set(o.plateRef, set);
  }
  return out;
}
const refsOf = () => store().objects.map((o) => [o.id, o.pieceRef]);
/** Cuántos vínculos con dos o más partes hay en la escena. */
function linkedPieces(objects: readonly SceneObject[]): number {
  const counts = new Map<string, number>();
  for (const o of objects) if (o.pieceRef) counts.set(o.pieceRef, (counts.get(o.pieceRef) ?? 0) + 1);
  return [...counts.values()].filter((n) => n >= 2).length;
}

async function importFixture() {
  expect(await store().importModelFiles([file('piezas.3mf', multiPart3mf())])).toBe(true);
  expect(linkedPieces(store().objects)).toBe(3);
}

describe('Repartir sin mantener juntas las partes', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
    vi.mocked(saveFileSet).mockClear();
  });

  it('con la opción por defecto la placa del negro lleva también el amarillo (como hoy)', async () => {
    await importFixture();
    const report = await store().arrangeOnPlatesApply({ criterion: 'byColor' }, { quiet: true });
    expect(report).not.toBeNull();
    expect('separated' in report!).toBe(false);
    expect([...colorsByPlate(store().objects).values()].some((s) => s.size === 2)).toBe(true);
    expect(linkedPieces(store().objects)).toBe(3);
  });

  it('la vista previa dice cuántas piezas se separarían y no cambia ningún vínculo', async () => {
    await importFixture();
    const before = refsOf();
    const preview = await store().planArrangeOnPlates(SEPARATE);
    expect(preview!.report.separated).toBe(3);
    expect(refsOf()).toEqual(before);
  });

  it('«una placa por color»: ninguna placa con dos colores, partes sin vínculo, 3 piezas separadas', async () => {
    await importFixture();
    const report = await store().arrangeOnPlatesApply(SEPARATE, { quiet: true });
    expect(report!.separated).toBe(3);
    const colors = colorsByPlate(store().objects);
    expect(colors.size).toBe(3);
    for (const set of colors.values()) expect(set.size).toBe(1);
    expect(store().objects.every((o) => o.pieceRef === undefined)).toBe(true);
  });

  it('un Deshacer devuelve posiciones, placas y vínculos; Rehacer los vuelve a soltar', async () => {
    await importFixture();
    const pose = () => store().objects.map((o) => [o.id, [...o.position], o.plateRef ?? null, o.pieceRef ?? null]);
    const before = pose();
    const platesBefore = store().plates.length;
    await store().arrangeOnPlatesApply(SEPARATE, { quiet: true });
    const after = pose();
    store().undo();
    expect(pose()).toEqual(before);
    expect(store().plates).toHaveLength(platesBefore);
    expect(linkedPieces(store().objects)).toBe(3);
    store().redo();
    expect(pose()).toEqual(after);
    expect(linkedPieces(store().objects)).toBe(0);
  });

  it('después de separar, Repartir con la opción marcada trata las partes como sueltas', async () => {
    await importFixture();
    await store().arrangeOnPlatesApply(SEPARATE, { quiet: true });
    const report = await store().arrangeOnPlatesApply({}, { quiet: true });
    // 8 sólidos, cada uno colocado por su cuenta (con bloques serían 5).
    expect(report!.placed).toHaveLength(8);
    expect('separated' in report!).toBe(false);
  });

  it('solo se sueltan las partes movidas; guardar y reabrir conserva el resultado y la versión sigue la regla', async () => {
    await importFixture();
    const base = store().objects.find((o) => o.pieceRef && o.color.toLowerCase() === '#000000')!;
    const logo = store().objects.find((o) => o.pieceRef === base.pieceRef && o.id !== base.id)!;
    const report = await store().arrangeOnPlatesApply({ ids: [base.id], keepPartsTogether: false }, { quiet: true });
    expect(report!.separated).toBe(1);
    const byId = new Map(store().objects.map((o) => [o.id, o]));
    expect(byId.get(base.id)!.pieceRef).toBeUndefined();
    expect(byId.get(logo.id)!.pieceRef).toBe(base.pieceRef);
    expect(linkedPieces(store().objects)).toBe(2);

    const back = decodeProject(encodeProject(captureProject(store())));
    expect(back.objects.map((o) => [o.id, o.pieceRef])).toEqual(refsOf());
    const versionOf = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset).getUint32(4, true);
    expect(versionOf(encodeProjectImage(captureProject(store())))).toBe(PIECES_FORMAT_VERSION);

    // Todo separado y sin historial: no queda vínculo, se guarda con la versión anterior.
    await store().arrangeOnPlatesApply(SEPARATE, { quiet: true });
    useKuraStore.setState({ past: [], future: [] });
    const doc = captureProject(store());
    expect(doc.objects.some((o) => o.pieceRef !== undefined)).toBe(false);
    expect(versionOf(encodeProjectImage(doc))).toBeLessThan(PIECES_FORMAT_VERSION);
    expect(decodeProject(encodeProject(doc)).objects.every((o) => o.pieceRef === undefined)).toBe(true);
  });

  it('exportar a 3MF de escena y reimportar conserva las piezas separadas y las vinculadas', async () => {
    await importFixture();
    const base = store().objects.find((o) => o.pieceRef && o.color.toLowerCase() === '#000000')!;
    await store().arrangeOnPlatesApply({ ids: [base.id], keepPartsTogether: false }, { quiet: true });
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'x' })).toBe(true);
    const bytes = vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
    useKuraStore.setState({ objects: [], selectedIds: [], groups: [], plates: [], activePlateId: null });
    expect(await store().importModelFiles([file('x.3mf', toBuffer(bytes))])).toBe(true);
    expect(store().objects).toHaveLength(8);
    expect(linkedPieces(store().objects)).toBe(2);

    // Separadas todas, el 3MF vuelve sin vínculos.
    await store().arrangeOnPlatesApply(SEPARATE, { quiet: true });
    expect(await store().exportModel({ format: '3mf', scope: 'scene', fileName: 'y' })).toBe(true);
    const again = vi.mocked(saveFileSet).mock.calls.at(-1)![0][0].data as Uint8Array;
    useKuraStore.setState({ objects: [], selectedIds: [], groups: [], plates: [], activePlateId: null });
    expect(await store().importModelFiles([file('y.3mf', toBuffer(again))])).toBe(true);
    expect(linkedPieces(store().objects)).toBe(0);
  });

  it('una placa por objeto en falso: cada parte en su placa, sin vínculo, y un Deshacer lo devuelve', async () => {
    await importFixture();
    const before = refsOf();
    const result = store().spreadOnePlatePerObject(undefined, { keepPartsTogether: false });
    expect(result).toEqual({ pieces: 8, created: 8, separated: 3 });
    expect(new Set(store().objects.map((o) => o.plateRef)).size).toBe(8);
    expect(linkedPieces(store().objects)).toBe(0);
    store().undo();
    expect(refsOf()).toEqual(before);
    // Por defecto, como hoy (sin el campo nuevo).
    expect(store().spreadOnePlatePerObject()).toEqual({ pieces: 5, created: 5 });
  });

  it.skipIf(!fs.existsSync(LLAVEROS))('llaveros.3mf: «una placa por color» sin mantener juntas deja cada placa de un color', async () => {
    const data = fs.readFileSync(LLAVEROS);
    expect(await store().importModelFiles([file('llaveros.3mf', toBuffer(data))])).toBe(true);
    expect(linkedPieces(store().objects)).toBeGreaterThan(0);
    const report = await store().arrangeOnPlatesApply(SEPARATE, { quiet: true });
    expect(report!.separated).toBeGreaterThan(0);
    for (const set of colorsByPlate(store().objects).values()) expect(set.size).toBe(1);
  }, 180_000);
});

describe('panel de Repartir: lo que necesita la opción', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
    closePlateArrangePanel();
  });

  it('cuenta las piezas vinculadas del alcance, parte marcada al abrir y anuncia cuántas se separarían', async () => {
    useKuraStore.setState({ objects: [] });
    await importFixture();
    useKuraStore.setState({ selectedIds: [] });
    expect(openPlateArrangePanel()).toBe(true);
    expect(usePlateArrangePanel.getState().keepPartsTogether).toBe(true);
    expect(plateArrangeLinkedPieces()).toBe(3);
    expect(plateArrangeWouldSeparate()).toBe(0);
    expect(plateArrangeOptionsOf(usePlateArrangePanel.getState(), []).keepPartsTogether).toBe(true);

    setPlateArrangeOptions({ keepPartsTogether: false, criterion: 'onePerObject' });
    expect(plateArrangeWouldSeparate()).toBe(3);
    setPlateArrangeOptions({ criterion: 'byColor' });
    expect(plateArrangeWouldSeparate()).toBeNull();
    await refreshPlateArrangePreview();
    expect(plateArrangeWouldSeparate()).toBe(3);
    expect(store().objects.every((o) => o.pieceRef !== undefined || o.color.toLowerCase() === '#808080')).toBe(true);

    // Al cerrar y volver a abrir, la opción parte marcada otra vez.
    closePlateArrangePanel();
    expect(openPlateArrangePanel()).toBe(true);
    expect(usePlateArrangePanel.getState().keepPartsTogether).toBe(true);
  });

  it('sin piezas de varias partes no hay piezas vinculadas que mostrar', async () => {
    expect(await store().importModelFiles([file('piezas.3mf', multiPart3mf())])).toBe(true);
    useKuraStore.setState({ objects: store().objects.map(({ pieceRef: _drop, ...o }) => o as SceneObject), selectedIds: [] });
    expect(openPlateArrangePanel()).toBe(true);
    expect(plateArrangeLinkedPieces()).toBe(0);
  });

  it('«Repartir» del panel con la opción desmarcada aplica y suelta en un paso', async () => {
    await importFixture();
    useKuraStore.setState({ selectedIds: [] });
    openPlateArrangePanel();
    setPlateArrangeOptions({ keepPartsTogether: false, criterion: 'byColor' });
    expect(await applyPlateArrange()).toBe(true);
    expect(linkedPieces(store().objects)).toBe(0);
    for (const set of colorsByPlate(store().objects).values()) expect(set.size).toBe(1);
    store().undo();
    expect(linkedPieces(store().objects)).toBe(3);
  });
});

describe('Command Bus: arrange_on_plates con keepPartsTogether', () => {
  const run = async (params: Record<string, unknown>) =>
    (await store().executeCommand({ id: 'a', command: 'arrange_on_plates' as KuraCommandRequest['command'], params }, 'mcp')) as CommandBusResponse;

  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
    await importFixture();
  });

  it('por defecto separated es 0 y no suelta nada', async () => {
    const res = await run({ criterion: 'byColor' });
    expect(res.ok, res.error).toBe(true);
    expect((res.result as { separated: number }).separated).toBe(0);
    expect(linkedPieces(store().objects)).toBe(3);
  });

  it('dryRun con false dice cuántas se separarían y no suelta nada; aplicado, las suelta', async () => {
    const before = refsOf();
    const dry = await run({ criterion: 'byColor', keepPartsTogether: false, dryRun: true });
    expect(dry.ok, dry.error).toBe(true);
    expect((dry.result as { separated: number }).separated).toBe(3);
    expect(refsOf()).toEqual(before);
    const applied = await run({ criterion: 'byColor', keepPartsTogether: false });
    expect((applied.result as { separated: number }).separated).toBe(3);
    expect(linkedPieces(store().objects)).toBe(0);
  });

  it('rechaza un valor que no es booleano', async () => {
    const res = await run({ keepPartsTogether: 'no' });
    expect(res.ok).toBe(false);
  });
});
