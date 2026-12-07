/**
 * @file mcp-server/src/modules/splitZonesTools.ts
 * @description Herramientas MCP del módulo Dividir por zonas (`kura.split-zones`): `kura_detect_zones` (solo lectura)
 * y `kura_split_by_zones` (escritura: reemplaza el objeto por sus piezas). Con la app conectada pasan por el bus
 * (`detect_zones`, `split_by_zones`); sin app corren el mismo motor en el proceso, con un caché de la detección
 * compartido entre las dos. La entrada es el esquema zod único de `src/core/bus/splitZonesSchema.ts` (el mismo con el
 * que valida el bus; ejes del usuario: X derecha, Y fondo, Z arriba) y la respuesta, la misma que arma el bus; sin
 * `detail` se resume (la pregunta por piezas abiertas, `onOpenPieces: 'ask'`, va entera en el resumen).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  DETECT_ZONES_SCHEMA, detectZonesInProcess, parseSplitByZones, SPLIT_BY_ZONES_SCHEMA, splitByZonesResponse,
  type SplitByZonesResponse,
} from '../../../src/core/bus/splitZonesSchema';
import type { SplitByZonesDeps } from '../../../src/core/operations/splitZonesOperations';
import { createZonesBaseCache, resolveZones } from '../../../src/engine/zones';
import { summarizeSplitResult } from '../splitSummary.js';
import { dispatchWithFallback, type KuraToolContext } from '../toolDispatch.js';

/**
 * El objeto de la escena sin la app, sin copiar su malla (la detección solo lee). Si no existe, `getObject` da el
 * mismo error de objeto desconocido que las demás herramientas.
 */
function readonlyObject(ctx: KuraToolContext, id: string) {
  return ctx.headless.readonlyObjects().find((o) => o.id === id) ?? ctx.headless.getObject(id);
}

/** Lo del plan que va en todo resumen: zonas, fronteras (estado, pureza, completitud), avisos del plan y bloqueos. */
function planSummary(plan: SplitByZonesResponse['plan'] | undefined) {
  return {
    zones: plan?.zones?.map((z) => ({ id: z.id, name: z.name, areaPct: z.areaPct, fits: z.fits })) ?? [],
    boundaries: plan?.boundaries?.map((b) => ({
      zones: b.zones, piece: b.piece, cutStep: b.cutStep, status: b.status, purity: b.purity, completeness: b.completeness,
    })) ?? [],
    planWarnings: plan?.warnings ?? [],
    canCut: plan?.canCut,
    cutBlockers: plan?.cutBlockers,
    meshFingerprint: plan?.meshFingerprint,
  };
}

/**
 * Resumen de `split_by_zones`: del plan, zonas, fronteras con su estado, pureza y completitud, avisos y bloqueos; si
 * cortó, además piezas con su zona, placas, uniones con y sin conector y avisos del corte (como Dividir). Un `dryRun`
 * no cortó: da las piezas y uniones previstas (cota superior: una pieza bajo `minFragmentMm3` sigue con su vecina), no
 * «0 piezas». El plan y las uniones completas, con `detail: true`.
 */
export function summarizeZonesSplit(raw: unknown): Record<string, unknown> {
  const r = (raw ?? {}) as SplitByZonesResponse & { warnings?: unknown[] };
  const plan = planSummary(r.plan);
  if (r.dryRun) {
    return {
      dryRun: true,
      planned: { pieces: plan.zones.length, joints: plan.boundaries.filter((b) => b.cutStep !== null).length, upperBound: true },
      ...plan,
      detail: 'Plan summary (nothing was cut). Pass detail=true for the full plan (boundaries with planes and flatness).',
    };
  }
  // Pregunta por piezas abiertas (`onOpenPieces: 'ask'`): nada se cortó; va entera, con el resumen del plan.
  if (r.question) {
    return {
      dryRun: false,
      applied: false,
      question: r.question,
      ...plan,
      detail: "Nothing was cut: a piece is still open after the automatic repair. Call again with onOpenPieces='cut' or 'cancel'.",
    };
  }
  const { fitsWithoutCuts: _f, planes: _p, counts: _c, planned: _n, strategy: _s, parts: _parts, ...base } = summarizeSplitResult(raw);
  return {
    ...base,
    applied: true,
    ...plan,
    parts: (r.parts ?? []).map((p) => ({ id: p.id, name: p.name, zone: p.zone.id, plate: p.plate, volumeMm3: p.volumeMm3 })),
    detail: 'Summary. Pass detail=true for the full plan (boundaries, planes) and joints.',
  };
}

