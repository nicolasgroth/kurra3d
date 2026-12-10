/**
 * @file src/store/__tests__/pieceLinkArrange.store.test.ts
 * @description Vínculo de partes (lote fix/repartir-partes-juntas): al importar un 3MF, las partes de un mismo objeto
 * del archivo quedan vinculadas (criterios 1 y 2) y Repartir las mueve como un bloque, sin cambiar su posición entre
 * sí (criterio 3): sin placas, con placas del laminador, por grupo y con «Una placa por objeto». Un solo Deshacer
 * devuelve todo (criterio 6).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { keptPairs, logoPairs, multiPart3mf, relativeOffsets } from '../../engine/__tests__/pieceFixtures';
import { poseBounds } from '../../core/scene/plateArrange';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

const file = (name: string, data: ArrayBuffer) => ({ name, read: async () => data });

async function importFixture(plates = false) {
  expect(await store().importModelFiles([file('piezas.3mf', multiPart3mf({ plates }))])).toBe(true);
  const pairs = logoPairs(store().objects);
  expect(pairs).toHaveLength(3);
  expect(pairs.every((p) => p.base !== null)).toBe(true);
  return { pairs, before: relativeOffsets(store().objects, pairs) };
}

/** Por cada par: el logo y su base en la misma placa, y ninguna parte bajo la cama. */
function samePlateAndAboveBed(pairs: ReadonlyArray<{ logo: string; base: string | null }>) {
  const byId = new Map(store().objects.map((o) => [o.id, o]));
  for (const p of pairs) {
    const logo = byId.get(p.logo)!, base = byId.get(p.base!)!;
    expect(logo.plateRef).toBe(base.plateRef);
    for (const o of [logo, base]) expect(poseBounds(o.mesh, o.position, o.rotation, o.scale)!.minY).toBeGreaterThanOrEqual(-1e-6);
  }
}

describe('vínculo de partes: nace al importar', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
  });

  it('3 objetos de 2 partes dan 3 vínculos de 2 partes; los de 1 parte no llevan vínculo', async () => {
    await importFixture();
    const refs = new Map<string, number>();
    let without = 0;
    for (const o of store().objects) {
      if (o.pieceRef === undefined) without++;
      else refs.set(o.pieceRef, (refs.get(o.pieceRef) ?? 0) + 1);
    }
    expect([...refs.values()]).toEqual([2, 2, 2]);
    expect(without).toBe(2);
    // El vínculo no crea grupos (sin placas del laminador no hay ninguno).
    expect(store().groups).toHaveLength(0);
  });

  it('importar dos veces el mismo archivo no une las partes de una importación con las de la otra', async () => {
    await importFixture();
    const first = new Set(store().objects.map((o) => o.pieceRef).filter(Boolean));
    expect(await store().importModelFiles([file('piezas.3mf', multiPart3mf())])).toBe(true);
    const all = store().objects.map((o) => o.pieceRef).filter(Boolean);
    expect(new Set(all).size).toBe(6);
    expect(all.filter((r) => first.has(r))).toHaveLength(6);
  });

  it('sobrevive a la agrupación «Placa N» y a «Convertir en placas»', async () => {
    await importFixture(true);
    expect(store().groups.map((g) => g.name)).toHaveLength(2);
    const refsBefore = store().objects.map((o) => [o.id, o.pieceRef]);
    const groupIds = store().groups.map((g) => g.id);
    expect(store().convertGroupsToPlates(groupIds, { dissolve: true })).not.toBeNull();
    expect(store().plates.length).toBeGreaterThanOrEqual(2);
    expect(store().objects.map((o) => [o.id, o.pieceRef])).toEqual(refsBefore);
  });
});

describe('vínculo de partes: Repartir mueve el bloque junto (criterio 3)', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', customBedDimensions: { width: 256, depth: 256, height: 256 } });
  });

  it('sin placas, opciones por defecto: 3 de 3 logos sobre su base', async () => {
    const { pairs, before } = await importFixture();
    expect(await store().arrangeOnPlatesApply({}, { quiet: true })).not.toBeNull();
    expect(keptPairs(before, relativeOffsets(store().objects, pairs))).toBe(3);
    samePlateAndAboveBed(pairs);
  });

  it('con placas del laminador: 3 de 3', async () => {
    const { pairs, before } = await importFixture(true);
    expect(await store().arrangeOnPlatesApply({}, { quiet: true })).not.toBeNull();
    expect(keptPairs(before, relativeOffsets(store().objects, pairs))).toBe(3);
    samePlateAndAboveBed(pairs);
  });

  it('criterio por grupo: 3 de 3', async () => {
    const { pairs, before } = await importFixture(true);
    expect(await store().arrangeOnPlatesApply({ criterion: 'byGroup' }, { quiet: true })).not.toBeNull();
    expect(keptPairs(before, relativeOffsets(store().objects, pairs))).toBe(3);
    samePlateAndAboveBed(pairs);
  });

  it('una placa por objeto: el bloque cuenta como un objeto (5 placas) y 3 de 3', async () => {
    const { pairs, before } = await importFixture();
    const result = store().spreadOnePlatePerObject();
    expect(result).not.toBeNull();
    expect(result!.pieces).toBe(5);
    expect(store().plates).toHaveLength(5);
    expect(keptPairs(before, relativeOffsets(store().objects, pairs))).toBe(3);
    samePlateAndAboveBed(pairs);
  });

  it('un solo Deshacer devuelve todas las partes a su lugar', async () => {
    const { pairs } = await importFixture();
    const positions = store().objects.map((o) => [o.id, [...o.position]]);
    expect(await store().arrangeOnPlatesApply({}, { quiet: true })).not.toBeNull();
    store().undo();
    expect(store().objects.map((o) => [o.id, [...o.position]])).toEqual(positions);
    expect(pairs).toHaveLength(3);
  });
});
