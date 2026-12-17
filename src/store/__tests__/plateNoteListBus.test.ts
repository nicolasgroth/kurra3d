/**
 * @file src/store/__tests__/plateNoteListBus.test.ts
 * @description Nota de placa en `list_plates` con la app conectada (Command Bus): aparece como `description` solo en
 * la placa que la tiene, desaparece al borrarla y no cambia nada más de la respuesta. Sigue siendo de lectura.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { COMMAND_ACCESS } from '../../core/commands/commandPolicy';
import type { CommandBusResponse } from '../commandBus';
import type { KuraCommandRequest } from '../../types/kura';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

async function list(): Promise<any> {
  const res = (await store().executeCommand({ id: 'n', command: 'list_plates' as KuraCommandRequest['command'], params: {} }, 'mcp')) as CommandBusResponse;
  expect(res.ok, String(res.error)).toBe(true);
  return res.result;
}

const NOTE = 'Resina gris\n<capa 0,05> & 文';

describe('Command Bus: nota de placa en list_plates', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', language: 'en', customBedDimensions: { width: 200, depth: 200, height: 200 } });
    await addBox(20);
  });

  it('entrega description solo en la placa con nota y nada más cambia', async () => {
    const p2 = store().createPlate()!;
    const before = await list();
    expect(before.plates.every((p: object) => !('description' in p))).toBe(true);
    expect(store().editPlateDetails(p2.id, p2.name, NOTE)).toBe(true);
    const after = await list();
    expect('description' in after.plates[0]).toBe(false);
    expect(after.plates[1].description).toBe(NOTE);
    const { description: _note, ...rest } = after.plates[1];
    expect({ ...after, plates: [after.plates[0], rest] }).toEqual(before);
    expect(store().editPlateDetails(p2.id, p2.name, '  ')).toBe(true);
    expect(await list()).toEqual(before);
    expect(COMMAND_ACCESS.list_plates).toBe('read');
  });

  it('también con una sola placa (la implícita se vuelve explícita al ponerle nota)', async () => {
    expect((await list()).implicit).toBe(true);
    expect(store().editPlateDetails(null, 'Plate 1', NOTE)).toBe(true);
    const after = await list();
    expect(after).toMatchObject({ implicit: false, plateCount: 1 });
    expect(after.plates[0]).toMatchObject({ name: 'Plate 1', description: NOTE, objectCount: 1 });
  });
});
