/**
 * @file mcp-server/src/modules/splitZonesTools.ts
 * @description Herramienta MCP del módulo Dividir por zonas (`kura.split-zones`, lote 1): `kura_detect_zones`, de
 * solo lectura. Con la app conectada pasa por el bus (`detect_zones`); sin app corre el mismo motor en el proceso. El
 * esquema (rangos, ids de zona, ediciones, cama) sale de `src/core/bus/splitZonesSchema.ts`; zod repite su forma para
 * describirla al cliente y `splitZonesSchemaParity.test.ts` comprueba que acepte y rechace lo mismo que
 * `parseDetectZones` (ejes del usuario: X derecha, Y fondo, Z arriba).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  detectZonesInProcess, SPLIT_ZONES_RANGES, ZONE_CUT_AXES, ZONE_ID_PATTERN, ZONE_METHODS,
} from '../../../src/core/bus/splitZonesSchema';
import { createZonesBaseCache } from '../../../src/engine/zones';
import { idSchema, rangeSchema } from '../schemas.js';
import { dispatchWithFallback, type KuraToolContext } from '../tools.js';

const zoneId = z.string().regex(ZONE_ID_PATTERN, 'Zone id like z1 or z2.1.');
/** Texto sin caracteres de control (como `readString` del bus). */
const plainText = (max: number) => z.string().max(max).regex(/^[^\u0000-\u001f\u007f]*$/, 'No control characters.');
const zoneName = plainText(SPLIT_ZONES_RANGES.nameLength.max).min(SPLIT_ZONES_RANGES.nameLength.min)
  .refine((s) => s.trim().length > 0, 'Non-blank name.');

const editSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('merge'), zones: z.array(zoneId).min(SPLIT_ZONES_RANGES.mergeZones.min).max(SPLIT_ZONES_RANGES.mergeZones.max) })
    .strict().describe('Merge touching zones into one (keeps the lowest id).'),
  z.object({ type: z.literal('redivide'), zone: zoneId, sensitivity: rangeSchema(SPLIT_ZONES_RANGES.sensitivity).optional() })
    .strict().describe('Split a zone again: its branches, or its narrowing (elbow, knee). Children are zN.1, zN.2… by area.'),
  z.object({
    type: z.literal('cut'), zone: zoneId, axis: z.enum(ZONE_CUT_AXES as ['x', 'y', 'z']),
    positionMm: rangeSchema(SPLIT_ZONES_RANGES.cutPositionMm),
    tiltDeg: z.tuple([rangeSchema(SPLIT_ZONES_RANGES.cutTiltDeg), rangeSchema(SPLIT_ZONES_RANGES.cutTiltDeg)]).optional(),
  }).strict().describe('Split a zone with your own plane (user axes, like Split manual cuts); the boundary keeps that exact plane.'),
  z.object({ type: z.literal('rename'), zone: zoneId, name: zoneName }).strict().describe('Give a zone a name.'),
]);

/** Entrada de `kura_detect_zones` (la valida de nuevo `parseDetectZones`, con el mismo resultado). */
export const DETECT_ZONES_INPUT = {
  objectId: idSchema.describe('Object to analyze.'),
  method: z.enum(ZONE_METHODS as ['branches', 'seams']).optional().describe("'branches' (default) or 'seams'."),
  sensitivity: rangeSchema(SPLIT_ZONES_RANGES.sensitivity).optional()
    .describe('Smallest branch kept, as a fraction of the longest geodesic distance (default 0.1; lower finds more zones).'),
  edits: z.array(editSchema).max(SPLIT_ZONES_RANGES.edits.max).optional().describe('Recipe edits, applied in order.'),
  names: z.record(zoneId, zoneName)
    .refine((o) => Object.keys(o).length <= SPLIT_ZONES_RANGES.edits.max, `At most ${SPLIT_ZONES_RANGES.edits.max} names.`)
    .optional().describe('Zone names by id (applied after the edits).'),
  bed: z.object({
    widthMm: rangeSchema(SPLIT_ZONES_RANGES.bedMm), depthMm: rangeSchema(SPLIT_ZONES_RANGES.bedMm),
    heightMm: rangeSchema(SPLIT_ZONES_RANGES.bedMm), marginMm: rangeSchema(SPLIT_ZONES_RANGES.marginMm).optional(),
  }).strict().optional().describe('Bed (X width, Y depth, Z height, margin per side; default margin 5 mm) to check each piece fits.'),
  meshFingerprint: plainText(64).optional().describe('meshFingerprint from a previous call: ZONES_STALE if the object changed since.'),
};

export function registerSplitZonesTools(server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext): Record<string, RegisteredTool> {
  // Sin la app, la detección base se reusa entre ediciones de la misma malla (acotado; ver `zoneBaseCache.ts`).
  const cache = createZonesBaseCache();
  const detect = server.registerTool(
    'kura_detect_zones',
    {
      title: 'Detect zones',
      description:
        'Read-only; cuts nothing (experimental module kura.split-zones, off by default). Proposes zones to split one object: ' +
        "'branches' (default, for figures: head, arms, legs, each boundary moved to a plane where the branch meets the body) " +
        "or 'seams' (mechanical parts: crease lines). Then applies your edits in order (merge, redivide, cut, rename) and " +
        'returns the cut plan: per zone id (z1 = largest), name, color, area, size (user axes, mm) and whether its piece fits ' +
        'the bed; per boundary its plane (user axes), flatness, loops, predicted purity/completeness and status ' +
        "('ok', 'not-flat', 'dirty', 'cycle'), plus warnings, canCut and cutBlockers. Same recipe, same result. Pass back " +
        'meshFingerprint to get ZONES_STALE if the object changed. Works with or without the app.',
      inputSchema: DETECT_ZONES_INPUT,
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'detect_zones', args, () => detectZonesInProcess(args, (id) => ctx.headless.getObject(id), cache)),
  );
  return { kura_detect_zones: detect };
}
