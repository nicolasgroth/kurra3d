/**
 * @file src/core/bus/splitZonesSchema.ts
 * @description Esquema único de `detect_zones` (Dividir por zonas, lote 1) para el Command Bus y el servidor MCP:
 * rangos (de `OPERATION_RANGES`), lectura y validación de la petición en ejes del usuario (X derecha, Y fondo, Z
 * arriba) y paso a ejes del motor (cortes propios y cama), y el informe de vuelta en ejes del usuario. La misma
 * conversión sirve a la app (Worker) y al servidor sin app (`detectZonesInProcess`), así que los dos responden lo
 * mismo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { OPERATION_DEFAULTS, OPERATION_RANGES, type OperationRange } from '../../engine/operationLimits';
import {
  resolveZones, ZONE_METHODS, type ZoneBed, type ZonesBaseCache, type ZoneBoundary, type ZoneEdit, type ZoneInfo, type ZoneMethod,
  type ZoneMeshInfo, type ZoneRecipe, type ZonesObjectResult, type ZonesTarget, type ZoneWarning,
} from '../../engine/zones';
import type { Vec3 } from '../../types/kura';
import { toUserSize, toUserVector, type AxisName } from '../scene/displayAxes';
import { userCutToInternal } from '../scene/splitManualCutAxes';
import { CommandError } from './commandErrors';
import { readEnum, readId, readRange, readString, type RawParams } from './commandValidation';

/** Rangos de `detect_zones` (fuente única para el bus y el servidor MCP). */
export const SPLIT_ZONES_RANGES = {
  sensitivity: OPERATION_RANGES.zones.sensitivity,
  edits: OPERATION_RANGES.zones.edits,
  mergeZones: OPERATION_RANGES.zones.mergeZones,
  nameLength: OPERATION_RANGES.zones.nameLength,
  bedMm: OPERATION_RANGES.split.bedMm,
  marginMm: OPERATION_RANGES.split.marginMm,
  cutPositionMm: OPERATION_RANGES.split.manualPositionMm,
  cutTiltDeg: OPERATION_RANGES.split.manualTiltDeg,
} as const satisfies Record<string, OperationRange>;

export { ZONE_METHODS, type ZoneMethod };
export const ZONE_EDIT_TYPES = ['merge', 'redivide', 'cut', 'rename'] as const;
export const ZONE_CUT_AXES: readonly AxisName[] = ['x', 'y', 'z'];
/** Id de zona: `z1`, `z2.1`… */
export const ZONE_ID_PATTERN = /^z\d{1,4}(\.\d{1,4}){0,8}$/;

const FIELDS = ['objectId', 'method', 'sensitivity', 'edits', 'names', 'bed', 'meshFingerprint'] as const;

export interface DetectZonesRequest {
  objectId: string;
  recipe: ZoneRecipe;
  bed?: ZoneBed;
  meshFingerprint?: string;
}

const invalid = (param: string, expected: string) => new CommandError('invalid-params', 'bus.error.invalidParam', { param, expected });

function rejectUnknown(p: RawParams, fields: readonly string[], prefix = ''): void {
  for (const key of Object.keys(p)) if (!fields.includes(key)) throw invalid(prefix + key, `one of ${fields.join(', ')}`);
}

/** Lee con `read` y, si falla, nombra el parámetro con su ruta completa (`edits[0].sensitivity`, `bed.widthMm`). */
function within<T>(prefix: string, read: () => T): T {
  try {
    return read();
  } catch (e) {
    const param = e instanceof CommandError && e.code === 'invalid-params' ? e.params.param : undefined;
    if (typeof param === 'string' && !param.startsWith(prefix)) throw invalid(prefix + param, String(e instanceof CommandError ? e.params.expected : ''));
    throw e;
  }
}

const isRecord = (v: unknown): v is RawParams => typeof v === 'object' && v !== null && !Array.isArray(v);

function readZoneId(value: unknown, param: string): string {
  if (typeof value !== 'string' || !ZONE_ID_PATTERN.test(value)) throw invalid(param, 'zone id (z1, z2.1…)');
  return value;
}

function readZoneName(value: unknown, param: string): string {
  const name = readString({ [param]: value }, SPLIT_ZONES_RANGES.nameLength.max, param);
  if (!name || name.trim().length === 0) throw invalid(param, `non-empty string (≤ ${SPLIT_ZONES_RANGES.nameLength.max})`);
  return name;
}

