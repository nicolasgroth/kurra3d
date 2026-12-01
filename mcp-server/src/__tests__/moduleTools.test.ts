/**
 * @file mcp-server/src/__tests__/moduleTools.test.ts
 * @description Herramientas MCP de los módulos: sin la app valen los `defaultEnabled` (estables activos,
 * experimentales apagados) y `KURA_MODULES` los cambia; con la app conectada manda la lista que envía la app, y la
 * herramienta sale y vuelve a la lista sin reiniciar (con aviso `list_changed`). Llamar una herramienta de un módulo
 * apagado da `module-disabled` (la compuerta va en el transporte); sin la app, `kura_set_section_view` responde un
 * error claro; otra app que reemplaza a la conectada no hereda su lista. Paridad entre los manifiestos y los
 * registradores del servidor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createKuraMcpServer } from '../index.js';
import { MODULE_TOOL_REGISTRARS } from '../modules/index.js';
import { ModuleStateChannel, parseModulesEnv } from '../modules/moduleState.js';
import { MODULES } from '../../../src/core/modules/registry';
import { defaultDisabledModules } from '../../../src/core/modules/moduleQueries';
import { moduleParityProblems } from '../../../src/core/modules/moduleParity';
import type { ModuleManifest } from '../../../src/core/modules/moduleTypes';
import type { KuraCommandRequest } from '../types.js';

const TOKEN = 'kura-test-token-0123456789abcdef';
const TOOL = 'kura_set_section_view';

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
const text = (res: Awaited<ReturnType<Client['callTool']>>) => (res.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');

/** UI simulada conectada al puente: responde a cada comando y puede enviar mensajes de control. */
async function fakeUi(bridge: Awaited<ReturnType<typeof session>>['bridge']) {
  await bridge.start();
  const ws = new WebSocket(`ws://127.0.0.1:${bridge.getPort()}/?token=${TOKEN}`, { headers: { origin: 'http://localhost:5173' } });
  cleanup.push(() => ws.close());
  const requests: KuraCommandRequest[] = [];
  const hello = new Promise<void>((resolve) => {
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.type === 'hello') resolve();
      if ('type' in msg) return;
      requests.push(msg);
      ws.send(JSON.stringify({ id: msg.id, ok: true, result: { enabled: msg.params.enabled ?? false, heightMm: msg.params.heightMm ?? 25 } }));
    });
  });
  await hello;
  return { ws, requests, sendModules: (disabled: string[]) => ws.send(JSON.stringify({ type: 'modules', disabled })) };
}

const until = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 50; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('no se cumplió a tiempo');
};

describe('estado de los módulos sin la app (criterio 10)', () => {
  it('sin KURA_MODULES: estables activos y experimentales apagados', () => {
    expect(parseModulesEnv(undefined).disabled).toEqual(defaultDisabledModules());
    expect(new ModuleStateChannel(undefined).disabled().has('kura.section-view')).toBe(false);
    for (const m of MODULES as readonly ModuleManifest[]) {
      expect(new ModuleStateChannel(undefined).disabled().has(m.id), m.id).toBe(m.status === 'experimental');
    }
  });

  it('KURA_MODULES apaga o enciende por id e ignora entradas inválidas o de módulos desconocidos', () => {
    expect(parseModulesEnv('kura.section-view=off').disabled).toContain('kura.section-view');
    expect(parseModulesEnv('kura.section-view=off, kura.section-view=on').disabled).not.toContain('kura.section-view');
    const bad = parseModulesEnv('kura.nope=off,kura.section-view,=on,kura.section-view=quizas,../x=off');
    expect(bad.disabled).toEqual(defaultDisabledModules());
    expect(bad.ignored).toHaveLength(5);
  });

  it('lista la herramienta del módulo estable y, sin la app, responde un error claro', async () => {
    const { client } = await session();
    expect(await names(client)).toContain(TOOL);
    const res = await client.callTool({ name: TOOL, arguments: { enabled: true } });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/not supported in headless.*Kurra Studio UI/);
  });

  it('con el módulo apagado por entorno no se lista y llamarla da module-disabled', async () => {
    const { client } = await session({ modules: 'kura.section-view=off' });
    expect(await names(client)).not.toContain(TOOL);
    const res = await client.callTool({ name: TOOL, arguments: { enabled: true } });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain('[module-disabled]');
    // Mismos parámetros que el bus (`moduleId` y el nombre), y el texto dice que lo apagó el servidor.
    expect(text(res)).toContain('{"code":"module-disabled","params":{"module":"Section view","moduleId":"kura.section-view"}}');
    expect(text(res)).toContain('KURA_MODULES');
    expect(text(res)).not.toContain('Settings › Modules');
    // Las demás herramientas siguen respondiendo.
    const state = await client.callTool({ name: 'kura_get_scene_state', arguments: {} });
    expect(state.isError).toBeFalsy();
  });
});

