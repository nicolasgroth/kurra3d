/**
 * @file mcp-server/src/__tests__/splitPreviewWarningsTool.test.ts
 * @description `kura_split_for_bed` con `dryRun`: los avisos del plan también llegan en `warnings` (con su texto),
 * no solo dentro del plan. Caso: plan sobre el tope de celdas de la previa de armado → `SPLIT_PREVIEW_SKIPPED` con el
 * motivo, en el resumen y con `detail`.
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
  return async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content as Array<{ text?: string }>).map((c) => c.text ?? '').join('');
    expect(Boolean(r.isError), text).toBe(false);
    return JSON.parse(text);
  };
}

type Warning = { code: string; params: Record<string, unknown>; message?: string };

describe('MCP: avisos del plan en la previa de dividir', () => {
  it('sobre el tope de celdas: SPLIT_PREVIEW_SKIPPED en warnings, con motivo y texto', async () => {
    const call = await connect();
    const box = await call('kura_create_primitive', { primitiveType: 'box', params: { width: 160, height: 160, depth: 80 } });
    const args = { objectId: box.id, bedWidthMm: 60, bedDepthMm: 60, bedHeightMm: 60, connectorType: 'dowel', dryRun: true };
    for (const detail of [false, true]) {
      const res = await call('kura_split_for_bed', { ...args, detail });
      const w = (res.warnings as Warning[]).find((x) => x.code === 'SPLIT_PREVIEW_SKIPPED');
      expect(w, JSON.stringify(res.warnings)).toBeDefined();
      expect(w!.params.reason).toBe('cells');
      expect(w!.message).toMatch(/not previewed live/);
    }
  }, 120_000);
});
