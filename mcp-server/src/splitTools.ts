/**
 * @file mcp-server/src/splitTools.ts
 * @description Herramienta MCP `kura_validate_assembly` (revalidar el armado de un grupo dividido): mismo comando
 * `validate_assembly` que la app (puente vivo) o el motor headless. `kura_split_for_bed` es del módulo Dividir y vive
 * en `modules/splitTools.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { idSchema } from './schemas.js';
import { dispatchWithFallback, type KuraToolContext } from './toolDispatch.js';

export function registerSplitTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): void {
  server.registerTool(
    'kura_validate_assembly',
    {
      title: 'Validate assembly',
      description:
        'Read-only. Revalidates the assembly of a split group (parts from kura_split_for_bed) using the joints saved in each part: ' +
        'closure (volume, interference, gaps), connector clashes, an assembly order with insertion directions (`direction` is an axis; ' +
        '`vector` is the real unit entry movement in user axes: on an inclined face, along its normal), blocked parts and, per ' +
        'blocking joint, the options (`glue` or `change-type:<type>`), plus weak joints (measured vs recommended radius). ' +
        'Pass groupId (the id of the original object) for the whole group, or ids for a selection of parts of the same group ' +
        '(only joints between selected parts are checked). Does not change the scene.',
      inputSchema: {
        groupId: idSchema.optional().describe('Split group id (the id of the object that was split).'),
        ids: z.array(idSchema).min(1).max(4096).optional().describe('Ids of parts of one split group.'),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'validate_assembly', { ...args }, () => ctx.headless.validateAssembly(args)),
  );
}
