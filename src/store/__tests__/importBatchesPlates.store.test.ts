/**
 * @file src/store/__tests__/importBatchesPlates.store.test.ts
 * @description Importar por tandas en un proyecto con placas (M1 del QA de Clásico): toda pieza importada termina
 * en una placa, igual que cuando el modelo entra de una vez, y la importación sigue siendo un solo paso de deshacer.
 * Las tandas se fuerzan chicas (12 triángulos) para no necesitar 400 000 triángulos en la prueba.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cubeStlBinary, modelXml, pack3mf, cubeMeshXml, translate } from '../../engine/__tests__/ioFixtures';
import { resetStore, store } from './storeTestUtils';
import { useKuraStore } from '../useKuraStore';

const counter = vi.hoisted(() => ({ yields: 0 }));

// Una tanda por cubo (12 triángulos): con 3 archivos hay 2 tandas intermedias y la final (se cuentan las cesiones).
vi.mock('../importInsertion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../importInsertion')>();
  return {
    ...actual,
    IMPORT_BATCH_TRIANGLES: 12,
    insertImportedObjects: (...args: Parameters<typeof actual.insertImportedObjects>) =>
      actual.insertImportedObjects(args[0], args[1], { ...args[2], budget: args[2].budget ?? 12, yieldFrame: async () => void counter.yields++ }),
  };
});

const stl = (name: string, x: number) => ({ name, read: async () => cubeStlBinary(10, [x, 0, 0]) });

describe('importar por tandas con placas', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [] });
    store().createPlate();
    counter.yields = 0;
  });

  it('3 STL en un proyecto con 2 placas: 0 piezas sin placa y un solo paso de deshacer', async () => {
    expect(store().plates).toHaveLength(2);
    const steps = store().past.length;
    expect(await store().importModelFiles([stl('a.stl', 0), stl('b.stl', 20), stl('c.stl', 40)])).toBe(true);
    expect(counter.yields).toBe(2);
    const imported = store().objects;
    expect(imported).toHaveLength(3);
    expect(imported.filter((o) => o.plateRef === undefined)).toHaveLength(0);
    const ids = new Set(store().plates.map((p) => p.id));
    for (const o of imported) expect(ids.has(o.plateRef!)).toBe(true);
    expect(store().past.length).toBe(steps + 1);
    store().undo();
    expect(store().objects).toHaveLength(0);
  });

  it('un 3MF de varias piezas por tandas: todas con placa, igual que de una vez', async () => {
    const parts = 7;
    const file = pack3mf({
      '3D/3dmodel.model': modelXml(
        Array.from({ length: parts }, (_, i) => `<object id="${i + 1}" name="P${i + 1}">${cubeMeshXml(5)}</object>`).join(''),
        Array.from({ length: parts }, (_, i) => `<item objectid="${i + 1}" transform="${translate(i * 12, 0, 0)}"/>`).join(''),
      ),
    });
    expect(await store().importModelFiles([{ name: 'llaveros.3mf', read: async () => file }])).toBe(true);
    expect(counter.yields).toBe(parts - 1);
    expect(store().objects).toHaveLength(parts);
    expect(store().objects.filter((o) => o.plateRef === undefined)).toHaveLength(0);
  });
});