function readEdit(raw: unknown, i: number): ZoneEdit {
  const at = `edits[${i}].`;
  if (!isRecord(raw)) throw invalid(`edits[${i}]`, 'object');
  const type = within(at, () => readEnum(raw, ZONE_EDIT_TYPES, 'type'));
  if (!type) throw invalid(`${at}type`, ZONE_EDIT_TYPES.join(' | '));
  switch (type) {
    case 'merge': {
      rejectUnknown(raw, ['type', 'zones'], at);
      const zones = raw.zones;
      const r = SPLIT_ZONES_RANGES.mergeZones;
      if (!Array.isArray(zones) || zones.length < r.min || zones.length > r.max) throw invalid(`${at}zones`, `${r.min}–${r.max} zone ids`);
      return { type, zones: zones.map((z, k) => readZoneId(z, `${at}zones[${k}]`)) };
    }
    case 'redivide': {
      rejectUnknown(raw, ['type', 'zone', 'sensitivity'], at);
      const sensitivity = within(at, () => readRange(raw, SPLIT_ZONES_RANGES.sensitivity, 'sensitivity'));
      return { type, zone: readZoneId(raw.zone, `${at}zone`), ...(sensitivity !== undefined ? { sensitivity } : {}) };
    }
    case 'cut': {
      rejectUnknown(raw, ['type', 'zone', 'axis', 'positionMm', 'tiltDeg'], at);
      const axis = within(at, () => readEnum(raw, ZONE_CUT_AXES, 'axis'));
      const positionMm = within(at, () => readRange(raw, SPLIT_ZONES_RANGES.cutPositionMm, 'positionMm'));
      if (!axis) throw invalid(`${at}axis`, 'x | y | z');
      if (positionMm === undefined) throw invalid(`${at}positionMm`, 'number (mm)');
      const tilt = raw.tiltDeg ?? [0, 0];
      const t = SPLIT_ZONES_RANGES.cutTiltDeg;
      if (!Array.isArray(tilt) || tilt.length !== 2 || !tilt.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= t.min && v <= t.max)) {
        throw invalid(`${at}tiltDeg`, `[a, b] in ${t.min}–${t.max}°`);
      }
      return { type, zone: readZoneId(raw.zone, `${at}zone`), cut: userCutToInternal({ axis, positionMm, tiltDeg: [tilt[0], tilt[1]] }) };
    }
    case 'rename':
      rejectUnknown(raw, ['type', 'zone', 'name'], at);
      return { type, zone: readZoneId(raw.zone, `${at}zone`), name: readZoneName(raw.name, `${at}name`) };
  }
}

function readBed(raw: unknown): ZoneBed | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!isRecord(raw)) throw invalid('bed', 'object');
  rejectUnknown(raw, ['widthMm', 'depthMm', 'heightMm', 'marginMm'], 'bed.');
  const size = (key: string) => {
    const v = within('bed.', () => readRange(raw, SPLIT_ZONES_RANGES.bedMm, key));
    if (v === undefined) throw invalid(`bed.${key}`, 'number (mm)');
    return v;
  };
  const marginMm = within('bed.', () => readRange(raw, SPLIT_ZONES_RANGES.marginMm, 'marginMm'));
  // Ancho (X), fondo (Y del usuario) y alto (Z del usuario) tienen el mismo nombre en el motor.
  return { widthMm: size('widthMm'), depthMm: size('depthMm'), heightMm: size('heightMm'), ...(marginMm !== undefined ? { marginMm } : {}) };
}

/** Lee y valida la petición de `detect_zones` (ejes del usuario) y la pasa a ejes del motor. */
export function parseDetectZones(p: RawParams): DetectZonesRequest {
  rejectUnknown(p, FIELDS);
  const objectId = readId(p, 'objectId');
  if (!objectId) throw invalid('objectId', 'id');
  const rawEdits = p.edits ?? [];
  const maxEdits = SPLIT_ZONES_RANGES.edits.max;
  if (!Array.isArray(rawEdits) || rawEdits.length > maxEdits) throw invalid('edits', `array (≤ ${maxEdits})`);
  let names: Record<string, string> | undefined;
  if (p.names !== undefined) {
    if (!isRecord(p.names) || Object.keys(p.names).length > maxEdits) throw invalid('names', `object zone id → name (≤ ${maxEdits})`);
    names = Object.fromEntries(Object.entries(p.names).map(([zone, name]) => [readZoneId(zone, 'names'), readZoneName(name, `names.${zone}`)]));
  }
  const meshFingerprint = p.meshFingerprint === undefined ? undefined : readString(p, 64, 'meshFingerprint');
  const bed = readBed(p.bed);
  return {
    objectId,
    recipe: {
      method: readEnum(p, ZONE_METHODS, 'method') ?? OPERATION_DEFAULTS.zones.method,
      sensitivity: readRange(p, SPLIT_ZONES_RANGES.sensitivity, 'sensitivity') ?? OPERATION_DEFAULTS.zones.sensitivity,
      edits: rawEdits.map(readEdit),
      ...(names ? { names } : {}),
    },
    ...(bed ? { bed } : {}),
    ...(meshFingerprint !== undefined ? { meshFingerprint } : {}),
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
export function zonesReportForUser(request: DetectZonesRequest, result: ZonesObjectResult): DetectZonesReport {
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
