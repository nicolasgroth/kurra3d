/**
 * @file mcp-server/src/modules/splitTools.ts
 * @description Herramienta MCP del módulo Dividir (`kura.split`): `kura_split_for_bed` ("dividir para imprimir"),
 * plan por cama y, salvo `dryRun`, ejecución con conectores por unión, nombres por rejilla y marcas de pareja
 * opcionales. Mismo comando `split_for_bed` que la app (puente vivo) o el motor headless. Sus parámetros `cuts` y
 * `strategy: 'natural'` son de los módulos «Cortes a mano» y «Por las partes de la figura»: con ellos apagados la
 * compuerta del transporte responde `module-disabled` antes de llegar aquí (`moduleToolGate`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { OPERATION_DEFAULTS, OPERATION_RANGES as OR } from '../../../src/engine/operationLimits';
import { jointConnector, jointExecuteOptions, SPLIT_JOINT_OPTIONS_SHAPE } from '../../../src/core/bus/splitJointOptions';
import { DEFAULT_SPLIT_STRATEGY, SPLIT_PLANNER_STRATEGIES } from '../../../src/core/bus/splitStrategies';
import { SPLIT_MANUAL_MAX_CUTS, SPLIT_MANUAL_MAX_TILT_DEG } from '../../../src/engine/split/splitManualCuts';
import { userCutToInternal } from '../../../src/core/scene/splitManualCutAxes';
import type { EngineWarning } from '../../../src/engine/engineErrors';
import { idSchema, rangeSchema } from '../schemas.js';
import { HeadlessCommandError } from '../headlessSupport.js';
import { summarizeSplitResult } from '../splitSummary.js';
import { userWarnings } from '../headlessUserAxes.js';
import { dispatchWithFallback, type KuraToolContext } from '../toolDispatch.js';

/** Cortes a mano (`cuts`), en ejes del usuario: mismas reglas que `readManualCuts` del bus. */
const tiltSchema = rangeSchema(OR.split.manualTiltDeg);
const manualCutsSchema = z.array(z.object({
  axis: z.enum(['x', 'y', 'z']),
  positionMm: rangeSchema(OR.split.manualPositionMm),
  tiltDeg: z.tuple([tiltSchema, tiltSchema]).optional(),
}).strict()).min(1).max(SPLIT_MANUAL_MAX_CUTS);

/** Ancho del imán rectangular de la unión: obligatorio con `magnetShape: 'rect'`. */
function requiredRectWidth(widthMm: number | undefined): number {
  if (widthMm === undefined) throw new HeadlessCommandError('invalid-params', 'magnetWidthMm is required when magnetShape="rect".');
  return widthMm;
}

/**
 * En la previa (`dryRun`) los avisos del motor vienen dentro del plan (piezas que no caben, previa de armado omitida
 * por el tope, planos inclinados que pegan…): se dan también en `warnings`, con su texto, como al dividir.
 */
function withPlanWarnings(raw: unknown): unknown {
  const r = raw as { dryRun?: boolean; warnings?: unknown[]; plan?: { warnings?: EngineWarning[] } } | null;
  if (!r?.dryRun || (r.warnings?.length ?? 0) > 0 || !r.plan?.warnings?.length) return raw;
  return { ...r, warnings: userWarnings(r.plan.warnings) };
}

