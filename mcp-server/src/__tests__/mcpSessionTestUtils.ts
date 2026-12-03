/**
 * @file mcp-server/src/__tests__/mcpSessionTestUtils.ts
 * @description Ayudas compartidas por las pruebas de herramientas MCP de módulos: una sesión cliente–servidor en
 * memoria (con su puente y su escena sin app, cerrados al terminar cada prueba), los nombres de las herramientas
 * listadas y el texto de una respuesta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach } from 'vitest';
import { createKuraMcpServer } from '../index.js';

export const TEST_TOKEN = 'kura-test-token-0123456789abcdef';

const cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()?.();
});

/** Registra algo que cerrar al terminar la prueba. */
export const onCleanup = (fn: () => Promise<void> | void) => void cleanup.push(fn);

/** Servidor MCP con su puente (token de prueba) conectado a un cliente en memoria. */
export async function session(options: Parameters<typeof createKuraMcpServer>[0] = {}) {
  const { server, bridge, headless } = createKuraMcpServer({ bridgePort: 0, authToken: TEST_TOKEN, ...options });
  const client = new Client({ name: 'qa', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  onCleanup(async () => { await client.close(); await server.close(); await bridge.close(); });
  return { client, bridge, headless };
}

export const names = async (client: Client) => (await client.listTools()).tools.map((t) => t.name);

export const text = (res: Awaited<ReturnType<Client['callTool']>>) =>
  (res.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');
