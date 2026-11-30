/**
 * @file mcp-server/src/modules/index.ts
 * @description Herramientas MCP de los módulos de Kurra Studio. Registra las de cada módulo y las habilita o
 * deshabilita según qué módulos están apagados (`ModuleStateChannel` del puente): una herramienta deshabilitada no se
 * lista y el SDK avisa el cambio de lista (`notifications/tools/list_changed`), sin reiniciar el servidor. El SDK
 * responde a una herramienta deshabilitada con un error genérico; para que el cliente reciba `module-disabled`, la
 * llamada pasa antes por una compuerta que se instala sobre el manejador de `tools/call` (API pública
 * `setRequestHandler` del servidor). El SDK instala ese manejador con la primera herramienta, o al crearse si se
 * declara `capabilities.tools`; por eso el servidor no lo declara (lo registra el SDK) y la compuerta va primero.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolRequestSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { moduleOfTool } from '../../../src/core/modules/moduleQueries';
import type { KuraModuleId } from '../../../src/core/modules/registry';
import type { ModuleManifest } from '../../../src/core/modules/moduleTypes';
import { t } from '../../../src/i18n/index';
import type { KuraToolContext } from '../tools.js';
import { registerSectionViewTools } from './sectionViewTools.js';

type Registrar = (server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext) => Record<string, RegisteredTool>;

/** Quién registra las herramientas de cada módulo (la prueba de paridad lo compara con los manifiestos). */
export const MODULE_TOOL_REGISTRARS: Readonly<Record<KuraModuleId, Registrar>> = {
  'kura.section-view': registerSectionViewTools,
};

/** Respuesta MCP de una herramienta cuyo módulo está apagado (mismo código que el bus). */
export function moduleDisabledResult(owner: ModuleManifest): CallToolResult {
  const message = t('en', 'bus.error.moduleDisabled', { module: t('en', owner.name) });
  return {
    isError: true,
    content: [
      { type: 'text', text: `[module-disabled] ${message}` },
      { type: 'text', text: JSON.stringify({ code: 'module-disabled', params: { module: owner.id } }) },
    ],
  };
}

const isCallToolSchema = (schema: unknown) =>
  schema === CallToolRequestSchema || (schema as { shape?: { method?: { value?: unknown } } })?.shape?.method?.value === 'tools/call';

/**
 * Antepone al manejador de `tools/call` del SDK la comprobación del módulo dueño. Debe llamarse antes del primer
 * `registerTool` (el SDK instala su manejador en ese momento).
 */
export function installModuleCallGate(mcpServer: McpServer, ctx: KuraToolContext): void {
  const inner = mcpServer.server as unknown as {
    setRequestHandler: (schema: unknown, handler: (request: unknown, extra: unknown) => unknown) => void;
    assertCanSetRequestHandler: (method: string) => void;
  };
  // Si el SDK ya instaló su manejador (p. ej. `capabilities.tools` declarado al crear el servidor), la compuerta no
  // quedaría delante: se falla al arrancar en vez de responder en silencio un error genérico.
  inner.assertCanSetRequestHandler('tools/call');
  const original = inner.setRequestHandler.bind(inner);
  inner.setRequestHandler = (schema, handler) => {
    if (!isCallToolSchema(schema)) return original(schema, handler);
    return original(schema, (request, extra) => {
      const name = (request as { params?: { name?: unknown } }).params?.name;
      const owner = typeof name === 'string' ? moduleOfTool(name) : undefined;
      if (owner && ctx.bridge.modules.disabled().has(owner.id)) return moduleDisabledResult(owner);
      return handler(request, extra);
    });
  };
}

/** Registra las herramientas de todos los módulos y las mantiene habilitadas según el estado de los módulos. */
export function registerModuleTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): Record<string, RegisteredTool> {
  const tools: Record<string, RegisteredTool> = {};
  for (const register of Object.values(MODULE_TOOL_REGISTRARS)) Object.assign(tools, register(server, ctx));
  const apply = () => {
    const disabled = ctx.bridge.modules.disabled();
    for (const [name, tool] of Object.entries(tools)) {
      const owner = moduleOfTool(name);
      const shouldEnable = !owner || !disabled.has(owner.id);
      // Solo cambia lo que cambió: cada enable/disable avisa a los clientes que la lista cambió.
      if (tool.enabled !== shouldEnable) {
        if (shouldEnable) tool.enable();
        else tool.disable();
      }
    }
  };
  apply();
  ctx.bridge.modules.onChange(apply);
  return tools;
}
