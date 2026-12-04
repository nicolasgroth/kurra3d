/**
 * @file mcp-server/src/__tests__/validateAssemblyTiltedTool.test.ts
 * @description `kura_validate_assembly` en caras inclinadas: además del eje base (`direction`), cada paso trae el
 * vector de entrada real (`vector`, ejes del usuario, unitario): por la normal de la cara si la pieza entra por una
 * unión inclinada con conector, que es por donde arma sin chocar; el `direction` y lo guardado no cambian.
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
  const { server, bridge } = createKuraMcpServer({ bridgePort: 0, modules: 'kura.split-manual=on' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'qa', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  open.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  return async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content as Array<{ text?: string }>).map((c) => c.text ?? '').join('');
    expect(Boolean(r.isError), text).toBe(false);
    return JSON.parse(text);
  };
}

describe('MCP: vector de entrada en caras inclinadas', () => {
  it('45/45: el paso que entra por la cara inclinada trae el vector de la normal (ejes del usuario)', async () => {
    const call = await connect();
    const box = await call('kura_create_primitive', { primitiveType: 'box', params: { width: 200, height: 120, depth: 80 } });
    const BED = { bedWidthMm: 220, bedDepthMm: 220, bedHeightMm: 250 };
    const cuts = [{ axis: 'x', positionMm: 0, tiltDeg: [45, 45] }];
    const dry = await call('kura_split_for_bed', { objectId: box.id, ...BED, connectorType: 'dowel', cuts, dryRun: true, detail: true });
    const n = dry.plan.planes[0].normal as number[];
    expect(n).toBeDefined();
    await call('kura_split_for_bed', { objectId: box.id, ...BED, connectorType: 'dowel', cuts });
    const r = await call('kura_validate_assembly', { groupId: box.id });
    expect(r.ok).toBe(true);
    const step = (r.order as Array<{ step: number; direction: string; vector?: number[] }>).find((s) => s.step === 2)!;
    expect(step.direction).toMatch(/^[+-]x$/);
    expect(step.vector).toBeDefined();
    const dot = step.vector!.reduce((s, v, i) => s + v * n[i], 0);
    expect(Math.abs(Math.abs(dot) - 1)).toBeLessThan(1e-6);
    expect(Math.hypot(...step.vector!)).toBeCloseTo(1, 6);
  }, 120_000);
});
