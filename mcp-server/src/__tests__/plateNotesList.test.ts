/**
 * @file mcp-server/src/__tests__/plateNotesList.test.ts
 * @description Nota de placa en `kura_list_plates` sin interfaz: aparece como `description` solo en la placa que la
 * tiene (sin nota, el campo no existe y el resto de la respuesta no cambia) y se conserva al renombrar, cambiar la
 * cama, mover piezas, crear y borrar otras placas. El modo sin interfaz no edita notas (solo lectura).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { createKuraMcpServer } from '../index.js';

const TOKEN = 'n'.repeat(16) + '0123456789abcdef';
const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()?.();
});

async function setup() {
  const exportDir = await mkdtemp(join(tmpdir(), 'kura3d-plate-notes-'));
  const { server, bridge, headless } = createKuraMcpServer({ bridgePort: 0, authToken: TOKEN, exportDir });
  const client = new Client({ name: 'kura3d-plate-notes-test', version: '1.0.0' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  cleanup.push(async () => {
    await client.close();
    await server.close();
    await bridge.close();
    await rm(exportDir, { recursive: true, force: true });
  });
  const ok = async (name: string, args: Record<string, unknown> = {}): Promise<any> => {
    const res = await client.callTool({ name, arguments: args });
    const text = (res.content as Array<{ text?: string }>)[0]?.text ?? '';
    expect(res.isError, `${name}: ${text}`).not.toBe(true);
    return JSON.parse(text);
  };
  return { headless, ok, client };
}

const NOTE = 'PETG negro\n<0,2 mm> & 文 🙂';

describe('MCP sin interfaz: nota de placa en kura_list_plates', () => {
  it('entrega description solo cuando la placa tiene nota; el resto de la respuesta no cambia', async () => {
    const { headless, ok } = await setup();
    await headless.createPrimitive({ primitiveType: 'box', params: { width: 20, height: 20, depth: 20 } });
    await ok('kura_create_plate', { name: 'Heads' });
    const before = await ok('kura_list_plates');
    expect(before.plates.every((p: object) => !('description' in p))).toBe(true);

    // Sin interfaz no hay herramienta para escribirla: se carga como la traería la escena.
    headless.plates.plates = headless.plates.plates.map((p, i) => (i === 0 ? { ...p, description: NOTE } : p));
    const after = await ok('kura_list_plates');
    expect(after.plates[0].description).toBe(NOTE);
    expect('description' in after.plates[1]).toBe(false);
    const { description: _note, ...rest } = after.plates[0];
    expect({ ...after, plates: [rest, after.plates[1]] }).toEqual(before);
  });

  it('la nota se conserva al operar placas', async () => {
    const { headless, ok } = await setup();
    const a = await headless.createPrimitive({ primitiveType: 'box', params: { width: 20, height: 20, depth: 20 } });
    const p2 = (await ok('kura_create_plate', { name: 'B' })).plate.id;
    const p3 = (await ok('kura_create_plate', { name: 'C' })).plate.id;
    headless.plates.plates = headless.plates.plates.map((p) => (p.id === p2 ? { ...p, description: NOTE } : p));
    const noteOf = async () => (await ok('kura_list_plates')).plates.find((p: { id: string }) => p.id === p2)?.description;

    await ok('kura_rename_plate', { plateId: p2, name: 'Bases' });
    expect(await noteOf()).toBe(NOTE);
    await ok('kura_set_plate_bed', { plateId: p2, widthMm: 180, depthMm: 180, heightMm: 180 });
    expect(await noteOf()).toBe(NOTE);
    await ok('kura_move_to_plate', { ids: [a.id], plateId: p2 });
    expect(await noteOf()).toBe(NOTE);
    await ok('kura_set_active_plate', { plateId: p2 });
    await ok('kura_delete_plate', { plateId: p3 });
    await ok('kura_create_plate', {});
    expect(await noteOf()).toBe(NOTE);
    await ok('kura_set_layout', { layout: 'assembly' });
    await ok('kura_set_layout', { layout: 'print' });
    expect(await noteOf()).toBe(NOTE);
  });

  it('la descripción de la herramienta menciona la nota y no hay herramienta para editarla', async () => {
    const { client } = await setup();
    const { tools } = await client.listTools();
    const list = tools.find((t) => t.name === 'kura_list_plates')!;
    expect(list.description).toMatch(/description/);
    expect(tools.some((t) => /plate_(note|description|details)/.test(t.name))).toBe(false);
  });
});
