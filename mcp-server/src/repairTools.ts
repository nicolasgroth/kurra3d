/**
 * @file mcp-server/src/repairTools.ts
 * @description Herramientas MCP de reparación de mallas: `kura_diagnose_mesh` (solo lectura) y
 * `kura_repair_mesh`. Con la app conectada van por el Command Bus; sin interfaz usan la misma
 * operación de `src/core/operations` (`repairObject`) y la misma forma de respuesta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { OPERATION_RANGES as OR } from '../../src/engine/operationLimits';
import { idSchema, rangeSchema } from './schemas.js';
import { dispatchWithFallback, type KuraToolContext } from './toolDispatch.js';

export function registerRepairTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): void {
  server.registerTool(
    'kura_diagnose_mesh',
    {
      title: 'Diagnose mesh',
      description:
        'Read-only. Checks whether an object mesh is a closed printable solid: open edges grouped into holes (size and ' +
        'object-local center in user axes, Z up), edges shared by more than two faces, duplicate or degenerate faces, ' +
        'inconsistent or inverted normals and tiny loose bodies. unverifiedShells counts closed parts whose orientation was not ' +
        'checked because the model has too many nested parts to test them all within the work limit; they are not counted in ' +
        'invertedShells and clean is false while any remain. clean is also false while any edge has more than two faces ' +
        '(e.g. closed parts that touch). Does not change the scene.',
      inputSchema: { objectId: idSchema.describe('ID of the object to diagnose.') },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'diagnose_mesh', { id: args.objectId }, () => ctx.headless.repairMesh(args.objectId, { dryRun: true })),
  );

  server.registerTool(
    'kura_repair_mesh',
    {
      title: 'Repair mesh',
      description:
        'Repairs an object mesh so it becomes a closed solid accepted by the geometry engine: welds nearby vertices, removes ' +
        'degenerate and duplicate faces, separates edges with more than two faces, orients normals consistently, closes holes ' +
        'by triangulating their boundary (a crack without area, e.g. a T-junction, is stitched instead of capped) and drops ' +
        'leftovers that cannot be printed (parts with fewer than 4 triangles, parts ' +
        'without volume and tiny parts left open). "Without volume" means a volume under one billionth of the cube of the ' +
        'largest part\'s longest side (a cube a thousandth of that side; for an open part, measured about the center of its ' +
        'own box, so its position does not matter): with a 1000 mm model a loose closed 0.5 mm cube is removed. Other ' +
        'closed tiny parts are kept unless removeTinyShells is true; actions.removedTinyShells counts the ' +
        'ones it removed (included in removedShells). actions.removedDuplicateFaces counts real copies; ' +
        'actions.removedLooseFaces counts apart the faces without volume (a loose triangle, a face stuck to its own reverse). Tolerances follow the model size, not the file units. ' +
        'Returns what was done, what could not be fixed (e.g. ' +
        'holes larger than maxHoleMm), unverifiedShells (closed parts whose orientation was not checked within the work limit ' +
        'and were left as they were) and engine warnings. Fails with MESH_REPAIR_FAILED if the result is still not a valid ' +
        'solid, and with MESH_REPAIR_EMPTY (mesh unchanged) if no part would be left. A mesh that kura_diagnose_mesh reports ' +
        'as clean (and the geometry engine accepts as is) is returned unchanged with changed=false, unless weldMm is given; ' +
        'only its leftovers and, with removeTinyShells, its tiny parts are removed, the rest stays identical.',
      inputSchema: {
        objectId: idSchema.describe('ID of the object to repair.'),
        maxHoleMm: rangeSchema(OR.repair.maxHoleMm).optional()
          .describe('Holes whose largest side exceeds this size (mm) are left open and reported. Default: close all.'),
        weldMm: rangeSchema(OR.repair.weldMm).optional()
          .describe('Vertex weld tolerance in mm, used as given for every vertex. Default: every vertex is welded at 1e-6 mm, and only vertices on open edges (to close cracks) at 0.001 mm for models of 100 mm or more, 1e-5 of the largest model side below that (never under 1e-6 mm).'),
        removeTinyShells: z.boolean().optional()
          .describe('Also remove closed tiny parts: loose parts whose largest side is under 1 % of the largest part\'s (the tinyShells of kura_diagnose_mesh). Default false: they are kept unless their volume is under one billionth of the cube of the largest part\'s longest side.'),
      },
    },
    async (args) =>
      dispatchWithFallback(
        ctx,
        'repair_mesh',
        { id: args.objectId, maxHoleMm: args.maxHoleMm, weldMm: args.weldMm, removeTinyShells: args.removeTinyShells },
        () => ctx.headless.repairMesh(args.objectId, { maxHoleMm: args.maxHoleMm, weldMm: args.weldMm, removeTinyShells: args.removeTinyShells }),
      ),
  );
}
