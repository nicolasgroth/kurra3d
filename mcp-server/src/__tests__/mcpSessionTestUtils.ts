/**
 * @file mcp-server/src/__tests__/mcpSessionTestUtils.ts
 * @description Ayudas compartidas por las pruebas de herramientas MCP de módulos: una sesión cliente–servidor en
 * memoria (con su puente y su escena sin app, cerrados al terminar cada prueba), la app conectada a ese puente por su
 * WebSocket real (`connectApp`), los nombres de las herramientas listadas y el texto de una respuesta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach } from 'vitest';
import { useKuraStore } from '../../../src/store/useKuraStore';
import { startMcpBridgeClient } from '../../../src/utils/mcpBridgeClient';
import type { McpConfig } from '../../../src/types/kura';
import type { KuraBridgeServer } from '../bridge.js';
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

/**
 * Conecta la app al puente como en la realidad: su cliente (`startMcpBridgeClient`) y su Command Bus, por el WebSocket en
 * loopback con token. Nada se simula: lo que el servidor valide o descarte se ve en la respuesta.
 */
export async function connectApp(bridge: KuraBridgeServer): Promise<void> {
  if (!(await bridge.start())) throw new Error(`El puente no arrancó: ${bridge.getStartupError()}`);
  await new Promise<void>((resolve) => {
    onCleanup(startMcpBridgeClient({
      config: { enabled: true, port: bridge.getPort(), authToken: TEST_TOKEN, readOnly: false } as McpConfig,
      executeCommand: useKuraStore.getState().executeCommand,
      onStatusChange: (connected) => connected && resolve(),
    }));
  });
}

export const names = async (client: Client) => (await client.listTools()).tools.map((t) => t.name);

export const text = (res: Awaited<ReturnType<Client['callTool']>>) =>
  (res.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');
