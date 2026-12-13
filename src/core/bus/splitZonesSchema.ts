/**
 * @file src/core/bus/splitZonesSchema.ts
 * @description Esquemas únicos de `detect_zones` (lectura) y `split_by_zones` (escritura) de Dividir por zonas para el
 * Command Bus y el servidor MCP: un solo esquema zod por comando (rangos de `OPERATION_RANGES` y del imán) que valida la
 * petición en ejes del usuario (X derecha, Y fondo, Z arriba) en el bus, con sus errores pasados a `invalid-params` con
 * la ruta del parámetro, y que el servidor MCP publica tal cual; el paso a ejes del motor (cortes propios, cama,
 * conector) y la respuesta de vuelta en ejes del usuario. `split_by_zones` es la receta de `detect_zones` más las
 * opciones de unión, marcas y fragmentos de `kura_split_for_bed` (el mismo fragmento, `splitJointOptions.ts`). La
 * misma conversión sirve a la app (Worker) y al servidor sin app, así que los dos responden lo mismo. `onOpenPieces`
 * ('ask' por omisión, 'cut', 'cancel') dice qué hacer si una pieza sigue abierta tras la reparación del motor: con 'ask'
 * la respuesta lleva `applied: false` y la pregunta (`question`: las piezas abiertas y las dos respuestas posibles).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { z } from 'zod';
import { OPERATION_DEFAULTS, OPERATION_RANGES, type OperationRange } from '../../engine/operationLimits';
import { signedVolumeMm3 } from '../../engine/meshOrientation';
import {
  resolveZones, ZONE_METHODS, ZONES_ON_OPEN_PIECES, type ZoneBed, type ZonesBaseCache, type ZoneBoundary, type ZoneInfo, type ZoneMethod,
  type ZoneMeshInfo, type ZoneRecipe, type ZoneSplitOptions, type ZonesObjectResult, type ZonesTarget, type ZoneWarning,
} from '../../engine/zones';
import type { Vec3 } from '../../types/kura';
import type { SplitByZonesAsked, SplitByZonesOpenPiece, SplitByZonesResult } from '../operations/splitZonesOperations';
import { toUserSize, toUserVector } from '../scene/displayAxes';
import { userCutToInternal } from '../scene/splitManualCutAxes';
import { splitJointToUser } from '../scene/userAxesContract';
import { CommandError } from './commandErrors';
import type { RawParams } from './commandValidation';
import { jointConnector, jointExecuteOptions, SPLIT_JOINT_OPTIONS_SHAPE } from './splitJointOptions';
import { zodCommandError } from './zodCommandError';

/** Rangos de `detect_zones` (fuente única para el bus y el servidor MCP). */
export const SPLIT_ZONES_RANGES = {
  sensitivity: OPERATION_RANGES.zones.sensitivity,
  edits: OPERATION_RANGES.zones.edits,
  mergeZones: OPERATION_RANGES.zones.mergeZones,
  names: OPERATION_RANGES.zones.names,
  nameLength: OPERATION_RANGES.zones.nameLength,
  bedMm: OPERATION_RANGES.split.bedMm,
  marginMm: OPERATION_RANGES.split.marginMm,
  cutPositionMm: OPERATION_RANGES.split.manualPositionMm,
  cutTiltDeg: OPERATION_RANGES.split.manualTiltDeg,
} as const satisfies Record<string, OperationRange>;

export { ZONE_METHODS, type ZoneMethod };
/**
 * Id de zona: `z1`, `z2.1`, `z2.1.3`… Acepta todo id que el motor produce (sin tope de dígitos ni de niveles: cada
 * edición o limpieza puede anidar uno más); solo se acota el largo.
 */
export const ZONE_ID_PATTERN = /^z\d+(\.\d+)*$/;
export const ZONE_ID_MAX_LENGTH = 512;

const range = (r: OperationRange) => {
  const low = r.exclusiveMin ? z.number().gt(r.min) : z.number().min(r.min);
  return r.integer ? low.max(r.max).int() : low.max(r.max);
};
/** Texto de una línea sin caracteres de control. */
const plainText = (max: number) => z.string().max(max).regex(/^[^\u0000-\u001f\u007f]*$/, 'No control characters.');
const zoneId = z.string().max(ZONE_ID_MAX_LENGTH).regex(ZONE_ID_PATTERN, 'Zone id like z1 or z2.1.');
const zoneName = plainText(SPLIT_ZONES_RANGES.nameLength.max).min(SPLIT_ZONES_RANGES.nameLength.min)
  .refine((v) => v.trim().length > 0, 'Non-blank name.');
