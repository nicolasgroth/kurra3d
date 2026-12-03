/**
 * @file src/store/modules/__tests__/moduleBridgeSync.test.ts
 * @description Lado de la app del mensaje `modules` del puente MCP: se envía la lista de apagados al recibir el saludo
 * del servidor y en cada cambio de módulos mientras la sesión está abierta; no se envía antes de abrirla ni después de
 * cerrar el cliente.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { startMcpBridgeClient, useMcpBridgeStatus } from '../../../utils/mcpBridgeClient';
import { defaultDisabledModules } from '../../../core/modules/moduleQueries';
import { setRequestedModule } from '../moduleStore';

const TOKEN = '0123456789abcdef0123456789abcdef';
const config = { enabled: true, port: 17432, requireAuth: true, authToken: TOKEN, readOnly: false };
const executeCommand = vi.fn(async () => ({ id: 'x', ok: true }));
const ID = 'kura.section-view';

/** WebSocket falso: abre cuando se le pide y guarda lo que la app envía. */
class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket | null = null;
  readyState = 0;
  sent: Array<Record<string, unknown>> = [];
  private listeners = new Map<string, (event: unknown) => void>();
  constructor() {
    FakeSocket.last = this;
  }
  addEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.set(type, fn);
  }
  open() {
    this.readyState = 1;
    this.listeners.get('open')?.({});
  }
  receive(message: Record<string, unknown>) {
    this.listeners.get('message')?.({ data: JSON.stringify(message) });
  }
  send(raw: string) {
    if (this.readyState !== 1) throw new Error('enviado sin sesión abierta');
    this.sent.push(JSON.parse(raw));
  }
  close() {
    this.readyState = 3;
  }
  modules() {
    return this.sent.filter((m) => m.type === 'modules');
  }
}

afterEach(() => {
  setRequestedModule(ID, true);
  vi.unstubAllGlobals();
  useMcpBridgeStatus.setState({ phase: 'off', error: null });
});

describe('mensaje modules del puente (app)', () => {
  it('no se envía sin sesión; al saludo y en cada cambio, sí; tras cerrar el cliente, no', () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const stop = startMcpBridgeClient({ config, executeCommand });
    const socket = FakeSocket.last!;

    setRequestedModule(ID, false);
    expect(socket.sent).toEqual([]);

    socket.open();
    expect(socket.modules()).toEqual([]);
    socket.receive({ type: 'hello', protocol: 1, readOnly: false });
    // Además del pedido, van los que nacen apagados (experimentales).
    const off = (...ids: string[]) => ({ type: 'modules', disabled: [...ids, ...defaultDisabledModules()].sort() });
    const sorted = (m: Record<string, unknown> | undefined) => m && { ...m, disabled: [...(m.disabled as string[])].sort() };
    expect(socket.modules().map(sorted)).toEqual([off(ID)]);

    setRequestedModule(ID, true);
    expect(sorted(socket.modules().at(-1))).toEqual(off());
    setRequestedModule(ID, true);
    expect(socket.modules()).toHaveLength(2);

    stop();
    setRequestedModule(ID, false);
    expect(socket.modules()).toHaveLength(2);
  });
});
