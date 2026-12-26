/**
 * @file mcp-server/src/__tests__/liveParityTestUtils.ts
 * @description La misma llamada `kura_*` con la app conectada (por el WebSocket real del puente) y sin ella, con la
 * respuesta de cada una en una forma comparable: si es error, su código y su resultado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SceneObject } from '../../../src/types/kura';
import { useKuraStore } from '../../../src/store/useKuraStore';
import { connectApp, onCleanup, session } from './mcpSessionTestUtils.js';

export type Mode = 'con la app' | 'sin la app';
export const MODES: readonly Mode[] = ['con la app', 'sin la app'];

/** Respuesta de una herramienta: el código sale del JSON del error, no de su texto. */
export interface Reply {
  isError: boolean;
  code?: string;
  text: string;
  result: any;
}

export interface Side {
  mode: Mode;
  call(name: string, args?: Record<string, unknown>): Promise<Reply>;
  /** Crea un cubo (mm) en el origen, o donde diga `extra`, y devuelve su id. */
  box(size?: number, extra?: Record<string, unknown>): Promise<string>;
  /** Objetos de la escena de este lado, con su malla: para medir dónde quedaron. */
  objects(): SceneObject[];
  exportDir: string;
}

/** Vacía la escena de la app, en inglés (el idioma de las respuestas sin la app). */
export function resetApp(): void {
  useKuraStore.setState({
    objects: [], groups: [], plates: [], selectedIds: [], past: [], future: [], toasts: [], toastHistory: [],
    engineReady: true, busyOperation: null, language: 'en', layout: 'print',
  });
}

export async function openSide(mode: Mode, options: Parameters<typeof session>[0] = {}): Promise<Side> {
  const exportDir = await mkdtemp(join(tmpdir(), 'kura-parity-'));
  onCleanup(() => rm(exportDir, { recursive: true, force: true }));
  const s = await session({ exportDir, ...options });
  if (mode === 'con la app') {
    resetApp();
    await connectApp(s.bridge);
  }
  const call: Side['call'] = async (name, args = {}) => {
    const res = await s.client.callTool({ name, arguments: args });
    const parts = (res.content as Array<{ text?: string }>).map((c) => c.text ?? '');
    const text = parts.join('\n');
    if (res.isError) return { isError: true, code: parts[1] ? JSON.parse(parts[1]).code : undefined, text, result: null };
    const body = JSON.parse(parts.join(''));
    return { isError: false, text, result: body.mode === 'live-bridge' ? body.result : body };
  };
  const box: Side['box'] = async (size = 20, extra = {}) => {
    const made = await call('kura_create_primitive', {
      primitiveType: 'box', params: { width: size, depth: size, height: size }, placement: 'origin', ...extra,
    });
    return made.result.id as string;
  };
  const objects: Side['objects'] = () => (mode === 'con la app' ? useKuraStore.getState().objects : [...s.headless.readonlyObjects()]);
  return { mode, call, box, objects, exportDir };
}
