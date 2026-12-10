/**
 * @file src/store/__tests__/pieceLinkOperations.store.test.ts
 * @description El vínculo de partes en el resto de la app (criterios 8 y 9 del lote fix/repartir-partes-juntas):
 * conservan el vínculo mover una parte a mano (sin arrastrar a las otras), cambiar nombre, color, visibilidad,
 * bloqueo, grupo o placa, Reparar, Ahuecar, Aplicar restas, Deshacer y Rehacer; salen del vínculo Separar cuerpos, las
 * booleanas y las copias (Duplicar y Alt-arrastre; las copias juntas de dos partes quedan vinculadas entre sí).
 * Eliminar una parte deja a las demás vinculadas. Tras mover una parte, Repartir respeta la nueva posición relativa.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { keptPairs, logoPairs, multiPart3mf, relativeOffsets } from '../../engine/__tests__/pieceFixtures';
import type { SceneObject } from '../../types/kura';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

const file = (name: string, data: ArrayBuffer) => ({ name, read: async () => data });

/** Importa el 3MF fijo y devuelve el primer par (logo, base) vinculado. */
async function firstPiece() {
  expect(await store().importModelFiles([file('piezas.3mf', multiPart3mf())])).toBe(true);
  const pair = logoPairs(store().objects)[0];
  const logo = byId(pair.logo)!, base = byId(pair.base!)!;
  expect(logo.pieceRef).toBeDefined();
  expect(logo.pieceRef).toBe(base.pieceRef);
  return { logo, base, ref: logo.pieceRef! };
}

const refOf = (id: string) => byId(id)?.pieceRef;

describe('vínculo de partes: operaciones que lo conservan (criterio 8)', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
  });

  it('mover una parte no arrastra a la otra ni rompe el vínculo; Repartir usa la nueva posición relativa', async () => {
    const { logo, base, ref } = await firstPiece();
    store().setObjectTransform(logo.id, { position: [logo.position[0] + 3, logo.position[1], logo.position[2] - 2] }, true);
    expect(byId(base.id)!.position).toEqual(base.position);
    expect(refOf(logo.id)).toBe(ref);
    const pairs = logoPairs(store().objects);
    const before = relativeOffsets(store().objects, pairs);
    expect(await store().arrangeOnPlatesApply({}, { quiet: true })).not.toBeNull();
    expect(keptPairs(before, relativeOffsets(store().objects, pairs))).toBe(3);
  });

  it('nombre, color, visibilidad, bloqueo, grupo y placa conservan el vínculo', async () => {
    const { logo, base, ref } = await firstPiece();
    store().updateObjectMeta(logo.id, { name: 'Logo', color: '#ff0000', visible: false });
    store().updateObjectMeta(logo.id, { visible: true, locked: true });
    store().updateObjectMeta(logo.id, { locked: false });
    expect(store().groupObjects([logo.id, base.id], 'Pieza')).not.toBeNull();
    const plate = store().createPlate()!;
    expect(store().moveToPlate(plate.id, [logo.id])).toBe(1);
    expect(byId(logo.id)!.plateRef).toBe(plate.id);
    expect(byId(base.id)!.plateRef).not.toBe(plate.id);
    expect([refOf(logo.id), refOf(base.id)]).toEqual([ref, ref]);
  });

  it('Reparar y Ahuecar conservan el vínculo; Deshacer y Rehacer también', async () => {
    const { base, ref } = await firstPiece();
    expect(await store().repairObjectMesh(base.id)).not.toBeNull();
    expect(refOf(base.id)).toBe(ref);
    expect(await store().hollowObject(base.id, { enabled: true, wallThickness: 2 })).toBe(true);
    expect(byId(base.id)!.mesh).not.toBe(base.mesh);
    expect(refOf(base.id)).toBe(ref);
    store().undo();
    expect(refOf(base.id)).toBe(ref);
    store().redo();
    expect(refOf(base.id)).toBe(ref);
  });

  it('Aplicar restas conserva el vínculo del sólido recortado', async () => {
    const { base, ref } = await firstPiece();
    const hole = await addBox(4, [base.position[0], base.position[1], base.position[2]], { role: 'negative' });
    useKuraStore.setState({ selectedIds: [base.id, hole.id] });
    expect(await store().applyHolesOnSolids()).toBe(true);
    expect(byId(base.id)!.mesh).not.toBe(base.mesh);
    expect(refOf(base.id)).toBe(ref);
  });
});

describe('vínculo de partes: operaciones que lo sacan (criterio 9)', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
  });

  it('Duplicar una parte: la copia no queda vinculada; dos partes juntas: copias vinculadas entre sí con un vínculo nuevo', async () => {
    const { logo, base, ref } = await firstPiece();
    const [one] = store().duplicateObjects([logo.id]);
    expect(one.pieceRef).toBeUndefined();
    const both = store().duplicateObjects([logo.id, base.id]);
    expect(both).toHaveLength(2);
    expect(both[0].pieceRef).toBeDefined();
    expect(both[0].pieceRef).toBe(both[1].pieceRef);
    expect(both[0].pieceRef).not.toBe(ref);
    expect([refOf(logo.id), refOf(base.id)]).toEqual([ref, ref]);
  });

  it('Alt-arrastre: la copia que se arrastra sale del vínculo y la que queda en su lugar lo conserva', async () => {
    const { logo, ref } = await firstPiece();
    const dragged = store().altCloneForDrag(logo.id)!;
    expect(dragged.id).toBe(logo.id);
    expect(dragged.pieceRef).toBeUndefined();
    const stationary = store().objects.at(-1)!;
    expect(stationary.id).not.toBe(logo.id);
    expect(stationary.pieceRef).toBe(ref);
  });

  it('Eliminar una parte deja a las demás vinculadas', async () => {
    const { logo, base, ref } = await firstPiece();
    store().deleteObjects([logo.id]);
    expect(refOf(base.id)).toBe(ref);
  });

  it('Separar cuerpos sobre una parte: las piezas nuevas salen del vínculo y las otras partes siguen vinculadas', async () => {
    const { base, ref } = await firstPiece();
    // Una tercera parte de la pieza con dos cuerpos (dos cubos combinados).
    const a = await addBox(5, [100, 0, 100]);
    const b = await addBox(5, [120, 0, 100]);
    const combined = store().combineObjects([a.id, b.id])!;
    expect(combined).not.toBeNull();
    useKuraStore.setState({ objects: store().objects.map((o) => (o.id === combined.id ? { ...o, pieceRef: ref } : o)) });
    const parts: SceneObject[] = await store().separateBodies(combined.id);
    expect(parts.length).toBe(2);
    for (const p of parts) expect(p.pieceRef).toBeUndefined();
    expect(refOf(base.id)).toBe(ref);
    expect(store().objects.filter((o) => o.pieceRef === ref)).toHaveLength(2);
  });

  it('Unir dos partes: el resultado no lleva vínculo', async () => {
    const { logo, base } = await firstPiece();
    useKuraStore.setState({ selectedIds: [base.id, logo.id] });
    const result = await store().runBooleanOnSelection('union', base.id, logo.id);
    expect(result).not.toBeNull();
    expect(result!.pieceRef).toBeUndefined();
    expect(byId(result!.id)!.pieceRef).toBeUndefined();
  });
});
