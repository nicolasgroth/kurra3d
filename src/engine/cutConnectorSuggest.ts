/**
 * @file src/engine/cutConnectorSuggest.ts
 * @description Valores recomendados y comprobación de conectores del corte por plano para la pieza real:
 * calcula (con el mismo cálculo de islas y zona segura de `cutConnectorLayout.ts`) unas medidas que
 * caben en la sección por el plano elegido, el máximo de cada medida con las demás como están y el rango del
 * desplazamiento según la extensión de la pieza en el eje. `checkCutConnectors` responde todo lo que
 * necesita el panel con una sola conversión de la malla (es la tarea del Worker). Cada comprobación guarda
 * sus cortes (`CutSections`) mientras dura. Funciones puras salvo por el motor WASM.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import type { CutConnectorType, SceneObject, Vec3 } from '../types/kura';
import {
  CONNECTOR_DEPTH_RANGE_MM,
  CONNECTOR_MIN_WALL_MM,
  CONNECTOR_SIZE_RANGE_MM,
  recommendedExceptTyped,
  sameExcept,
  type ConnectorMeasure,
  type ConnectorMeasures,
} from './cutConnectorChecks';
import { layoutForCut } from './cutConnectorLayout';
import { CutSections } from './cutConnectorSections';
import { OPERATION_RANGES } from './operationLimits';
import { initManifoldEngine, meshDataToManifold } from './manifoldKernel';
import { applyTransformToMesh } from './primitives';

type Axis = 'x' | 'y' | 'z';
type ConnectorKind = Exclude<CutConnectorType, 'none'>;
/** Lo que se necesita de un objeto para cortarlo: su malla y dónde está. */
export type CutPiece = Pick<SceneObject, 'mesh' | 'position' | 'rotation' | 'scale'>;

/** Tamaño y cantidad por defecto que se intentan antes de reducir. */
const DEFAULT_SIZE_MM = 4;
const DEFAULT_DEPTH_MM = 6;
const DEFAULT_COUNT = 2;
const SIZE_LADDER_MM = [DEFAULT_SIZE_MM, 3, 2, 1.5, 1, CONNECTOR_SIZE_RANGE_MM.min];
const MAX_COUNT = OPERATION_RANGES.cut.connectorCount.max;
/** Margen para que el plano no quede exactamente en el borde de la pieza. */
const PLANE_EDGE_MM = 0.2;

/** Rango del desplazamiento (mm, respecto del centro de la pieza) en el eje dado. */
export function cutOffsetRange(obj: CutPiece, axis: Axis): { min: number; max: number } {
  const world = applyTransformToMesh(obj.mesh, obj.position, obj.rotation, obj.scale);
  const idx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = idx; i < world.positions.length; i += 3) {
    lo = Math.min(lo, world.positions[i]);
    hi = Math.max(hi, world.positions[i]);
  }
  if (!Number.isFinite(lo)) return { min: 0, max: 0 };
  const half = Math.max(0, (hi - lo) / 2 - PLANE_EDGE_MM);
  return { min: -half, max: half };
}

/** Zonas (islas) de la sección que corta el plano y cuántas quedan lisas, para pegar. */
export interface CutZones {
  total: number;
  /** No cabe ningún conector. */
  skipped: number;
  /** Cabría uno, pero no alcanza la cantidad pedida. Solo viene si hay alguna. */
  unfilled?: number;
}

/** Recomendación de conectores para un plano concreto. */
export interface CutConnectorSuggestion {
  /** `false` si en esta sección no cabe ningún conector (ni de 0,5 mm). */
  feasible: boolean;
  size: number;
  depth: number;
  count: number;
  /** Centros (mundo) donde el corte pondrá los conectores sugeridos; vacío si no es factible. */
  centers: Vec3[];
  /** Zonas del corte con los conectores sugeridos; `null` si no es factible. */
  zones: CutZones | null;
}

/** Parámetros de un conector a comprobar. */
export interface CutConnectorFitParams {
  size: number;
  depth: number;
  tolerance: number;
  count: number;
}

const round1 = (n: number) => Math.floor(n * 10 + 1e-6) / 10;

/** Dónde van los conectores y qué zonas del corte cubren. */
interface ConnectorPlacement {
  centers: Vec3[];
  zones: CutZones;
}

