/**
 * @file mcp-server/src/modules/detailTools.ts
 * @description Herramienta MCP del módulo Detallar (`kura.detail`): `kura_detail_mesh` (escritura; con `dryRun` solo
 * el informe). Con la app conectada pasa por el bus (`detail_mesh`); sin app corre la misma operación en el proceso
 * (`KuraHeadlessEngine.detailMesh`). La entrada es el esquema zod único de `src/core/bus/detailSchema.ts` y la
 * respuesta, la misma que arma el bus. La descripción trae el texto fijo de lo que Detallar no promete.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { DETAIL_MESH_SCHEMA, detailNotice } from '../../../src/core/bus/detailSchema';
import { dispatchWithFallback, type KuraToolContext } from '../toolDispatch.js';

export function registerDetailTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): Record<string, RegisteredTool> {
  const tool = server.registerTool(
    'kura_detail_mesh',
    {
      title: 'Detail mesh',
      description:
        `${detailNotice()} Changes the scene (experimental module kura.detail, off by default). Rounds off the facets of a ` +
        'coarse closed mesh: smooth tangents (Manifold) with sharp edges above sharpAngleDeg kept, then subdivision by ' +
        'tolerance only where the surface curves; original vertices do not move and flat faces stay flat. Regions that ' +
        'would bulge are kept as they were (DETAIL_REGION_PROTECTED). One undo step. Measured in mm with the object scale ' +
        'applied, along the object axes (user axes: X right, Y back, Z up). Returns the report: applied, triangles ' +
        'before/after, tolerance requested and achieved, maxDeviationMm measured against the original faces, volume ' +
        'before/after and change %, size before/after and change per axis, protected edges and regions, warnings ' +
        '(DETAIL_NO_CHANGE, DETAIL_BUDGET_REACHED, DETAIL_REGION_PROTECTED, DETAIL_OVERSHOOT, DETAIL_VOLUME_CHANGED, ' +
        'DETAIL_TOPOLOGY_CHANGED) and the notice above. applied=false (nothing to detail, overshoot or topology change) ' +
        'leaves the scene unchanged. An open mesh gives MESH_INVALID (repair it first). dryRun=true returns the same ' +
        'report without changing the scene. Works with or without the app.',
      inputSchema: DETAIL_MESH_SCHEMA,
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async (args) => dispatchWithFallback(ctx, 'detail_mesh', args, () => ctx.headless.detailMesh(args)),
  );
  return { kura_detail_mesh: tool };
}