const R = SPLIT_ZONES_RANGES;

const editSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('merge'), zones: z.array(zoneId).min(R.mergeZones.min).max(R.mergeZones.max) })
    .describe('Merge touching zones into one (keeps the lowest id).'),
  z.strictObject({ type: z.literal('redivide'), zone: zoneId, sensitivity: range(R.sensitivity).optional() })
    .describe('Split a zone again: its branches, or its narrowing (elbow, knee). Children are zN.1, zN.2… by area.'),
  z.strictObject({
    type: z.literal('cut'), zone: zoneId, axis: z.enum(['x', 'y', 'z']), positionMm: range(R.cutPositionMm),
    tiltDeg: z.tuple([range(R.cutTiltDeg), range(R.cutTiltDeg)]).optional(),
  }).describe('Split a zone with your own plane (user axes, like Split manual cuts); the boundary keeps that exact plane.'),
  z.strictObject({ type: z.literal('rename'), zone: zoneId, name: zoneName }).describe('Give a zone a name.'),
]);

/**
 * Esquema único de la entrada de `detect_zones` (ejes del usuario): lo valida el bus (`parseDetectZones`) y lo publica
 * el servidor MCP como `inputSchema`. Estricto: un campo desconocido es un error, también en la cama y cada edición.
 */
export const DETECT_ZONES_SCHEMA = z.strictObject({
  objectId: z.string().min(1).max(128).regex(/^[^\s\u0000-\u001f\u007f-\u009f]+$/, 'Invalid ID.').describe('Object to analyze.'),
  method: z.enum(ZONE_METHODS).optional().describe("'branches' (default) or 'seams'."),
  sensitivity: range(R.sensitivity).optional()
    .describe('Smallest branch kept, as a fraction of the longest geodesic distance (default 0.1; lower finds more zones).'),
  edits: z.array(editSchema).max(R.edits.max).optional().describe('Recipe edits, applied in order.'),
  // Una clave `__proto__` no llega nunca al motor: zod la descarta (igual en el bus y en el MCP).
  names: z.record(zoneId, zoneName)
    .refine((o) => Object.keys(o).length <= R.names.max, `At most ${R.names.max} names.`)
    .optional().describe('Zone names by id (applied after the edits).'),
  bed: z.strictObject({
    widthMm: range(R.bedMm), depthMm: range(R.bedMm), heightMm: range(R.bedMm), marginMm: range(R.marginMm).optional(),
  }).optional().describe('Bed (X width, Y depth, Z height, margin per side; default margin 5 mm) to check each piece fits.'),
  meshFingerprint: plainText(64).optional().describe('meshFingerprint from a previous call: ZONES_STALE if the object changed since.'),
});

/**
 * Esquema único de la entrada de `split_by_zones`: la de `detect_zones` (la misma receta, cama y huella) más `dryRun`,
 * `detail` y las opciones de unión, marcas y fragmentos de `kura_split_for_bed` (el mismo fragmento zod,
 * `SPLIT_JOINT_OPTIONS_SHAPE`: nombres, rangos, valores por defecto y descripciones).
 */
export const SPLIT_BY_ZONES_SCHEMA = DETECT_ZONES_SCHEMA.extend({
  dryRun: z.boolean().optional().describe('true = only the plan (as detect_zones), nothing is cut.'),
  detail: z.boolean().optional().describe('true = full result (plan, joints); by default a summary.'),
  ...SPLIT_JOINT_OPTIONS_SHAPE,
  minFragmentMm3: SPLIT_JOINT_OPTIONS_SHAPE.minFragmentMm3
    .describe('A zone piece below this volume stays with its neighbor, with a warning (same default as kura_split_for_bed).'),
  onOpenPieces: z.enum(ZONES_ON_OPEN_PIECES).optional().describe(
    "If a piece is still open after the automatic repair: 'ask' (default) changes nothing and returns applied=false with " +
    "the question (open pieces, answers); 'cut' delivers every piece (open ones with a warning, their joints for glue); " +
    "'cancel' changes nothing and fails with ZONES_CUT_FAILED (reason open).",
  ),
});

