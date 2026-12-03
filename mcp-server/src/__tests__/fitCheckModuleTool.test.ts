/**
 * @file mcp-server/src/__tests__/fitCheckModuleTool.test.ts
 * @description `kura_check_fit` como herramienta del módulo `kura.fit-check`: sin la app se lista (estable, encendido
 * por defecto) con su anotación de solo lectura y calcula igual que antes; con el módulo apagado por `KURA_MODULES`
 * no se lista y una llamada directa recibe `module-disabled` con el nombre del módulo, sin afectar a las demás; con la
 * app conectada manda su lista: apagado en la app sale de la lista y encendido vuelve, sin reiniciar el servidor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createKuraMcpServer } from '../index.js';

const TOKEN = 'kura-test-token-0123456789abcdef';
const TOOL = 'kura_check_fit';
const ID = 'kura.fit-check';

const cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()?.();
});

async function session(options: Parameters<typeof createKuraMcpServer>[0] = {}) {
  const { server, bridge } = createKuraMcpServer({ bridgePort: 0, authToken: TOKEN, ...options });
  const client = new Client({ name: 'qa', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  cleanup.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  return { client, bridge };
}

const names = async (client: Client) => (await client.listTools()).tools.map((t) => t.name);
const text = (res: Awaited<ReturnType<Client['callTool']>>) => (res.content as Array<{ text?: string }>).map((c) => c.text ?? '').join('\n');

const until = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 50; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('no se cumplió a tiempo');
};

describe('sin la app', () => {
  it('se lista como de solo lectura y calcula el choque como antes', async () => {
    const { client } = await session();
    const tool = (await client.listTools()).tools.find((t) => t.name === TOOL);
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
    const box = { primitiveType: 'box', params: { width: 10, height: 10, depth: 10 } };
    const a = JSON.parse(text(await client.callTool({ name: 'kura_create_primitive', arguments: { ...box, position: [0, 0, 0] } })));
    const b = JSON.parse(text(await client.callTool({ name: 'kura_create_primitive', arguments: { ...box, position: [8, 0, 0] } })));
    const res = await client.callTool({ name: TOOL, arguments: { objectIds: [a.id, b.id] } });
    expect(res.isError).toBeFalsy();
    expect(JSON.parse(text(res)).pairs[0].interference.volumeMm3).toBeCloseTo(200, 3);
  });

  it('apagado por KURA_MODULES no se lista y llamarla da module-disabled; las demás siguen', async () => {
    const { client } = await session({ modules: `${ID}=off` });
    expect(await names(client)).not.toContain(TOOL);
    expect(await names(client)).toContain('kura_set_section_view');
    const res = await client.callTool({ name: TOOL, arguments: {} });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain(`{"code":"module-disabled","params":{"module":"Check fit","moduleId":"${ID}"}}`);
    expect(text(res)).toContain('KURA_MODULES');
    expect((await client.callTool({ name: 'kura_get_scene_state', arguments: {} })).isError).toBeFalsy();
  });
});

describe('con la app conectada', () => {
  it('apagado en la app sale de la lista y responde module-disabled; encendido vuelve sin reiniciar', async () => {
    const { client, bridge } = await session();
    await bridge.start();
    const ws = new WebSocket(`ws://127.0.0.1:${bridge.getPort()}/?token=${TOKEN}`, { headers: { origin: 'http://localhost:5173' } });
    cleanup.push(() => ws.close());
    const commands: string[] = [];
    await new Promise<void>((resolve) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg.type === 'hello') resolve();
        if (!('type' in msg)) commands.push(msg.command);
      });
    });
    ws.send(JSON.stringify({ type: 'modules', disabled: [ID] }));
    await until(async () => !(await names(client)).includes(TOOL));
    const off = await client.callTool({ name: TOOL, arguments: {} });
    expect(text(off)).toContain('[module-disabled]');
    expect(text(off)).toContain('Settings › Modules');
    expect(commands).toEqual([]);
    ws.send(JSON.stringify({ type: 'modules', disabled: [] }));
    await until(async () => (await names(client)).includes(TOOL));
  });
});
