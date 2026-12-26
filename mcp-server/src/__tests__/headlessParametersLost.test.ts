/**
 * @file mcp-server/src/__tests__/headlessParametersLost.test.ts
 * @description El modo sin app conserva los parámetros de primitivas, textos y roscas: toda herramienta que deja una pieza
 * sin edición por parámetros responde con el aviso `PARAMETERS_LOST` (cuántas, nombres e ids), igual que con la app
 * abierta. En la resta solo cuenta la base. Una operación que no los quita no lo trae.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { createKuraMcpServer } from '../index.js';

const open: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (open.length) await open.pop()?.();
});

async function connect() {
  const { server, bridge } = createKuraMcpServer({ bridgePort: 0 });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'qa', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  open.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  return async (name: string, args: Record<string, unknown>, rejectedWith?: string) => {
    const r = await client.callTool({ name, arguments: args });
    const parts = (r.content as Array<{ text?: string }>).map((c) => c.text ?? '');
    expect(Boolean(r.isError), parts.join('\n')).toBe(rejectedWith !== undefined);
    if (rejectedWith !== undefined) expect(JSON.parse(parts[1])).toMatchObject({ code: rejectedWith });
    return JSON.parse(rejectedWith === undefined ? parts.join('') : parts[1]);
  };
}

type Warnings = { warnings?: Array<{ code: string; params: Record<string, unknown>; message: string }> };
const lost = (r: Warnings) => r.warnings?.filter((w) => w.code === 'PARAMETERS_LOST') ?? [];
const box = (call: Awaited<ReturnType<typeof connect>>, name: string, position: number[]) =>
  call('kura_create_primitive', { primitiveType: 'box', params: { width: 20, height: 20, depth: 20 }, name, position });

describe('MCP sin interfaz: PARAMETERS_LOST', () => {
  it('unir nombra todas las piezas; restar, solo la base', async () => {
    const call = await connect();
    const a = await box(call, 'A', [0, 0, 0]), b = await box(call, 'B', [10, 0, 0]);
    const union = await call('kura_boolean_operation', { operation: 'union', targetId: a.id, toolIds: [b.id] });
    expect(lost(union)).toEqual([{
      code: 'PARAMETERS_LOST', params: { count: 2, names: 'A, B', ids: `${a.id}, ${b.id}` },
      message: '2 parts are no longer editable by parameters: A, B.',
    }]);
    const c = await box(call, 'C', [100, 0, 0]), d = await box(call, 'D', [110, 0, 0]);
    expect(lost(await call('kura_boolean_operation', { operation: 'subtract', targetId: c.id, toolIds: [d.id] }))[0].params).toEqual({ count: 1, names: 'C', ids: c.id });
  });

  it('ahuecar y espejar lo traen una vez; repetir sobre la pieza ya modificada, no', async () => {
    const call = await connect();
    const a = await box(call, 'A', [0, 0, 0]);
    expect(lost(await call('kura_hollow_object', { objectId: a.id, wallThickness: 2 }))).toHaveLength(1);
    expect(lost(await call('kura_mirror_object', { objectId: a.id, axis: 'x' }))).toHaveLength(0);
  });

  it('mover y la envolvente no lo traen', async () => {
    const call = await connect();
    const a = await box(call, 'A', [0, 0, 0]);
    expect(lost(await call('kura_transform_object', { objectId: a.id, position: [5, 0, 0] }))).toHaveLength(0);
    expect(lost(await call('kura_convex_hull', { objectIds: [a.id] }))).toHaveLength(0);
  });
});

describe('MCP sin interfaz: la resta solo gasta lo que corta', () => {
  it('un cilindro en el hueco de un tubo no cambia nada; con otra herramienta que sí corta, queda en la escena', async () => {
    const call = await connect();
    const make = (primitiveType: string, params: Record<string, number>, position: number[]) => call('kura_create_primitive', { primitiveType, params, position });
    const tube = await make('tube', { outerRadius: 15, innerRadius: 10, height: 30 }, [0, 0, 0]);
    const plug = await make('cylinder', { radius: 5.5, height: 40 }, [0, 0, 0]);
    await call('kura_boolean_operation', { operation: 'subtract', targetId: tube.id, toolIds: [plug.id] }, 'BOOLEAN_NO_EFFECT');
    expect((await call('kura_get_scene_state', {})).objects.map((o: { id: string }) => o.id)).toEqual([tube.id, plug.id]);
    const cutter = await make('box', { width: 6, height: 6, depth: 6 }, [12, 0, 5]);
    const cut = await call('kura_boolean_operation', { operation: 'subtract', targetId: tube.id, toolIds: [plug.id, cutter.id] });
    expect(cut.consumedIds).toEqual([tube.id, cutter.id]);
  });
});