describe('con la app conectada manda su lista (criterio 5)', () => {
  it('apagar en la app saca la herramienta de la lista y encender la devuelve, sin reiniciar y con aviso', async () => {
    const { client, bridge } = await session();
    let changes = 0;
    client.setNotificationHandler(ToolListChangedNotificationSchema, () => { changes++; });
    const ui = await fakeUi(bridge);

    const on = await client.callTool({ name: TOOL, arguments: { enabled: true, heightMm: 12.5 } });
    expect(on.isError).toBeFalsy();
    expect(ui.requests.map((r) => [r.command, r.params])).toEqual([['set_section_view', { enabled: true, heightMm: 12.5 }]]);

    ui.sendModules(['kura.section-view']);
    await until(async () => !(await names(client)).includes(TOOL));
    const off = await client.callTool({ name: TOOL, arguments: { enabled: false } });
    expect(text(off)).toContain('[module-disabled]');
    // Lo apagó la app: el texto lleva a Ajustes › Módulos.
    expect(text(off)).toContain('Settings › Modules');
    expect(ui.requests).toHaveLength(1);

    ui.sendModules([]);
    await until(async () => (await names(client)).includes(TOOL));
    expect(changes).toBeGreaterThanOrEqual(2);
  });

  it('al desconectarse la app vuelven a valer los del entorno', async () => {
    const { client, bridge } = await session();
    const ui = await fakeUi(bridge);
    ui.sendModules(['kura.section-view']);
    await until(async () => !(await names(client)).includes(TOOL));
    ui.ws.close();
    await until(async () => (await names(client)).includes(TOOL));
  });

  it('si otra app reemplaza a la conectada, no hereda su lista de apagados', async () => {
    const { client, bridge } = await session();
    const first = await fakeUi(bridge);
    first.sendModules(['kura.section-view']);
    await until(async () => !(await names(client)).includes(TOOL));
    await fakeUi(bridge);
    await until(async () => (await names(client)).includes(TOOL));
    expect(bridge.modules.source()).toBe('server');
  });

  it('ignora ids desconocidos y mensajes mal formados', async () => {
    const { client, bridge } = await session();
    const ui = await fakeUi(bridge);
    ui.sendModules(['kura.inventado']);
    ui.ws.send(JSON.stringify({ type: 'modules', disabled: 'kura.section-view' }));
    await new Promise((r) => setTimeout(r, 60));
    expect(await names(client)).toContain(TOOL);
  });
});

describe('compuerta en el transporte (API pública del SDK)', () => {
  it('el servidor declara tools con listChanged y la herramienta de vista no es destructiva', async () => {
    const { client } = await session();
    expect(client.getServerCapabilities()?.tools?.listChanged).toBe(true);
    const tool = (await client.listTools()).tools.find((t) => t.name === TOOL)!;
    expect(tool.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    const other = (await client.listTools()).tools.find((t) => t.name === 'kura_delete_object')!;
    expect(other.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  });

  it('sin la compuerta, el SDK respondería un error genérico: la prueba lo detecta si el SDK cambia', async () => {
    // Llamada directa al manejador del SDK por un transporte sin envolver (como si la compuerta faltara).
    const { server, bridge } = createKuraMcpServer({ bridgePort: 0, authToken: TOKEN, modules: 'kura.section-view=off' });
    const client = new Client({ name: 'qa', version: '1' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([McpServer.prototype.connect.call(server, a), client.connect(b)]);
    cleanup.push(async () => { await client.close(); await server.close(); await bridge.close(); });
    const res = await client.callTool({ name: TOOL, arguments: { enabled: true } });
    expect(res.isError).toBe(true);
    expect(text(res)).not.toContain('module-disabled');
    expect(text(res)).toMatch(/disabled/);
  });
});

describe('paridad de herramientas de módulos (criterio 8)', () => {
  const bound = (registrars: Record<string, (server: { registerTool: (name: string) => unknown }) => Record<string, unknown>>) =>
    Object.fromEntries(Object.entries(registrars).map(([id, register]) => {
      const seen: string[] = [];
      register({ registerTool: (name: string) => { seen.push(name); return {}; } });
      return [id, seen];
    }));

  it('cada herramienta declarada se registra en el servidor y no hay registros sin declarar', () => {
    const tools = bound(MODULE_TOOL_REGISTRARS as never);
    expect(moduleParityProblems(MODULES as readonly ModuleManifest[], { tools })).toEqual([]);
  });

  it('falla si un manifiesto declara una herramienta sin registro, o si se registra una sin declarar', () => {
    const fake: ModuleManifest = {
      id: 'test.fake', name: 'rediseno.view.xray', description: 'modules.sectionView.description', version: '1.0.0',
      status: 'stable', defaultEnabled: true,
      contributes: { commands: [{ name: 'fake_cmd', access: 'read', sceneWrite: false }], mcpTools: [{ name: 'kura_fake', command: 'fake_cmd' }] },
    };
    expect(moduleParityProblems([fake], { tools: { 'test.fake': [] } })).toEqual(['test.fake: tools «kura_fake» declarado sin enlace']);
    expect(moduleParityProblems([fake], { tools: { 'test.fake': ['kura_fake', 'kura_extra'] } })).toEqual([
      'test.fake: tools «kura_extra» enlazado sin declarar en el manifiesto',
    ]);
  });
});
