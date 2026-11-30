/**
 * @file src/core/bus/sectionViewSchema.ts
 * @description Validación de los comandos del módulo Vista de corte (`kura.section-view`), pura y sin store; fuente
 * única de rangos para el bus y el servidor MCP. `set_section_view`: encender o apagar la vista, orientación
 * (horizontal, de frente, de lado o inclinado), posición a lo largo del eje en mm (ejes del usuario), inclinación
 * (0–90°), giro (0–359°), invertir el lado y rellenar la sección; `heightMm` sigue valiendo como antes (plano
 * horizontal a esa altura). `measure_section`: el plano a medir y, si se piden, las piezas. Al menos un campo;
 * claves desconocidas, tipos incorrectos, valores fuera de rango o combinaciones contradictorias son `invalid-params`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { OperationRange } from '../../engine/operationLimits';
import { SECTION_ORIENTATIONS, type SectionOrientation } from '../../engine/section/sectionPlane';
import { CommandError } from './commandErrors';
import { readBoolean, readEnum, readIds, readRange, type RawParams } from './commandValidation';
import { MAX_ABS_COORDINATE } from './transformLimits';

/** Rangos de la vista de corte (fuente única para el bus y el servidor MCP). */
export const SECTION_VIEW_RANGES = {
  /** Altura del plano horizontal sobre la cama, en mm: de la cama al tope de coordenadas. */
  heightMm: { min: 0, max: MAX_ABS_COORDINATE },
  /** Posición del plano a lo largo de su eje (ejes del usuario), en mm. */
  positionMm: { min: -MAX_ABS_COORDINATE, max: MAX_ABS_COORDINATE },
  /** Inclinación del plano inclinado: 0° horizontal, 90° vertical. */
  tiltDeg: { min: 0, max: 90 },
  /** Giro del plano inclinado alrededor de Z del usuario, desde X hacia Y. */
  turnDeg: { min: 0, max: 359 },
} as const satisfies Record<string, OperationRange>;

export { SECTION_ORIENTATIONS, type SectionOrientation };

const SET_FIELDS = ['enabled', 'heightMm', 'orientation', 'positionMm', 'tiltDeg', 'turnDeg', 'flipped', 'fill'] as const;
const MEASURE_FIELDS = ['orientation', 'positionMm', 'tiltDeg', 'turnDeg', 'objectIds'] as const;

export interface SectionViewPatch {
  enabled?: boolean;
  orientation?: SectionOrientation;
  positionMm?: number;
  tiltDeg?: number;
  turnDeg?: number;
  flipped?: boolean;
  fill?: boolean;
}

export interface MeasureSectionRequest {
  orientation: SectionOrientation;
  positionMm: number;
  tiltDeg: number;
  turnDeg: number;
  /** Piezas a medir; sin ellas, todas las visibles. */
  objectIds?: string[];
}

const invalid = (param: string, expected: string) => new CommandError('invalid-params', 'bus.error.invalidParam', { param, expected });

function rejectUnknown(p: RawParams, fields: readonly string[]): void {
  for (const key of Object.keys(p)) if (!fields.includes(key)) throw invalid(key, `one of ${fields.join(', ')}`);
}

const defined = <T extends object>(o: T): Partial<T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

/** Cambio pedido a la vista de corte. `heightMm` es el plano horizontal a esa altura (como antes del lote 2). */
export function parseSetSectionView(p: RawParams): SectionViewPatch {
  rejectUnknown(p, SET_FIELDS);
  const heightMm = readRange(p, SECTION_VIEW_RANGES.heightMm, 'heightMm');
  const orientation = readEnum(p, SECTION_ORIENTATIONS, 'orientation');
  const positionMm = readRange(p, SECTION_VIEW_RANGES.positionMm, 'positionMm');
  if (heightMm !== undefined && positionMm !== undefined) throw invalid('heightMm', 'heightMm or positionMm, not both');
  if (heightMm !== undefined && orientation !== undefined && orientation !== 'horizontal') {
    throw invalid('heightMm', "only with orientation 'horizontal' (use positionMm)");
  }
  const patch = defined({
    enabled: readBoolean(p, 'enabled'),
    orientation: heightMm !== undefined ? 'horizontal' : orientation,
    positionMm: heightMm ?? positionMm,
    tiltDeg: readRange(p, SECTION_VIEW_RANGES.tiltDeg, 'tiltDeg'),
    turnDeg: readRange(p, SECTION_VIEW_RANGES.turnDeg, 'turnDeg'),
    flipped: readBoolean(p, 'flipped'),
    fill: readBoolean(p, 'fill'),
  } satisfies SectionViewPatch);
  if (Object.keys(patch).length === 0) throw invalid('params', `at least one of ${SET_FIELDS.join(', ')}`);
  return patch;
}

/** Plano y piezas de `measure_section`. La posición es obligatoria; orientación horizontal y ángulos 0 por defecto. */
export function parseMeasureSection(p: RawParams): MeasureSectionRequest {
  rejectUnknown(p, MEASURE_FIELDS);
  const positionMm = readRange(p, SECTION_VIEW_RANGES.positionMm, 'positionMm');
  if (positionMm === undefined) throw invalid('positionMm', 'number (mm along the plane axis)');
  const objectIds = readIds(p, 'objectIds');
  return {
    orientation: readEnum(p, SECTION_ORIENTATIONS, 'orientation') ?? 'horizontal',
    positionMm,
    tiltDeg: readRange(p, SECTION_VIEW_RANGES.tiltDeg, 'tiltDeg') ?? 0,
    turnDeg: readRange(p, SECTION_VIEW_RANGES.turnDeg, 'turnDeg') ?? 0,
    ...(objectIds ? { objectIds } : {}),
  };
}