/** Lo que se puede preguntar sobre la sección de una pieza por un plano. */
interface SectionProbe {
  /** Material (mm) desde el plano hacia la mitad que recibe el alojamiento. */
  available: number;
  /** Cuántos conectores caben con esas medidas, hasta el tope de la operación. */
  roomFor: (p: Omit<CutConnectorFitParams, 'count'>) => number;
  fits: (p: CutConnectorFitParams) => boolean;
  /** Dónde pondría el corte esos conectores; `null` si no caben. */
  placementFor: (p: CutConnectorFitParams) => ConnectorPlacement | null;
}

/** Prepara el manifold mundial y el plano; entrega el comprobador y limpia al terminar. */
async function withSection<T>(
  obj: CutPiece,
  axis: Axis,
  offset: number,
  type: ConnectorKind,
  run: (probe: SectionProbe) => T
): Promise<T | null> {
  const wasm = await initManifoldEngine();
  const world = applyTransformToMesh(obj.mesh, obj.position, obj.rotation, obj.scale);
  let manifold: Manifold | null = null;
  let sections: CutSections | null = null;
  try {
    manifold = meshDataToManifold(wasm, world);
    const bbox = manifold.boundingBox();
    const idx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    const cutCoord = (bbox.min[idx] + bbox.max[idx]) * 0.5 + offset;
    const available = bbox.max[idx] - cutCoord;
    if (!(cutCoord > bbox.min[idx] && cutCoord < bbox.max[idx])) return null;
    const m = manifold;
    const cached = (sections = new CutSections(m, axis));
    const layoutOf = ({ size, depth, tolerance, count }: CutConnectorFitParams) => {
      const depthWithWall = Math.max(0.8, depth + tolerance) + CONNECTOR_MIN_WALL_MM;
      if (depthWithWall > available) return null;
      return layoutForCut(m, axis, cutCoord, { type, size, depth, tolerance, count }, CONNECTOR_MIN_WALL_MM, cached);
    };
    const placementFor = (p: CutConnectorFitParams): ConnectorPlacement | null => {
      const layout = layoutOf(p);
      if (!layout || layout.skippedIslands >= layout.islands || !layout.enoughRoom) return null;
      return { centers: layout.centers, zones: { total: layout.islands, skipped: layout.skippedIslands, ...(layout.unfilledIslands > 0 && { unfilled: layout.unfilledIslands }) } };
    };
    // Una sola ubicación con el tope de conectores responde para cualquier cantidad: el orden de los puntos es el mismo.
    const known = new Map<string, number>();
    const roomFor = (p: Omit<CutConnectorFitParams, 'count'>): number => {
      const key = `${p.size}|${p.depth}|${p.tolerance}`;
      let room = known.get(key);
      if (room === undefined) {
        room = Math.min(MAX_COUNT, layoutOf({ ...p, count: MAX_COUNT })?.capacity ?? 0);
        known.set(key, room);
      }
      return room;
    };
    return run({ available, roomFor, fits: (p) => roomFor(p) >= p.count, placementFor });
  } finally {
    sections?.dispose();
    manifold?.delete();
  }
}

/** Mayor valor de `[lo, hi]` (a 0,1 mm) para el que `ok` es verdadero; `null` si ni `lo` cabe. */
function largest(lo: number, hi: number, ok: (v: number) => boolean): number | null {
  if (!ok(lo)) return null;
  if (ok(hi)) return hi;
  let a = lo;
  let b = hi;
  // Hasta 14 bisecciones: resolución < 0,1 mm aun con el tope de 500 mm de operationLimits.
  for (let i = 0; i < 14 && b - a > 0.1; i++) {
    const mid = (a + b) / 2;
    if (ok(mid)) a = mid;
    else b = mid;
  }
  return round1(a);
}

/** En esta sección no cabe ni el conector más chico. */
const NOTHING_FITS: CutConnectorSuggestion = {
  feasible: false,
  size: CONNECTOR_SIZE_RANGE_MM.min,
  depth: CONNECTOR_DEPTH_RANGE_MM.min,
  count: 1,
  centers: [],
  zones: null,
};

