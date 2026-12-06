/**
 * @file mcp-server/src/modules/index.ts
 * @description Herramientas MCP de los módulos de Kurra Studio. Registra las de cada módulo y las habilita o
 * deshabilita según qué módulos están apagados (`ModuleStateChannel` del puente): una herramienta deshabilitada no se
 * lista y el SDK avisa el cambio de lista (`notifications/tools/list_changed`), sin reiniciar el servidor. El SDK
 * responde a una herramienta deshabilitada con un error genérico; para que el cliente reciba `module-disabled`, la
 * compuerta del transporte (`moduleGateTransport.ts`, API pública `Transport`) responde antes con `moduleToolGate`, que
 * también cierra los parámetros de un módulo apagado (`commandOptions`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { moduleDisabledError, type ModuleDisabledBy } from '../../../src/core/bus/moduleErrors';
import { disabledOptionOwner, moduleOfTool, moduleToolCommands } from '../../../src/core/modules/moduleQueries';
import type { KuraModuleId } from '../../../src/core/modules/registry';
import type { ModuleManifest } from '../../../src/core/modules/moduleTypes';
import { t } from '../../../src/i18n/index';
import { failError, type KuraToolContext } from '../toolDispatch.js';
import type { ToolCallGate } from './moduleGateTransport.js';
import type { ModuleStateChannel } from './moduleState.js';
import { registerFitCheckTools } from '../fitCheckTools.js';
import { registerSectionViewTools } from './sectionViewTools.js';
import { registerSplitModuleTools } from './splitTools.js';
import { registerSplitZonesTools } from './splitZonesTools.js';
import { registerDetailTools } from './detailTools.js';

type Registrar = (server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext) => Record<string, RegisteredTool>;

/** Quién registra las herramientas de cada módulo (la prueba de paridad lo compara con los manifiestos). */
export const MODULE_TOOL_REGISTRARS: Readonly<Record<KuraModuleId, Registrar>> = {
  'kura.section-view': registerSectionViewTools,
  'kura.fit-check': registerFitCheckTools,
  'kura.split': registerSplitModuleTools,
  // Formas de Dividir sin herramientas propias: cierran parámetros de `kura_split_for_bed` (`commandOptions`).
  'kura.split-manual': () => ({}),
  'kura.split-natural': () => ({}),
  'kura.split-zones': registerSplitZonesTools,
  'kura.detail': registerDetailTools,
};

/** Respuesta MCP a una herramienta cuyo módulo está apagado: mismo código y parámetros que el bus, en inglés. */
export function moduleDisabledResult(owner: ModuleManifest, by: ModuleDisabledBy): CallToolResult {
  return failError(moduleDisabledError(owner, (key) => t('en', key), by));
}

const TOOL_COMMANDS = moduleToolCommands();

/**
 * Compuerta del transporte (`ModuleGatedMcpServer`): responde `module-disabled` si la herramienta es de un módulo
 * apagado, o si sus argumentos usan un parámetro que cierra un módulo apagado (`commandOptions`, p. ej. `cuts` de
 * `kura_split_for_bed` con «Cortes a mano» apagado), igual que el bus de la app.
 */
export function moduleToolGate(modules: ModuleStateChannel): ToolCallGate {
  return (tool, args) => {
    const disabled = modules.disabled();
    const owner = moduleOfTool(tool);
    if (owner && disabled.has(owner.id)) return moduleDisabledResult(owner, modules.source());
    const command = TOOL_COMMANDS[tool];
    const optionOwner = command ? disabledOptionOwner(command, args, disabled) : undefined;
    return optionOwner ? moduleDisabledResult(optionOwner, modules.source()) : undefined;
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
