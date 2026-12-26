/**
 * @file mcp-server/src/toolDispatch.ts
 * @description Piezas comunes a toda herramienta MCP `kura_*`: el contexto que recibe al registrarse
 * (`KuraToolContext`: puente y motor sin interfaz), la política de seguridad (solo lectura y límite de llamadas), el
 * despacho por el puente vivo con caída al motor headless (`dispatchWithFallback`), la mezcla de avisos del motor (en
 * el resultado, o en el sobre al lado de `result` si el resultado es un arreglo) y
 * las respuestas de error tipadas (`failError`). Sin la app, cada herramienta corre bajo la regla de descarte del motor
 * (memoria del WASM agotada: `ENGINE_OUT_OF_MEMORY`, escena restaurada y módulo nuevo en la llamada siguiente).
 * Vive aparte de `tools.ts` para que las herramientas de los módulos (`modules/`) no importen el catálogo que a su vez
 * las registra (sin ciclo de importaciones).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { isEngineError, type EngineWarning } from '../../src/engine/engineErrors';
import { isEngineModuleBroken, runGuardedEngineOperation, takeImplicitWeldWarning } from '../../src/engine/manifoldKernel';
import { localizeEngineErrorForUser, userErrorParams } from '../../src/core/scene/userEngineMessages';
import { CommandError } from '../../src/core/bus/commandErrors';
import { READ_COMMANDS, isReadCommand } from '../../src/core/commands/commandPolicy';
import { t } from '../../src/i18n/index';
import type { KuraBridgeServer } from './bridge.js';
import type { KuraHeadlessEngine } from './headlessEngine.js';
import { HeadlessCommandError } from './headlessSupport.js';
import { userWarnings } from './headlessUserAxes.js';
import type { KuraCommandName, KuraCommandResponse } from './types.js';

/** Dependencias inyectadas al registrar herramientas y recursos MCP. */
export interface KuraToolContext {
  bridge: KuraBridgeServer;
  headless: KuraHeadlessEngine;
}

/** Formatea una respuesta JSON legible como bloque de texto estándar MCP. */
export function okJson(payload: unknown): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
  };
}

/** Formatea una respuesta de error MCP marcando `isError: true`. */
export function failText(message: string): CallToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  };
}

/**
 * Valida las políticas de seguridad activas (modo Solo Lectura y Rate Limiting)
 * antes de despachar cualquier herramienta tanto en modo Live Bridge como Headless.
 */
export function enforceSecurityPolicy(ctx: KuraToolContext, command: KuraCommandName): void {
  if (ctx.bridge.isReadOnly() && !isReadCommand(command)) {
    throw new HeadlessCommandError(
      'read-only',
      `Operation denied: Kurra Studio MCP is in Read-only mode. Only inspection commands are allowed (${READ_COMMANDS.join(', ')}).`
    );
  }
  ctx.bridge.consumeRateLimit();
}

/**
 * Ejecuta un comando priorizando el puente WebSocket vivo de Kurra Studio y cayendo
 * automáticamente al motor Headless cuando la interfaz gráfica no está conectada.
 */
export async function dispatchWithFallback(
  ctx: KuraToolContext,
  command: KuraCommandName,
  params: Record<string, unknown>,
  headlessHandler: () => Promise<unknown> | unknown,
  /** Da forma al resultado (p. ej. un resumen) igual en el puente vivo y en headless. */
  shape: (result: unknown) => unknown = (result) => result
): Promise<CallToolResult> {
  try {
    enforceSecurityPolicy(ctx, command);

    if (ctx.bridge.isConnected()) {
      const response = await ctx.bridge.sendCommand(command, params, undefined, {
        skipRateLimit: true,
      });
      if (!response.ok) {
        return failResponse(response, `The command '${command}' failed in the Kurra Studio UI.`);
      }
      const { warnings } = response;
      const raw = response.result ?? { ok: true };
      // Un resultado en arreglo (p. ej. las piezas de `split_disconnected`) no cambia de forma: los avisos van en el
      // sobre, al lado de `result`.
      if (Array.isArray(raw) && warnings && warnings.length > 0) {
        return okJson({ mode: 'live-bridge', command, result: shape(raw), warnings });
      }
      return okJson({ mode: 'live-bridge', command, result: shape(mergeWarnings(raw, warnings)) });
    }

    // Cola FIFO: dos llamadas concurrentes no se intercalan sobre la escena headless.
    const result = await ctx.headless.queue.run(async () => {
      ctx.headless.takeWarnings();
      takeImplicitWeldWarning();
      // Con placas, lo nuevo y lo movido siguen a su placa como en la app (`headlessPlates.sync`).
      const plates = ctx.headless.plates.snapshot();
      const value = await runHeadlessGuarded(ctx, headlessHandler);
      ctx.headless.plates.sync(plates);
      const weld = takeImplicitWeldWarning();
      return withEngineWarnings(value, [...ctx.headless.takeWarnings(), ...(weld ? [weld] : [])]);
    });
    return okJson(shape(result));
  } catch (err) {
    return failError(err);
  }
}

