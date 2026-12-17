/**
 * @file mcp-server/src/simplifyTools.ts
 * @description Herramienta MCP `kura_simplify_mesh` (Simplificar con verificación: modos «lossless», «tolerance» y
 * «target»). Con la app conectada va por el Command Bus (`simplify_mesh`); sin interfaz usa el mismo esquema
 * (`src/core/bus/simplifySchema.ts`) y la misma operación del motor, y devuelve el mismo informe.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { OPERATION_DEFAULTS as OD, OPERATION_RANGES as OR } from '../../src/engine/operationLimits';
import {
  LOSSLESS_LIMITS,
  SIMPLIFY_DESTRUCTIVE_LIMITS as SDL,
  SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM,
  SIMPLIFY_MODES,
  SIMPLIFY_NOTICE_LIMITS as SNL,
  SIMPLIFY_ON_DESTRUCTIVE,
  SIMPLIFY_SAFE_MIN_REDUCTION_REL,
  SIMPLIFY_SEARCH_BUDGET as SSB,
  SIMPLIFY_WARN_LIMITS as SWL,
} from '../../src/engine/simplify';
import { idSchema, rangeSchema } from './schemas.js';
import { dispatchWithFallback, type KuraToolContext } from './toolDispatch.js';

export function registerSimplifyTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): void {
  server.registerTool(
    'kura_simplify_mesh',
    {
      title: 'Simplify 3D mesh',
      description:
        'Lowers the triangle count (for low-memory computers) and verifies the result against the original: one undo step ' +
        '(none with dryRun). Engine: meshoptimizer decimation for "tolerance" and "target" (engine="meshoptimizer"), and every ' +
        'result is cleaned and checked with Manifold (valid closed solid) before it can be applied; "lossless" keeps Manifold ' +
        'simplify (engine="manifold"). Modes: "lossless" simplifies at ' + LOSSLESS_LIMITS.toleranceMm + ' mm and applies only if the ' +
        'genus (through holes) is unchanged, |volume change| < ' + LOSSLESS_LIMITS.maxVolumePct + ' % and the sampled deviation < ' +
        LOSSLESS_LIMITS.maxDeviationMm + ' mm; "tolerance" (default) uses toleranceMm (default ' + OD.simplify.toleranceMm +
        ' mm) as a hard bound on the DENSE deviation (both directions: every vertex and triangle centroid of both meshes plus ' +
        'area-weighted surface points): starting from a conservative meshoptimizer error level and climbing a fixed scale, ' +
        'the engine keeps the fewest triangles whose dense deviation stays at or below toleranceMm (a larger tolerance never ' +
        'leaves more triangles; toleranceMm in the answer is the requested one); if it barely reduces although the mesh can ' +
        'be reduced, checks carries tolerance_stalled (use "target"); if not even the finest error level meets toleranceMm ' +
        '(e.g. tiny folds in the mesh), the search stops early with nothing applied: checks carries no_reduction and ' +
        'tolerance_floor (instead of tolerance_stalled) and toleranceFloorMm is the lowest tolerance that gives a result ' +
        '(the measured deviation of the finest level, rounded up to 0.01 mm; asking it finds a result within it, applied unless the destructive rule blocks it or applies the safe version instead); "target" asks meshoptimizer for targetTriangles or targetPercent ' +
        'of the current triangles and compensates what the cleanup removes; target.reached is true only if the result is at ' +
        'the target or at most ' + SWL.targetSlackRel * 100 + ' % below it (toleranceMm is then the measured deviation, ' +
        'rounded up: the tolerance that reproduces it); if the closest result loses through holes, it prefers the best one ' +
        'that keeps them within ' + Math.round(SWL.genusSlackRel * 100) + ' % above the target (target.genusPreserved). ' +
        'If no attempt passes the Manifold check (e.g. a 12-triangle cube asked at 20 %), nothing is applied (no_reduction). ' +
        'The search has a deterministic budget of ' + SSB.mainAttempts + ' meshoptimizer attempts, plus ' + SSB.safeAttempts +
        ' for the safe version (same result on any machine; large meshes can take minutes and can be cancelled), and a ' +
        'safety limit of ' + SSB.safetyMs / 60_000 + ' min; when it runs out the best verified result found so far is returned and checks carries search_budget. ' +
        'The cleanup drops collapsed zero-volume bodies (lossless too, by |volume|, so a tiny sealed void is not a body); bodiesBefore/bodiesAfter count connected solids and checks carries ' +
        'bodies_split when there are more bodies than before (a thin neck was cut). Genus is summed per body. If ' +
        'the applied result changes the genus, warnings carries SIMPLIFY_GENUS_CHANGED (same channel as SIMPLIFY_VOLUME_CHANGED). Returns the report: applied, triangles before/after, volume change %, genus before/after, maxDeviationMm ' +
        '(dense, the same number the destructive rule uses; sampled in lossless), limits (the part notice and destructive limits: noticeVolumePct, noticeDeviationMm, ' +
        'destructiveVolumePct, destructiveDeviationMm, minSideMm, minTriangles) and rejectedBy (lossless). applied=false leaves the object untouched. ' +
        'TWO LEVELS (tolerance and target). WARNINGS (applied as requested, listed in warnings): genus_changed, ' +
        'volume_changed when |volume change| > ' + SNL.volumePct + ' %, deviation_high when the deviation exceeds the larger of ' +
        SNL.deviationMinMm + ' mm and ' + SNL.deviationRelDiag * 100 + ' % of the bounding-box diagonal, target_not_reached, ' +
        'no_reduction, tolerance_stalled, tolerance_floor, bodies_split, search_budget (lossless uses its own limits above). Asking few triangles of a coarse mesh is expected to warn, not to block. ' +
        'DESTRUCTIVE (listed in destructive; not applied as requested): it closes through holes while the ' +
        'deviation exceeds ' + SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM + ' mm (holes_lost; thinner tunnels than a printer resolves ' +
        'only warn with genus_changed), |volume change| > ' + SDL.volumePct + ' % (volume_changed), the deviation exceeds ' +
        SDL.deviationRelMinSide * 100 + ' % of the smallest bounding-box side, i.e. the thickness (deviation_high), or fewer ' +
        'triangles remain than ' + SDL.minTrianglesHoledBase + ' + ' + SDL.minTrianglesPerHole + ' per through hole (' +
        SDL.minTrianglesBase + ' without holes) (too_few_triangles). destructive lists the reasons and safe carries the best safe alternative (fewest triangles that ' +
        'is not destructive, judged with its dense deviation, and removes at least ' + SIMPLIFY_SAFE_MIN_REDUCTION_REL * 100 + ' % of the triangles; it starts from ' +
        'the verified attempts already measured, so a larger tolerance never offers less: toleranceMm ' +
        '(mode "tolerance" with it reproduces exactly the same mesh), triangles, volumeAfterMm3, volumeChangePct, genusAfter, ' +
        'maxDeviationMm, bodiesAfter; null if none). onDestructive decides: ' +
        '"safe" (default) applies the safe version instead (appliedVariant="safe": the report numbers are the safe ones and ' +
        'requested carries the requested ones) or nothing if safe is null (appliedVariant="none"); "block" applies nothing; ' +
        '"force" applies the requested result (forced=true). allowDestructive=true is an alias of onDestructive="force". ' +
        'appliedVariant is "requested", "safe" or "none". dryRun=true returns the same report without changing the scene ' +
        'or the undo history (dryRun=true in the answer; applied/appliedVariant say what WOULD be applied). ' +
        'Parameters that do not belong to the mode are rejected with invalid-params (toleranceMm only in tolerance; ' +
        'targetTriangles/targetPercent only in target; allowDestructive/onDestructive not in lossless).',
      inputSchema: {
        objectId: idSchema.describe('ID of the object to simplify.'),
        mode: z.enum(SIMPLIFY_MODES as [string, ...string[]]).optional()
          .describe('lossless | tolerance | target. Default: target if targetTriangles/targetPercent is given, else tolerance.'),
        toleranceMm: rangeSchema(OR.simplify.toleranceMm).optional()
          .describe(`Mode tolerance only: bound on the measured surface deviation in mm (default ${OD.simplify.toleranceMm}).`),
        targetTriangles: rangeSchema(OR.simplify.targetTriangles).optional().describe('Mode target only: triangles to leave.'),
        targetPercent: rangeSchema(OR.simplify.targetPercent).optional().describe('Mode target only: % of the current triangles to keep.'),
        onDestructive: z.enum(SIMPLIFY_ON_DESTRUCTIVE as [string, ...string[]]).optional()
          .describe('Modes tolerance/target: safe (default: apply the safe version instead, or nothing) | block | force.'),
        allowDestructive: z.boolean().optional()
          .describe('Alias of onDestructive="force" (apply the destructive result anyway).'),
        dryRun: z.boolean().optional()
          .describe('true: return the same report without applying (no scene or undo-history change).'),
      },
    },
    async (args) =>
      dispatchWithFallback(
        ctx,
        'simplify_mesh',
        { ...args, id: args.objectId },
        () => ctx.headless.simplifyMeshParams({ ...args })
      )
  );
}
