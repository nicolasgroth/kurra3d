/**
 * @file src/store/__tests__/printabilityPlates.store.test.ts
 * @description Imprimibilidad en la app contra la placa de la pieza: placa 2, placa con cama propia más chica y más
 * grande, pieza que sí se sale, Armado (se mide la pose de impresión, también en la placa 2) y partes de «Dividir para
 * imprimir» en su placa virtual. Sin placas y en Imprimir el informe es idéntico al de medir contra el perfil, y los
 * triángulos en voladizo son los mismos en cualquier placa. El informe nombra la cama contra la que midió y queda
 * desactualizado (no oculto) si esa cama cambia: por la placa, por la impresora, al deshacer o mientras se analizaba.
 * Crear una placa o deshacer no lo ocultan si la pieza es la misma. Con «Estudio libre» no hay cama que exceder.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { analyzePrintability } from '../../engine';
import type { PrintabilityReport, Vec3 } from '../../types/kura';
import { measuredBedText } from '../../utils/measuredBed';
import { currentPrintReport, isPrintReportOutdated } from '../printReportSelectors';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

const codes = (r: PrintabilityReport | null) => r!.issues.map((i) => i.code);
const check = (id: string) => store().runPrintabilityCheck(id);
const move = (id: string, position: Vec3) => store().setObjectTransform(id, { position }, true);

/** Cubo de `size` centrado en la placa `plate`, ya asignado a ella. */
async function boxOn(plate: { id: string; origin: readonly number[] }, size: number, shift: [number, number] = [0, 0]) {
  const box = await addBox(size, [plate.origin[0] + shift[0], 0, plate.origin[1] + shift[1]]);
  expect(byId(box.id)!.plateRef).toBe(plate.id);
  return box.id;
}

describe('imprimibilidad contra la placa de la pieza', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, layout: 'print' });
  });

  it('sin placas y en la primera placa, el informe es el de siempre', async () => {
    const box = await addBox(20, [30, 0, -10]);
    const expected = analyzePrintability(byId(box.id)!, store().printerProfile);
    expect(await check(box.id)).toEqual(expected);
    store().createPlate();
    expect(await check(box.id)).toEqual(expected);
  });

  it('cubo centrado en la placa 2: 100 sin avisos; corrido fuera de su cama, EXCEEDS_BED', async () => {
    store().createPlate();
    const plate = store().createPlate()!;
    expect(Math.hypot(...plate.origin)).toBeGreaterThan(100);
    const id = await boxOn(plate, 20);
    expect(await check(id)).toMatchObject({ score: 100, fitsInBed: true, issues: [] });
    const edge = await boxOn(plate, 20, [store().printerProfile.bedWidthMm / 2 - 5, 0]);
    const out = await check(edge);
    expect(codes(out)).toEqual(['EXCEEDS_BED']);
    expect(out!.score).toBe(75);
  });

  it('cama propia más chica y más grande que la del proyecto: cuentan sus medidas', async () => {
    store().createPlate();
    const plate = store().createPlate()!;
    const id = await boxOn(plate, 100);
    store().setPlateBed(plate.id, { name: 'Propia', widthMm: 80, depthMm: 90, heightMm: 95 });
    const small = await check(id);
    expect(small!.issues).toContainEqual({ code: 'EXCEEDS_BED', params: { width: 80, depth: 90, height: 95 } });

    const big = await addBox(store().printerProfile.bedWidthMm + 40, [plate.origin[0], 0, plate.origin[1]]);
    store().assignToPlate(plate.id, [big.id]);
    expect(codes(await check(big.id))).toContain('EXCEEDS_BED');
    store().setPlateBed(plate.id, { name: 'Propia', widthMm: 400, depthMm: 400, heightMm: 400 });
    const origin = store().plates.find((p) => p.id === plate.id)!.origin;
    move(big.id, [origin[0], 0, origin[1]]);
    expect(codes(await check(big.id))).not.toContain('EXCEEDS_BED');
  });

  it('en Armado se mide la pose de impresión de una pieza de la placa 2', async () => {
    store().createPlate();
    const id = await boxOn(store().createPlate()!, 20);
    store().setLayout('assembly');
    move(id, [0, 70, 900]);
    const r = await check(id);
    expect(r).toMatchObject({ score: 100, fitsInBed: true, isFloating: false, issues: [] });
    // El informe queda ligado a la pieza viva (el voladizo se pinta sobre ella).
    expect(store().printReportSource).toBe(byId(id));
  });

  it('los triángulos en voladizo son los mismos en cualquier placa', async () => {
    const cone = await store().createPrimitive('cone', { radius: 15, height: 12 }, { position: [0, 0, 0] });
    store().setObjectTransform(cone!.id, { rotation: [Math.PI, 0, 0], position: [0, 12, 0] }, true);
    const first = await check(cone!.id);
    expect(first!.overhangFaceIndices.length).toBeGreaterThan(0);
    store().createPlate();
    const plate = store().createPlate()!;
    store().assignToPlate(plate.id, [cone!.id]);
    move(cone!.id, [plate.origin[0], 12, plate.origin[1]]);
    const second = await check(cone!.id);
    expect(second!.overhangFaceIndices).toEqual(first!.overhangFaceIndices);
    expect(codes(second)).toEqual(codes(first));
  });

  it.each([0, 2])('partes de Dividir para imprimir en sus placas virtuales (con %i placas reales)', async (plates) => {
    useKuraStore.setState({ printerProfile: { ...store().printerProfile, bedWidthMm: 200, bedDepthMm: 200, maxHeightMm: 200 } });
    const box = await addBox(300);
    if (plates === 2) store().moveToPlate(store().createPlate()!.id, [box.id]);
    const res = await store().executeCommand({ id: 'd', command: 'split_for_bed', params: { id: box.id, connectorType: 'none' } }, 'mcp');
    expect(res.ok).toBe(true);
    const parts = () => store().objects.filter((o) => o.metadata?.split);
    expect(store().arrangeSplitGroup(parts()[0].id, 'print')).toBe(true);
    expect(new Set(parts().map((o) => o.metadata!.split!.print.plate)).size).toBeGreaterThan(1);
    for (const part of parts()) expect(codes(await check(part.id)), part.name).not.toContain('EXCEEDS_BED');
    // Sacada de su placa virtual: se mide contra la real y se sale.
    const far = parts().find((o) => o.metadata!.split!.print.plate > 0)!;
    move(far.id, [far.position[0] + 5000, far.position[1], far.position[2]]);
    expect(codes(await check(far.id))).toContain('EXCEEDS_BED');
  });
});