export interface DetectZonesRequest {
  objectId: string;
  recipe: ZoneRecipe;
  bed?: ZoneBed;
  meshFingerprint?: string;
}

/** Petición ya validada de `split_by_zones` (ejes del motor). */
export interface SplitByZonesRequest extends DetectZonesRequest {
  dryRun: boolean;
  detail: boolean;
  execute: Omit<ZoneSplitOptions, 'onProgress' | 'cutter' | 'closeMesh'>;
}

/** Valida la petición de `detect_zones` con el esquema único (ejes del usuario) y la pasa a ejes del motor. */
export function parseDetectZones(p: RawParams): DetectZonesRequest {
  const parsed = DETECT_ZONES_SCHEMA.safeParse(p);
  if (!parsed.success) throw zodCommandError(parsed.error);
  return detectRequest(parsed.data);
}

/** La receta, la cama y la huella (ejes del usuario, ya validadas) en ejes del motor. */
function detectRequest(data: z.infer<typeof DETECT_ZONES_SCHEMA>): DetectZonesRequest {
  const { objectId, method, sensitivity, edits = [], names, bed, meshFingerprint } = data;
  return {
    objectId,
    recipe: {
      method: method ?? OPERATION_DEFAULTS.zones.method,
      sensitivity: sensitivity ?? OPERATION_DEFAULTS.zones.sensitivity,
      edits: edits.map((e) => (e.type === 'cut'
        ? { type: e.type, zone: e.zone, cut: userCutToInternal({ axis: e.axis, positionMm: e.positionMm, tiltDeg: e.tiltDeg ?? [0, 0] }) }
        : e)),
      ...(names ? { names } : {}),
    },
    // Ancho (X), fondo (Y del usuario) y alto (Z del usuario) tienen el mismo nombre en el motor.
    ...(bed ? { bed } : {}),
    ...(meshFingerprint !== undefined ? { meshFingerprint } : {}),
  };
}

/** Valida la petición de `split_by_zones` con su esquema único y la pasa a ejes del motor (conector como Dividir). */
export function parseSplitByZones(p: RawParams): SplitByZonesRequest {
  const parsed = SPLIT_BY_ZONES_SCHEMA.safeParse(p);
  if (!parsed.success) throw zodCommandError(parsed.error);
  const a = parsed.data;
  const connector = jointConnector(a, (widthMm) => {
    if (widthMm === undefined) {
      throw new CommandError('invalid-params', 'bus.error.invalidParam', { param: 'magnetWidthMm', expected: "Required with magnetShape='rect'." });
    }
    return widthMm;
  });
  return {
    ...detectRequest(a),
    dryRun: a.dryRun ?? false,
    detail: a.detail ?? false,
    execute: { ...jointExecuteOptions(a, connector), ...(a.onOpenPieces ? { onOpenPieces: a.onOpenPieces } : {}) },
  };
}

/** Informe de `detect_zones` en ejes del usuario (sin las etiquetas por triángulo). */
export interface DetectZonesReport {
  objectId: string;
  method: ZoneMethod;
  sensitivity: number;
  /** Huella de la malla en mundo: pasarla en la próxima llamada evita aplicar la receta a otra malla. */
  meshFingerprint: string;
  zones: Array<Omit<ZoneInfo, 'sizeMm'> & { sizeMm: Vec3 }>;
  boundaries: Array<Omit<ZoneBoundary, 'plane'> & { plane: { normal: Vec3; offsetMm: number } }>;
  warnings: ZoneWarning[];
  canCut: boolean;
  cutBlockers: ZonesObjectResult['cutBlockers'];
  mesh: ZoneMeshInfo;
}