export function registerSplitModuleTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): Record<string, RegisteredTool> {
  const d = OPERATION_DEFAULTS.split;
  const splitForBed = server.registerTool(
    'kura_split_for_bed',
    {
      title: 'Split for printing',
      description:
        'Splits a large object into pieces that fit on the bed (by default the active profile bed), with connectors at each joint, ' +
        'grid-based name ("Object · A1": letter = X column, number = Z level (height), lowercase = Y row) and optional engraved mating marks. ' +
        'Cut planes shift toward the simplest section (strategy="grid") or go to the narrowings of the figure (strategy="natural"). With dryRun=true it only returns the plan (planes and estimated pieces) ' +
        'without changing the scene. Returns a short summary; detail=true adds the full plan. ' +
        'Error SPLIT_TOO_MANY_PIECES (with needed = pieces required) if more than maxPieces would be needed; ' +
        'maxPieces="auto" raises the limit to 400. A section thinner than minWallForConnectorMm becomes a flat cut to glue ' +
        '(kind="glue", with a warning); connectorType="lap" (edge overlap, changes the joint shape) uses it on all joints. ' +
        'Modules: the tool belongs to kura.split (on by default); cuts needs kura.split-manual and strategy="natural" needs ' +
        'kura.split-natural (experimental, off by default): while off, using them answers module-disabled naming the module.',
      inputSchema: {
        objectId: idSchema.describe('ID of the object to split.'),
        dryRun: z.boolean().default(false).describe('true = plan only, no cutting.'),
        detail: z.boolean().default(false).describe('true = returns the full plan; by default a summary (pieces, plates, joints with/without connector, warnings).'),
        bedWidthMm: rangeSchema(OR.split.bedMm).optional().describe('Bed width along X (default: active profile).'),
        bedDepthMm: rangeSchema(OR.split.bedMm).optional().describe('Bed depth along Y.'),
        bedHeightMm: rangeSchema(OR.split.bedMm).optional().describe('Usable printing height along Z.'),
        marginMm: rangeSchema(OR.split.marginMm).default(d.marginMm).describe('Margin per side subtracted from the bed.'),
        axes: z.array(z.enum(['x', 'y', 'z'])).min(1).max(3).optional().describe('Axes where cutting is allowed (z = horizontal cuts; default: all three). Planes and joints come back with the same axes.'),
        maxPieces: z.union([rangeSchema(OR.split.maxPieces), z.literal('auto')]).default(d.maxPieces),
        allowRotation: z.boolean().default(true).describe('Allows rotating a part 90° so it fits.'),
        allowDiagonal: z.boolean().default(false).describe('Allows resting the part diagonally on the bed if it fits that way without cutting.'),
        strategy: z.enum(SPLIT_PLANNER_STRATEGIES).default(DEFAULT_SPLIT_STRATEGY)
          .describe('grid = even grid of axis-aligned planes shifted to the simplest section. natural = "by the parts of the figure": planes go to the ' +
            'natural narrowings (neck, waist, ankles, where legs meet the hips) found in the cross-section profile, completed with straight grid cuts ' +
            'where those are not enough; planes stay axis-aligned and cross the whole model. The plan reports naturalCuts and straightCuts.'),
        ...SPLIT_JOINT_OPTIONS_SHAPE,
        cuts: manualCutsSchema.optional().describe(
          'Manual cuts: the plan is exactly these planes instead of the automatic grid (axes, maxPieces and plane shifting are ignored). ' +
          'Each plane has a base axis (user axes: z = horizontal cut), positionMm along that axis where it crosses the center of the model box ' +
          '(strictly inside the model), and optional tiltDeg = [a, b], the inclination in degrees toward the other two axes in alphabetical order ' +
          `(x: [y, z], y: [x, z], z: [x, y]), each within ±${SPLIT_MANUAL_MAX_TILT_DEG}. Several planes per axis at any spacing. ` +
          'Connectors on an inclined face go perpendicular to it. Two planes of the same axis that cross inside the model are rejected ' +
          '(SPLIT_MANUAL_CUTS_CROSS). An inclined plane that crosses cuts of another direction may leave some joints to glue ' +
          '(warning SPLIT_MANUAL_TILT_GLUE in the plan): only those the assembly order requires (ASSEMBLY_JOINT_GLUED_FOR_ORDER after ' +
          'splitting); a part entering through an inclined face moves along its normal. Magnets never need it. ' +
          'The plan warns per part with SPLIT_MANUAL_PIECE_TOO_BIG and SPLIT_MANUAL_PIECE_THIN. Use dryRun=true to check first.',
        ),
      },
    },
    async ({ detail, ...args }) => {
      const connector = jointConnector(args, requiredRectWidth);
      return dispatchWithFallback(ctx, 'split_for_bed', { ...args, id: args.objectId }, () =>
        ctx.headless.splitForBed(args.objectId, {
          // Medidas omitidas: las del perfil activo
          bed: Object.fromEntries(
            Object.entries({ widthMm: args.bedWidthMm, depthMm: args.bedDepthMm, heightMm: args.bedHeightMm }).filter(([, v]) => v !== undefined),
          ),
          plan: {
            marginMm: args.marginMm, axes: args.axes, maxPieces: args.maxPieces, allowRotation: args.allowRotation, allowDiagonal: args.allowDiagonal, strategy: args.strategy, connector,
            ...(args.cuts ? { manualCuts: args.cuts.map((c) => userCutToInternal({ axis: c.axis, positionMm: c.positionMm, tiltDeg: c.tiltDeg ?? [0, 0] })) } : {}),
          },
          execute: jointExecuteOptions(args, connector),
          dryRun: args.dryRun,
        }),
        detail ? withPlanWarnings : (raw) => summarizeSplitResult(withPlanWarnings(raw)),
      );
    },
  );
  return { kura_split_for_bed: splitForBed };
}