/** Busca la combinación recomendada de una sección. */
function suggestFor({ available, fits, placementFor }: SectionProbe, tolerance: number): CutConnectorSuggestion {
  const minSize = CONNECTOR_SIZE_RANGE_MM.min;
  const minDepth = CONNECTOR_DEPTH_RANGE_MM.min;
  const depthCap = Math.min(
    CONNECTOR_DEPTH_RANGE_MM.max,
    round1(available - CONNECTOR_MIN_WALL_MM - tolerance)
  );
  if (depthCap < minDepth || !fits({ size: minSize, depth: minDepth, tolerance, count: 1 })) return NOTHING_FITS;

  // Combinación usual: dos conectores de tamaño decreciente; cada tamaño con la mayor profundidad
  // (hasta la usual) que cabe. Se acepta el primero con al menos 3 mm de encastre; si ninguno llega,
  // el de mayor profundidad.
  const depthTop = Math.min(DEFAULT_DEPTH_MM, depthCap);
  const goodDepth = Math.min(3, depthTop);
  let pick: ConnectorMeasures | null = null;
  let fallback: ConnectorMeasures | null = null;
  search: for (const count of [DEFAULT_COUNT, 1]) {
    for (const size of SIZE_LADDER_MM) {
      const depth = largest(minDepth, depthTop, (d) => fits({ size, depth: d, tolerance, count }));
      if (depth === null) continue;
      if (depth >= goodDepth) {
        pick = { size, depth, count };
        break search;
      }
      if (!fallback || depth > fallback.depth) fallback = { size, depth, count };
    }
  }
  const best = pick ?? fallback ?? { size: minSize, depth: minDepth, count: 1 };
  const placed = placementFor({ ...best, tolerance });
  return { feasible: true, ...best, centers: placed?.centers ?? [], zones: placed?.zones ?? null };
}

/**
 * Recomienda tamaño, profundidad y cantidad de conectores que caben en la sección real de `obj`
 * por el plano `axis`/`offset`. Devuelve `null` si el plano
 * queda fuera de la pieza.
 */
export async function suggestCutConnectors(
  obj: CutPiece,
  axis: Axis,
  offset: number,
  options: { type?: ConnectorKind; tolerance?: number } = {}
): Promise<CutConnectorSuggestion | null> {
  return withSection(obj, axis, offset, options.type ?? 'dowel', (probe) => suggestFor(probe, options.tolerance ?? 0.25));
}

/** Comprueba si los parámetros actuales caben en la sección real (misma regla que el corte). */
export async function checkCutConnectorFit(
  obj: CutPiece,
  axis: Axis,
  offset: number,
  type: ConnectorKind,
  params: CutConnectorFitParams
): Promise<boolean | null> {
  return withSection(obj, axis, offset, type, ({ fits }) => fits(params));
}

/**
 * Centros (mundo) donde el corte pondrá los conectores con estos parámetros; `[]` si no caben y
 * `null` si el plano queda fuera de la pieza. Usa la misma ubicación que `planeCutWithConnectors`.
 */
export async function cutConnectorCenters(
  obj: CutPiece,
  axis: Axis,
  offset: number,
  type: ConnectorKind,
  params: CutConnectorFitParams
): Promise<Vec3[] | null> {
  return withSection(obj, axis, offset, type, ({ placementFor }) => placementFor(params)?.centers ?? []);
}

/** Máximo de cada medida con las otras dos (y la holgura) como están; `null` si con ellas no cabe ningún valor. */
export type ConnectorLimits = Record<ConnectorMeasure, number | null>;

/** Valores por unidad que admite cada campo: el tamaño se escribe como diámetro a 0,1 mm, es decir, radio a 0,05. */
const FIELD_STEPS = { size: 20, depth: 10 } as const;

/** Máximos ya calculados en este mismo plano y las medidas para las que valen. */
export interface KnownLimits {
  values: CutConnectorFitParams;
  limits: ConnectorLimits;
}

/** Mayor entero de `[lo, hi]` que cumple `ok`, mirando primero alrededor de `hint` si lo hay; `null` si no cumple ni `lo`. */
function largestStep(lo: number, hi: number, hint: number | null, ok: (step: number) => boolean): number | null {
  if (!ok(lo)) return null;
  let fits = lo;
  let fails = hi + 1;
  const probe = (step: number) => {
    if (step <= fits || step >= fails) return;
    if (ok(step)) fits = step;
    else fails = step;
  };
  if (hint !== null) {
    probe(hint);
    probe(hint + 1);
  }
  while (fails - fits > 1) probe(Math.floor((fits + fails) / 2));
  return fits;
}

