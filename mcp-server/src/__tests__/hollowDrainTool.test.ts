/**
 * @file mcp-server/src/__tests__/hollowDrainTool.test.ts
 * @description `kura_hollow_object` sin la app: si el orificio de drenaje cortaría una parte maciza (un tallo), la pieza
 * queda entera y la respuesta trae el aviso; en una caja el orificio se hace y no hay aviso.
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
  const created = createKuraMcpServer({ bridgePort: 0 });
  const { server, bridge } = created;
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'qa', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  open.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  const raw = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    return { isError: Boolean(r.isError), text: (r.content as Array<{ text?: string }>).map((c) => c.text ?? '').join('') };
  };
  const call = async (name: string, args: Record<string, unknown>) => {
    const { isError, text } = await raw(name, args);
    expect(isError, text).toBe(false);
    return JSON.parse(text);
  };
  return { raw, call, created };
}

const hollow = { wallThickness: 2, drainHole: true, drainHoleRadius: 4 };

describe('MCP sin la app: orificio de drenaje', () => {
  it('hongo de sombrero angosto: el tallo no se pierde y el aviso llega en la respuesta', async () => {
    const { call, created } = await connect();
    const top = await call('kura_create_primitive', { primitiveType: 'cone', params: { radiusBottom: 2, radiusTop: 20, height: 20, segments: 96 }, position: [0, 0, 25] });
    const stem = await call('kura_create_primitive', { primitiveType: 'cylinder', params: { radius: 2, height: 25.5, segments: 48 }, position: [0, 0, 0] });
    const { resultId } = await call('kura_boolean_operation', { targetId: top.id, toolIds: [stem.id], operation: 'union' });
    const before = created.headless.getObject(resultId).stats.dimensionsMm;
    const res = await call('kura_hollow_object', { objectId: resultId, ...hollow });
    expect(JSON.stringify(res.warnings)).toContain('HOLLOW_DRAIN_SKIPPED');
    const after = created.headless.getObject(resultId).stats.dimensionsMm;
    after.forEach((d: number, i: number) => expect(d).toBeCloseTo(before[i], 1));
  });

  it('caja: con orificio y sin aviso', async () => {
    const { call } = await connect();
    const box = await call('kura_create_primitive', { primitiveType: 'box', params: { width: 30, height: 30, depth: 30 } });
    const res = await call('kura_hollow_object', { objectId: box.id, ...hollow });
    expect(JSON.stringify(res.warnings ?? [])).not.toContain('HOLLOW_DRAIN');
  });
});
