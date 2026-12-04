/**
 * @file mcp-server/src/modules/moduleGateTransport.ts
 * @description Compuerta de módulos apagados sobre el transporte MCP (interfaz pública `Transport` del SDK): envuelve
 * el transporte que recibe `McpServer.connect` y, si llega un `tools/call` de una herramienta cuyo módulo está
 * apagado, responde ella misma con el resultado `module-disabled` sin pasarlo al SDK (que daría un error genérico de
 * herramienta deshabilitada). Todo lo demás pasa intacto en los dos sentidos. `ModuleGatedMcpServer` la pone en cada
 * `connect`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Transport, TransportSendOptions } from '@modelcontextprotocol/sdk/shared/transport.js';
import type { CallToolResult, JSONRPCMessage, MessageExtraInfo } from '@modelcontextprotocol/sdk/types.js';

/** Resultado con el que responder a una llamada a `tool` con `args`, o `undefined` si debe seguir al servidor. */
export type ToolCallGate = (tool: string, args?: unknown) => CallToolResult | undefined;

/** Nombre de la herramienta si el mensaje es una petición `tools/call` (con id). */
function calledTool(message: JSONRPCMessage): { id: string | number; name: string; args?: unknown } | undefined {
  const m = message as { method?: unknown; id?: unknown; params?: { name?: unknown; arguments?: unknown } };
  if (m.method !== 'tools/call' || (typeof m.id !== 'string' && typeof m.id !== 'number')) return undefined;
  return typeof m.params?.name === 'string' ? { id: m.id, name: m.params.name, args: m.params.arguments } : undefined;
}

export class ModuleGateTransport implements Transport {
  onclose?: () => void;
  onerror?: (error: Error) => void;
  onmessage?: <T extends JSONRPCMessage>(message: T, extra?: MessageExtraInfo) => void;

  constructor(
    private readonly inner: Transport,
    private readonly gate: ToolCallGate,
  ) {}

  get sessionId(): string | undefined {
    return this.inner.sessionId;
  }

  setProtocolVersion = (version: string): void => {
    this.inner.setProtocolVersion?.(version);
  };

  start(): Promise<void> {
    this.inner.onclose = () => this.onclose?.();
    this.inner.onerror = (error) => this.onerror?.(error);
    this.inner.onmessage = (message, extra) => {
      const call = calledTool(message);
      const blocked = call ? this.gate(call.name, call.args) : undefined;
      if (call && blocked) {
        void this.inner.send({ jsonrpc: '2.0', id: call.id, result: blocked } as JSONRPCMessage).catch((error) => this.onerror?.(error as Error));
        return;
      }
      this.onmessage?.(message, extra);
    };
    return this.inner.start();
  }

  send(message: JSONRPCMessage, options?: TransportSendOptions): Promise<void> {
    return this.inner.send(message, options);
  }

  close(): Promise<void> {
    return this.inner.close();
  }
}

type McpServerArgs = ConstructorParameters<typeof McpServer>;

/**
 * `McpServer` cuyos transportes pasan por la compuerta de módulos apagados (`connect` es API pública del SDK). Así
 * el SDK conserva su manejo propio de `tools/list` y `tools/call` y declara `capabilities.tools` como siempre.
 */
export class ModuleGatedMcpServer extends McpServer {
  constructor(info: McpServerArgs[0], options: McpServerArgs[1], private readonly toolGate: ToolCallGate) {
    super(info, options);
  }

  override async connect(transport: Transport): Promise<void> {
    return super.connect(new ModuleGateTransport(transport, this.toolGate));
  }
}
