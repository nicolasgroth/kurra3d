/**
 * @file mcp-server/src/__tests__/splitModuleTools.test.ts
 * @description Dividir como módulo en el servidor MCP (lote 3 de Dividir por zonas): sin la app, lista
 * `kura_split_for_bed` y no las herramientas de los módulos experimentales (criterio 8); `cuts` y
 * `strategy: 'natural'` responden `module-disabled` nombrando su módulo mientras esté apagado y pasan con `KURA_MODULES`
 * (criterio 3); con Dividir apagado la herramienta no se lista y responde `module-disabled` (criterio 4). Cada
 * compuerta por parámetro existe en el esquema de entrada de la herramienta de su comando.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MODULES } from '../../../src/core/modules/registry';
import type { ModuleManifest } from '../../../src/core/modules/moduleTypes';
import { MODULE_TOOL_REGISTRARS } from '../modules/index.js';
import type { KuraToolContext } from '../toolDispatch.js';
import { names, session, text } from './mcpSessionTestUtils.js';

const TOOL = 'kura_split_for_bed';
const CUTS = [{ axis: 'x', positionMm: 0 }];

describe('kura_split_for_bed sin la app', () => {
  it('lista la herramienta de Dividir y ninguna de los módulos experimentales (criterio 8)', async () => {
    const { client } = await session();
    const listed = await names(client);
    expect(listed).toContain(TOOL);
    const experimental = (MODULES as readonly ModuleManifest[]).filter((m) => m.status === 'experimental')
      .flatMap((m) => (m.contributes.mcpTools ?? []).map((t) => t.name));
    expect(experimental.length).toBeGreaterThan(0);
    for (const tool of experimental) expect(listed, tool).not.toContain(tool);
  });

  it('`cuts` y `strategy: natural` responden module-disabled nombrando su módulo; sin ellos sigue al motor', async () => {
    const { client } = await session();
    const cuts = await client.callTool({ name: TOOL, arguments: { objectId: 'no-existe', cuts: CUTS } });
    expect(cuts.isError).toBe(true);
    expect(text(cuts)).toContain('{"code":"module-disabled","params":{"module":"Manual cuts","moduleId":"kura.split-manual"}}');
    const natural = await client.callTool({ name: TOOL, arguments: { objectId: 'no-existe', strategy: 'natural' } });
    expect(text(natural)).toContain('"moduleId":"kura.split-natural"');
    // `grid` y sin parámetros de formas: llega al motor (aquí, objeto inexistente).
    for (const args of [{ objectId: 'no-existe', strategy: 'grid' }, { objectId: 'no-existe' }]) {
      const res = await client.callTool({ name: TOOL, arguments: args });
      expect(text(res)).not.toContain('module-disabled');
    }
  });

  it('con KURA_MODULES encendidos pasan la compuerta', async () => {
    const { client } = await session({ modules: 'kura.split-manual=on,kura.split-natural=on' });
    for (const extra of [{ cuts: CUTS }, { strategy: 'natural' }]) {
      const res = await client.callTool({ name: TOOL, arguments: { objectId: 'no-existe', ...extra } });
      expect(text(res)).not.toContain('module-disabled');
    }
  });

  it('con Dividir apagado no se lista y llamarla da module-disabled (criterio 4)', async () => {
    const { client } = await session({ modules: 'kura.split=off' });
    expect(await names(client)).not.toContain(TOOL);
    const res = await client.callTool({ name: TOOL, arguments: { objectId: 'no-existe' } });
    expect(text(res)).toContain('"moduleId":"kura.split"');
    // Las demás siguen respondiendo.
    expect((await client.callTool({ name: 'kura_get_scene_state', arguments: {} })).isError).toBeFalsy();
  });

  it('con Dividir apagado, kura_fit_to_bed no ofrece ni recomienda la alternativa «Dividir» (sin `next`)', async () => {
    const splitAlt = async (modules?: string) => {
      const { client } = await session(modules ? { modules } : {});
      const created = await client.callTool({ name: 'kura_create_primitive', arguments: { primitiveType: 'box', params: { width: 600, height: 40, depth: 40 } } });
      const box = JSON.parse(text(created)) as { id: string };
      const fit = await client.callTool({ name: 'kura_fit_to_bed', arguments: { objectIds: [box.id], bedWidthMm: 256, bedDepthMm: 256, bedHeightMm: 256 } });
      expect(fit.isError, text(fit)).toBeFalsy();
      type Alt = { kind: string; available: boolean; recommended: boolean; reason?: string; next?: string };
      return (JSON.parse(text(fit)) as { alternatives: Alt[] }).alternatives.find((a) => a.kind === 'split')!;
    };
    expect(await splitAlt()).toMatchObject({ available: true, next: TOOL });
    const off = await splitAlt('kura.split=off');
    expect(off).toMatchObject({ available: false, recommended: false, reason: 'moduleDisabled' });
    expect(off.next).toBeUndefined();
  });
});

describe('compuertas por parámetro en el esquema de la herramienta', () => {
  it('cada `commandOptions` declarado existe en el esquema de entrada de la herramienta de su comando y acepta su valor', () => {
    const shapes = new Map<string, z.ZodRawShape>();
    const server = { registerTool: (tool: string, def: { inputSchema?: unknown }) => { shapes.set(tool, def.inputSchema as z.ZodRawShape); return {} as never; } };
    for (const register of Object.values(MODULE_TOOL_REGISTRARS)) register(server as never, {} as KuraToolContext);
    const toolOf = new Map((MODULES as readonly ModuleManifest[]).flatMap((m) => (m.contributes.mcpTools ?? []).map((t) => [t.command, t.name] as const)));
    let checked = 0;
    for (const m of MODULES as readonly ModuleManifest[]) {
      for (const option of m.contributes.commandOptions ?? []) {
        const tool = toolOf.get(option.command);
        expect(tool, `${m.id}: ${option.command}`).toBeDefined();
        const field = shapes.get(tool!)?.[option.option];
        expect(field, `${m.id}: ${tool}.${option.option}`).toBeDefined();
        if (option.value !== undefined) expect((field as z.ZodTypeAny).safeParse(option.value).success, `${m.id}: ${option.value}`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(2);
  });
});