/**
 * Ejecuta el manejador sin interfaz bajo la regla de descarte del motor (`runGuardedEngineOperation`): si la memoria del
 * WASM no pudo crecer (`ENGINE_OUT_OF_MEMORY`) o hubo un error fatal del WASM, el módulo se descarta (la llamada
 * siguiente usa uno nuevo) y la escena vuelve a la instantánea previa, aunque el manejador haya alcanzado a aplicar algo.
 */
async function runHeadlessGuarded(ctx: KuraToolContext, handler: () => Promise<unknown> | unknown): Promise<unknown> {
  const restore = ctx.headless.checkpoint();
  try {
    return await runGuardedEngineOperation(handler);
  } catch (err) {
    if (isEngineModuleBroken(err)) restore();
    throw err;
  }
}

/**
 * Agrega a la respuesta los avisos del motor que dejó la operación (sin repetir los que la respuesta ya
 * trae). Ninguna herramienta sin interfaz los pierde aunque su método no los devuelva.
 */
export function withEngineWarnings(value: unknown, pending: readonly EngineWarning[]): unknown {
  return pending.length === 0 ? value : mergeWarnings(value, userWarnings(pending));
}

/** Agrega avisos ya en forma de usuario (`code`, `params`, `message`) sin duplicar los presentes. */
export function mergeWarnings(value: unknown, extra: ReadonlyArray<{ code: string; params?: unknown; message: string }> | undefined): unknown {
  if (!extra || extra.length === 0 || value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const current = (value as { warnings?: unknown }).warnings;
  const existing: Array<{ code: string; params?: unknown }> = Array.isArray(current) ? current : [];
  const key = (w: { code: string; params?: unknown }) => `${w.code}|${JSON.stringify(w.params ?? {})}`;
  const seen = new Set(existing.map(key));
  const added = extra.filter((w) => !seen.has(key(w)));
  if (added.length === 0) return value;
  return { ...value, warnings: [...existing, ...added] };
}

/** Fallo informado por la app: su código y su mensaje, o `fallback` si no trae uno. */
export function failResponse(response: Pick<KuraCommandResponse, 'error' | 'errorCode'>, fallback: string): CallToolResult {
  const message = response.error?.trim() || fallback;
  return response.errorCode ? failCoded(response.errorCode, message, {}) : failText(message);
}

/** Error MCP con código estable (mismo formato en headless y en el puente vivo). */
export function failCoded(code: string, message: string, params: Record<string, unknown>): CallToolResult {
  return {
    isError: true,
    content: [
      { type: 'text', text: `[${code}] ${message}` },
      { type: 'text', text: JSON.stringify({ code, params }) },
    ],
  };
}

/**
 * Error MCP con código y causa: un `EngineError` del motor headless se devuelve como
 * `[CÓDIGO] mensaje` (en inglés, ejes del usuario) más un bloque JSON `{ code, params }` (p. ej.
 * `MESH_INVALID` con `cause: "Non-finite vertex"` o `MESH_EMPTY`), en vez de solo el texto.
 */
export function failError(err: unknown): CallToolResult {
  if (isEngineError(err)) {
    // Mismo texto que la app, en inglés y con los ejes del usuario (Z = altura).
    return failCoded(err.code, localizeEngineErrorForUser('en', err), userErrorParams(err.code, err.params));
  }
  if (err instanceof HeadlessCommandError) {
    return failCoded(err.code, err.message, err.params);
  }
  // Esquemas compartidos con el bus (p. ej. `addon-blocked`): mismo código, mensaje en inglés.
  if (err instanceof CommandError) {
    return failCoded(err.code, t('en', err.key, err.params), err.params);
  }
  // Todo fallo lleva código: lo que no previó nadie (el disco, el puente) es `failed`.
  return failCoded('failed', err instanceof Error ? err.message : String(err), {});
}