describe('el informe y su cama', () => {
  const outdated = (id: string) => isPrintReportOutdated(store(), id);
  const visible = (id: string) => currentPrintReport(store(), id);

  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, layout: 'print', customBedDimensions: null });
    store().setPrinterProfile('generic-220');
  });

  it('nombra la cama también cuando cabe: la impresora, la propia de la placa o las medidas del proyecto', async () => {
    const plate = store().createPlate()!;
    const id = await boxOn(plate, 20);
    const p = store().printerProfile;
    const size = { widthMm: p.bedWidthMm, depthMm: p.bedDepthMm, heightMm: p.maxHeightMm };
    expect(await check(id)).toMatchObject({ fitsInBed: true, bed: { name: p.name, profileId: p.id, ...size } });
    store().setPlateBed(plate.id, { name: 'Propia', widthMm: 80, depthMm: 90, heightMm: 95 });
    expect((await check(id))!.bed).toEqual({ name: 'Propia', profileId: null, widthMm: 80, depthMm: 90, heightMm: 95 });
  });

  it('cambiar la cama de la placa lo marca, volver a la misma lo desmarca y revisar de nuevo mide la nueva', async () => {
    const plate = store().createPlate()!;
    const id = await boxOn(plate, 100);
    await check(id);
    expect(outdated(id)).toBe(false);
    store().setPlateBed(plate.id, { name: 'Chica', widthMm: 80, depthMm: 80, heightMm: 80 });
    expect(outdated(id)).toBe(true);
    expect(visible(id)).not.toBeNull();
    store().setPlateBed(plate.id, null);
    expect(outdated(id)).toBe(false);
    store().setPlateBed(plate.id, { name: 'Chica', widthMm: 80, depthMm: 80, heightMm: 80 });
    expect(codes(await check(id))).toContain('EXCEEDS_BED');
    expect(outdated(id)).toBe(false);
  });

  it('cambiar la impresora lo marca, con placas y sin ellas', async () => {
    const box = await addBox(20);
    await check(box.id);
    store().setPrinterProfile('generic-300');
    expect(outdated(box.id)).toBe(true);
    await check(box.id);
    expect(outdated(box.id)).toBe(false);
  });

  it('deshacer un cambio de cama lo deja vigente; deshacer hasta otra cama lo marca, nunca lo oculta', async () => {
    const plate = store().createPlate()!;
    const id = await boxOn(plate, 20);
    const report = await check(id);
    store().setPlateBed(plate.id, { name: 'Chica', widthMm: 80, depthMm: 80, heightMm: 80 });
    expect(outdated(id)).toBe(true);
    store().undo();
    expect(byId(id)).not.toBe(store().printReportSource);
    expect([visible(id), outdated(id)]).toEqual([report, false]);
    store().redo();
    expect([visible(id), outdated(id)]).toEqual([report, true]);
    const second = await check(id);
    expect(outdated(id)).toBe(false);
    store().undo();
    expect([visible(id), outdated(id)]).toEqual([second, true]);
  });

  it('agregar la primera placa no lo oculta, y deshacerla tampoco', async () => {
    const box = await addBox(20, [30, 0, -10]);
    const report = await check(box.id);
    store().createPlate();
    expect(byId(box.id)!.plateRef).toBeDefined();
    expect([visible(box.id), outdated(box.id)]).toEqual([report, false]);
    store().undo();
    expect([visible(box.id), outdated(box.id)]).toEqual([report, false]);
  });

  it('girar, escalar, levantar o cambiar el material lo oculta; deshacerlo lo devuelve', async () => {
    const box = await addBox(20, [30, 0, -10]);
    const report = await check(box.id);
    const edits = [
      () => store().setObjectTransform(box.id, { rotation: [0, 0.3, 0] }, true),
      () => store().setObjectTransform(box.id, { scale: [1, 2, 1] }, true),
      () => move(box.id, [30, 5, -10]),
      () => store().setObjectMaterial(box.id, 'pla_silk'),
    ];
    for (const edit of edits) {
      const steps = store().past.length;
      edit();
      expect(visible(box.id)).toBeNull();
      while (store().past.length > steps) store().undo();
      expect(visible(box.id)).toBe(report);
    }
  });

  it('«Estudio libre»: sin medidas ni «Excede cama», con placas y sin ellas; una cama propia sí limita', async () => {
    store().setPrinterProfile('free-studio');
    const box = await addBox(500);
    const free = { name: store().printerProfile.name, profileId: 'free-studio', widthMm: null, depthMm: null, heightMm: null };
    const alone = await check(box.id);
    expect(alone).toMatchObject({ fitsInBed: true, bed: free });
    expect(codes(alone)).not.toContain('EXCEEDS_BED');
    expect(measuredBedText('es', 'mm', alone!.bed)).toBe('Estudio 3D Libre (Sin límites de cama)');
    store().createPlate();
    expect((await check(box.id))!.bed).toEqual(free);
    store().setPlateBed(byId(box.id)!.plateRef!, { name: 'Propia', widthMm: 80, depthMm: 90, heightMm: 95 });
    expect(outdated(box.id)).toBe(true);
    const own = await check(box.id);
    expect(own!.bed).toMatchObject({ name: 'Propia', widthMm: 80 });
    expect(codes(own)).toContain('EXCEEDS_BED');
    move(box.id, [byId(box.id)!.position[0], -5, 0]);
    store().setPlateBed(byId(box.id)!.plateRef!, null);
    expect(codes(await check(box.id))).toEqual(['BELOW_BED']);
  });

  it('la cama cambia mientras se analiza: el informe nace desactualizado', async () => {
    const box = await addBox(20);
    const pending = check(box.id);
    store().setPrinterProfile('generic-300');
    await pending;
    expect(visible(box.id)!.bed.profileId).toBe('generic-220');
    expect(outdated(box.id)).toBe(true);
  });

  it('otra placa recoloca la de la pieza mientras se analiza: el informe se muestra igual; si se mueve la pieza, no', async () => {
    const first = store().createPlate()!;
    const second = store().createPlate()!;
    const id = await boxOn(second, 20);
    const pending = check(id);
    store().setPlateBed(first.id, { name: 'Enorme', widthMm: 900, depthMm: 900, heightMm: 400 });
    const report = await pending;
    expect(visible(id)).toBe(report);
    expect(outdated(id)).toBe(false);
    store().clearPrintReport();
    const again = check(id);
    move(id, [0, 40, 0]);
    expect(await again).not.toBeNull();
    expect(store().activePrintReport).toBeNull();
  });

  it('la cama de otra placa no lo marca, aunque recoloque esta; mover la pieza lo oculta', async () => {
    const first = store().createPlate()!;
    const second = store().createPlate()!;
    const id = await boxOn(second, 20);
    await check(id);
    const before = store().plates.find((p) => p.id === second.id)!.origin;
    store().setPlateBed(first.id, { name: 'Enorme', widthMm: 900, depthMm: 900, heightMm: 400 });
    expect(store().plates.find((p) => p.id === second.id)!.origin).not.toEqual(before);
    expect(visible(id)).not.toBeNull();
    expect(outdated(id)).toBe(false);
    const { position } = byId(id)!;
    move(id, [position[0] + 1, position[1], position[2]]);
    expect(visible(id)).toBeNull();
    expect(outdated(id)).toBe(false);
  });
});