/**
 * Los máximos para estas medidas, sobre los mismos valores que se pueden escribir. Si las medidas caben, ninguno queda
 * por debajo de ellas. El máximo de una medida solo depende de las otras: si en `known` son
 * las mismas, vale tal cual; si no, sirve de punto de partida.
 */
function limitsFor({ available, fits, roomFor }: SectionProbe, values: CutConnectorFitParams, known?: KnownLimits): ConnectorLimits {
  const valuesFit = fits(values);
  const limit = (measure: 'size' | 'depth', min: number, max: number): number | null => {
    const before = known?.limits[measure] ?? null;
    if (known && sameExcept(measure, known.values, values)) return valuesFit ? Math.max(before ?? 0, values[measure]) : before;
    const steps = FIELD_STEPS[measure];
    const step = (value: number) => Math.round(value * steps);
    const found = largestStep(
      step(valuesFit ? values[measure] : min), Math.floor(max * steps + 1e-6), before === null ? null : step(before),
      (s) => fits({ ...values, [measure]: s / steps }),
    );
    return found === null ? null : found / steps;
  };
  return {
    size: limit('size', CONNECTOR_SIZE_RANGE_MM.min, CONNECTOR_SIZE_RANGE_MM.max),
    depth: limit('depth', CONNECTOR_DEPTH_RANGE_MM.min, Math.min(CONNECTOR_DEPTH_RANGE_MM.max, available - CONNECTOR_MIN_WALL_MM - values.tolerance)),
    count: roomFor(values) || null,
  };
}

/** Lo que el panel de Corte necesita saber de un plano. */
export interface CutConnectorCheckInput {
  piece: CutPiece;
  axis: Axis;
  offset: number;
  type: ConnectorKind;
  /** Valores del panel; si se pide sugerencia, de aquí solo se usa la holgura (y el resto si no cabe nada), salvo las medidas de `typed`. */
  params: CutConnectorFitParams;
  /** Buscar además los valores recomendados. */
  suggest: boolean;
  /** Con `suggest`: medidas que escribió el usuario. Se comprueban como están en `params`, junto a las recomendadas para el resto. */
  typed?: readonly ConnectorMeasure[];
  /** Últimos máximos conocidos de este mismo lugar y tipo de conector. */
  known?: KnownLimits;
}

/** Con una sugerencia factible, `fits`, `centers` y `zones` son los de los valores sugeridos, con las medidas de `typed` como las escribió el usuario. */
export interface CutConnectorCheck {
  /** `null` si no se pidió. */
  suggestion: CutConnectorSuggestion | null;
  fits: boolean;
  /** Dónde pondrá el corte los conectores (mundo); vacío si no caben. */
  centers: Vec3[];
  /** Zonas del corte y cuántas quedarán sin conector; `null` si no caben. */
  zones: CutZones | null;
  /** Máximos para las medidas comprobadas (las mismas de `fits`); `null` si en esta sección no cabe ningún conector. */
  limits: ConnectorLimits | null;
}

/**
 * Sugerencia, máximos, cabida y centros de un plano con una sola conversión de la malla: lo mismo que
 * `suggestCutConnectors`, `checkCutConnectorFit` y `cutConnectorCenters` por separado. `null` si el plano
 * queda fuera de la pieza. En una sección detallada los máximos cuestan más que todo lo demás: `onAnswer` recibe antes lo
 * que hace falta para cortar, con `limits: null`.
 */
export async function checkCutConnectors(input: CutConnectorCheckInput, onAnswer?: (check: CutConnectorCheck) => void): Promise<CutConnectorCheck | null> {
  const { piece, axis, offset, type, params } = input;
  return withSection(piece, axis, offset, type, (probe) => {
    const suggestion = input.suggest ? suggestFor(probe, params.tolerance) : null;
    const values = suggestion?.feasible ? { ...recommendedExceptTyped(suggestion, params, input.typed), tolerance: params.tolerance } : params;
    const placed = probe.placementFor(values);
    const centers = placed?.centers ?? [];
    const check: CutConnectorCheck = { suggestion, fits: centers.length > 0, centers, zones: placed?.zones ?? null, limits: null };
    if (suggestion?.feasible === false) return check;
    onAnswer?.(check);
    return { ...check, limits: limitsFor(probe, values, input.known) };
  });
}