/** Pasa el resultado del motor a ejes del usuario. El plano conserva su desplazamiento (el giro no lo cambia). */
export function zonesReportForUser(request: DetectZonesRequest, result: Omit<ZonesObjectResult, 'labels'>): DetectZonesReport {
  return {
    objectId: request.objectId,
    method: request.recipe.method,
    sensitivity: request.recipe.sensitivity,
    meshFingerprint: result.meshFingerprint,
    zones: result.zones.map((z) => ({ ...z, sizeMm: toUserSize(z.sizeMm) })),
    boundaries: result.boundaries.map(({ plane, ...b }) => ({ ...b, plane: { normal: toUserVector(plane.normal), offsetMm: plane.offset } })),
    warnings: result.warnings,
    canCut: result.canCut,
    cutBlockers: result.cutBlockers,
    mesh: result.mesh,
  };
}

/**
 * `detect_zones` en el proceso actual (servidor MCP sin app y referencia de las pruebas): la misma validación, el mismo
 * motor y la misma conversión que el bus de la app, que lo corre en el Worker. Con `cache`, las ediciones sobre la
 * misma malla no vuelven a detectar.
 */
export async function detectZonesInProcess(p: RawParams, getObject: (id: string) => ZonesTarget, cache?: ZonesBaseCache): Promise<DetectZonesReport> {
  const request = parseDetectZones(p);
  const result = await resolveZones(getObject(request.objectId), request.recipe, { bed: request.bed, expectFingerprint: request.meshFingerprint, cache });
  return zonesReportForUser(request, result);
}

/** Pregunta de `onOpenPieces: 'ask'`: las piezas que siguen abiertas y con qué valor de `onOpenPieces` responder. */
export interface SplitByZonesQuestion {
  reason: 'open-pieces';
  param: 'onOpenPieces';
  answers: ['cut', 'cancel'];
  pieces: Array<SplitByZonesOpenPiece & { problem: 'open' }>;
}

/**
 * Respuesta de `split_by_zones` (ejes del usuario): el plan y, si se cortó, las piezas con su zona y las uniones. Sin
 * `dryRun`, `applied` dice si la escena cambió; si no (`applied: false`), `question` dice por qué piezas se pregunta.
 */
export interface SplitByZonesResponse {
  dryRun: boolean;
  applied?: boolean;
  question?: SplitByZonesQuestion;
  plan: DetectZonesReport;
  parts?: Array<{ id: string; name: string; code?: string; zone: { id: string; name: string | null }; plate?: number; volumeMm3: number }>;
  joints?: Array<ReturnType<typeof splitJointToUser>>;
  looseDowels?: SplitByZonesResult['looseDowels'];
  plateCount?: number;
  assembly?: SplitByZonesResult['assembly'];
  sourceVolumeMm3?: number;
  /** Volumen real (mm³) si el modelo se cruza consigo mismo (p. ej. sus cáscaras se unieron antes de cortar). */
  solidVolumeMm3?: number;
}

/** La misma respuesta para la app y para el servidor sin app: `dryRun` lleva solo el plan. */
export function splitByZonesResponse(
  request: SplitByZonesRequest, out: { plan: Omit<ZonesObjectResult, 'labels'>; split?: SplitByZonesResult | SplitByZonesAsked },
): SplitByZonesResponse {
  const plan = zonesReportForUser(request, out.plan);
  const r = out.split;
  if (!r) return { dryRun: true, plan };
  if ('question' in r) {
    const pieces = r.question.pieces.map((p) => ({ ...p, problem: 'open' as const, holeSizeMm: Math.round(p.holeSizeMm * 100) / 100 }));
    return { dryRun: false, applied: false, question: { reason: 'open-pieces', param: 'onOpenPieces', answers: ['cut', 'cancel'], pieces }, plan };
  }
  return {
    dryRun: false,
    applied: true,
    plan,
    parts: r.parts.map((o, i) => ({
      id: o.id, name: o.name, code: o.metadata?.split?.code, zone: r.partZones[i], plate: o.metadata?.split?.print.plate,
      volumeMm3: signedVolumeMm3(o.mesh),
    })),
    joints: r.joints.map(splitJointToUser),
    ...(r.looseDowels.length > 0 ? { looseDowels: r.looseDowels } : {}),
    plateCount: r.plateCount,
    ...(r.assembly ? { assembly: r.assembly } : {}),
    sourceVolumeMm3: r.sourceVolumeMm3,
    ...(r.solidVolumeMm3 !== undefined ? { solidVolumeMm3: r.solidVolumeMm3 } : {}),
  };
}