export function registerSplitZonesTools(
  server: Pick<McpServer, 'registerTool'>, ctx: KuraToolContext, deps: Pick<SplitByZonesDeps, 'cutter'> = {},
): Record<string, RegisteredTool> {
  // Sin la app, la detección base se reusa entre ediciones de la misma malla y al dividir (acotado; ver `zoneBaseCache.ts`).
  const cache = createZonesBaseCache();
  const detect = server.registerTool(
    'kura_detect_zones',
    {
      title: 'Detect zones',
      description:
        'Read-only; cuts nothing (experimental module kura.split-zones, off by default). Proposes zones to split one object: ' +
        "'branches' (default, for figures: head, arms, legs, each boundary moved to a plane where the branch meets the body) " +
        "or 'seams' (mechanical parts: crease lines). With several loose bodies, 'branches' splits only the main one (largest " +
        'volume) and keeps each other body as one zone (warning ZONES_BODIES_KEPT_WHOLE): redivide its zone to split it. ' +
        'Then applies your edits in order (merge, redivide, cut, rename) and ' +
        'returns the cut plan: per zone id (z1 = largest), name, color, area, size (user axes, mm) and whether its piece fits ' +
        'the bed; per boundary its plane (user axes), flatness, loops, predicted purity/completeness and status ' +
        "('ok', 'not-flat', 'dirty', 'cycle'), plus warnings, canCut and cutBlockers. Same recipe, same result. Pass back " +
        'meshFingerprint to get ZONES_STALE if the object changed. Works with or without the app.',
      inputSchema: DETECT_ZONES_SCHEMA,
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'detect_zones', args, () => detectZonesInProcess(args, (id) => readonlyObject(ctx, id), cache)),
  );
  const split = server.registerTool(
    'kura_split_by_zones',
    {
      title: 'Split by zones',
      description:
        'Changes the scene (experimental module kura.split-zones, off by default). Splits one object by its zones: the same ' +
        'recipe as kura_detect_zones (method, sensitivity, edits, names, bed, meshFingerprint) plus the joint, mark and fragment ' +
        'options of kura_split_for_bed (connectorType, connectorSize, tolerance, labels, minFragmentMm3…, same defaults). ' +
        'Cuts each boundary on its plan plane from the leaves to the core, adds the joint on each cut, and replaces the object ' +
        'with one piece per zone named "<object> · Zone N" (or the zone name), assembled in place, in one undo step. A zone whose ' +
        'piece would be under minFragmentMm3 stays with its neighbor (ZONES_PIECE_MERGED). A piece that comes out pinched or ' +
        'open is repaired automatically when the repair keeps it closed and changes its volume by less than 1% ' +
        '(ZONES_PIECES_REPAIRED); a closed piece that keeps its pinches gets ZONES_PIECE_PINCHED. If a piece is still open, ' +
        "onOpenPieces decides: 'ask' (default) changes nothing and returns applied=false with a question (open pieces with " +
        "zone, openEdges, holeSizeMm; answers 'cut' or 'cancel'); 'cut' delivers all pieces (open ones with " +
        "SPLIT_PART_NOT_CLOSED, their joints for glue); 'cancel' fails with ZONES_CUT_FAILED. Nothing changes if anything fails: " +
        'ZONES_STALE (object changed since meshFingerprint), ZONES_CYCLE (merge or cut the zones first), ZONES_SINGLE, ' +
        'MESH_INVALID (open mesh) or ZONES_CUT_FAILED. dryRun=true returns only the plan. Returns a summary; detail=true the full ' +
        'plan and joints. Works with or without the app.',
      inputSchema: SPLIT_BY_ZONES_SCHEMA,
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async (args) =>
      dispatchWithFallback(ctx, 'split_by_zones', args, async () => {
        const request = parseSplitByZones(args);
        if (request.dryRun) {
          const plan = await resolveZones(readonlyObject(ctx, request.objectId), request.recipe, { bed: request.bed, expectFingerprint: request.meshFingerprint, cache });
          return splitByZonesResponse(request, { plan });
        }
        const result = await ctx.headless.splitByZones(request, { cache, cutter: deps.cutter });
        return splitByZonesResponse(request, { plan: result.plan, split: result });
      }, args.detail ? (raw) => raw : summarizeZonesSplit),
  );
  return { kura_detect_zones: detect, kura_split_by_zones: split };
}
