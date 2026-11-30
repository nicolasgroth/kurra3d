/**
 * @file mcp-server/src/modules/sectionViewTools.ts
 * @description Herramienta MCP del módulo «Rayos X» (`kura.section-view`): `kura_set_section_view` enciende o apaga
 * la vista de sección horizontal de la app conectada y fija su altura en mm (Z, sobre la cama), por el comando
 * `set_section_view` del bus. Es solo vista: no cambia la geometría ni el historial. Sin la app no hay visor, así que
 * responde un error claro (mismo criterio que `kura_capture_viewport`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { SECTION_VIEW_RANGES } from '../../../src/core/bus/sectionViewSchema';
import { HeadlessUnsupportedError } from '../headlessSupport.js';
import { rangeSchema } from '../schemas.js';
import { dispatchWithFallback, type KuraToolContext } from '../tools.js';

export function registerSectionViewTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): Record<string, RegisteredTool> {
  const setSectionView = server.registerTool(
    'kura_set_section_view',
    {
      title: 'Set section view',
      description:
        'Turns the horizontal section view ("X-ray") of the connected Kurra Studio app on or off and sets its height in mm ' +
        '(Z, above the bed): parts are clipped at that height so their inside is visible. View only: geometry, undo history ' +
        'and exports do not change. Needs the app connected (no headless mode). Returns { enabled, heightMm }.',
      inputSchema: {
        enabled: z.boolean().optional().describe('true shows the section view, false hides it.'),
        heightMm: rangeSchema(SECTION_VIEW_RANGES.heightMm).optional().describe('Section height in mm above the bed (Z).'),
      },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'set_section_view', args, () => {
        throw new HeadlessUnsupportedError('set_section_view', 'the section view belongs to the app viewport, which does not exist in Node.');
      }),
  );
  return { kura_set_section_view: setSectionView };
}
