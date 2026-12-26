/**
 * @file src/engine/engineErrors.ts
 * @description Errores y avisos tipados del motor geométrico de Kurra Studio. Cada error lleva un
 * código estable (`EngineErrorCode`) y parámetros numéricos; el mensaje se resuelve por i18n
 * (`engineError.<código>` / `engineWarning.<código>`) en los 6 idiomas; un error con `reason` usa el texto propio
 * de ese motivo (`engineError.<código>.<motivo>`) si existe. `message` queda en
 * español para compatibilidad con los consumidores que solo muestran `err.message`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t, type TranslationKey } from '../i18n';
import { TRANSLATIONS_ES } from '../i18n/translations';
import type { LanguageCode } from '../types/kura';
import { isInOperationRange, type OperationRange } from './operationLimits';

/** Códigos de error estables del motor. */
export const ENGINE_ERROR_CODES = [
  'INVALID_PARAMETER',
  'BOOLEAN_EMPTY_RESULT',
  'HOLLOW_WALL_TOO_THICK',
  'HOLLOW_WALL_BREACH',
  'MOLD_SEALED_CAVITY',
  'MOLD_CORE_EMPTY',
  'MOLD_CORE_OUTSIDE',
  'THREAD_INVALID_PITCH',
  'CUT_CONNECTOR_TOO_LARGE',
  'CUT_CONNECTORS_OVERLAP',
  'CUT_CONNECTOR_TOO_DEEP',
  'PROJECTION_EMPTY_TEXT',
  'PROJECTION_OUT_OF_BOUNDS',
  'PROJECTION_TOO_DEEP',
  'PROJECTION_NO_EFFECT',
  'PROJECTION_NON_MANIFOLD',
  'PROJECTION_COINCIDENT',
  'IMAGE_BUFFER_INVALID',
  'IMAGE_NO_FOREGROUND',
  'IMAGE_SIZE_TOO_SMALL',
  'SEGMENTATION_STALE',
  'SEGMENTATION_REGION_INVALID',
  'SVG_NO_CONTOURS',
  'SVG_STROKES_ONLY',
  'SVG_ZERO_AREA',
  'HULL_NO_INPUT',
  'REFERENCE_NOT_ALLOWED',
  'ENGINE_NOT_READY',
  // La memoria del WASM no pudo crecer durante la operación: su resultado se descarta y el módulo se reinstancia.
  'ENGINE_OUT_OF_MEMORY',
  'ERASE_REMOVED_ALL',
  'PRIMITIVE_UNSUPPORTED',
  'PROJECTION_EMPTY_SVG',
  'GLB_EXPORT_FAILED',
  'MESH_EMPTY',
  'MESH_INVALID',
  'CUT_PLANE_OUTSIDE',
  'TEXT_GLYPH_MISSING',
  'SPLIT_TOO_MANY_PIECES',
  'SPLIT_AXIS_BLOCKED',
  'SPLIT_MANUAL_CUTS_CROSS',
  'MESH_REPAIR_FAILED',
  // Reparar quitaría todas las partes (todas son restos sin volumen o abiertos): la malla queda como estaba.
  'MESH_REPAIR_EMPTY',
  'HOLLOW_NO_CAVITY',
  'HOLLOW_INEFFECTIVE',
  'FIT_ALTERNATIVE_UNAVAILABLE',
  'SMOOTH_DAMAGE',
  // Dividir por zonas: receta de otra malla, id de zona desconocido (en una edición o en los nombres), unión de zonas
  // no vecinas o con una zona repetida, corte que no parte la zona o que deja un lado bajo el 1 %, limpieza que no
  // converge.
  'ZONES_STALE',
  'ZONES_UNKNOWN_ZONE',
  'ZONES_UNKNOWN_NAMED_ZONE',
  'ZONES_NOT_ADJACENT',
  'ZONES_MERGE_REPEATED',
  'ZONES_CUT_OUTSIDE',
  'ZONES_CUT_TOO_SMALL',
  'ZONES_CLEANUP_FAILED',
  // Dividir por zonas, corte: zonas en ciclo, una sola zona (nada que cortar) y corte que falla (estado de Manifold o
  // volúmenes que no cuadran); en los tres la escena queda sin cambios.
  'ZONES_CYCLE',
  'ZONES_SINGLE',
  'ZONES_CUT_FAILED',
] as const;

export type EngineErrorCode = (typeof ENGINE_ERROR_CODES)[number];

/**
 * Avisos del orificio de drenaje, para no cortar una pata, una columna, un tallo o un cuello: se corrió al lado (`count`), quedó
 * más arriba (`height`) o no se hizo (`radius`); los dos últimos con `maxRadius`, el que sí sirve (0: ninguno, o no se
 * supo si no hay `reason`). THINNED: se hizo, y a una parte le queda `left` % de su sección. POOLS: se hizo, y otras
 * zonas bajas del hueco (`count`, `pooledMm3`) no se vacían por él.
 */
export const HOLLOW_DRAIN_CODES = [
  'HOLLOW_DRAIN_MOVED', 'HOLLOW_DRAIN_ABOVE', 'HOLLOW_DRAIN_SKIPPED', 'HOLLOW_DRAIN_THINNED', 'HOLLOW_DRAIN_POOLS',
] as const;

/** Códigos de aviso (la operación se completó, pero con un ajuste que el usuario debe conocer). */
export const ENGINE_WARNING_CODES = [
  'REFINE_LENGTH_CLAMPED',
  'REFINE_NO_CHANGE',
  'REFINE_SMOOTH_REVERTED',
  'HOLLOW_COARSE_GRID',
  'HOLLOW_SHELLS_MERGED',
  'HOLLOW_SELF_INTERSECTING',
  'HOLLOW_POCKETS_FILLED',
  ...HOLLOW_DRAIN_CODES,
  'SPLIT_COLOR_NON_MANIFOLD',
  'SPLIT_COLOR_ABSORBED',
  'SPLIT_COLOR_MESH_DEFECTS',
  'SPLIT_COLOR_PART_REPAIRED',
  'SIMPLIFY_VOLUME_CHANGED',
  'SIMPLIFY_GENUS_CHANGED',
  'CUT_CONNECTOR_ISLAND_SKIPPED',
  'CUT_CONNECTOR_ISLAND_UNFILLED',
  'MOLD_SPOUT_REDUCED',
  'IMPORT_NORMALS_FLIPPED',
  'BOOLEAN_NO_EFFECT',
  // Con esa holgura la rosca casi no agarra (`clearanceMm`, `percent`, `maxClearanceMm`); con `reason: 'pierced'`, además
  // atraviesa la tuerca.
  'THREAD_LOW_GRIP',
  'IMPORT_NORMALS_INCONSISTENT',
  // El OBJ nombra archivos de materiales que no venían en el lote (`name`, `file`, `count`): sin ellos no hay colores, o
  // solo una parte (`reason: 'partial'`).
  'IMPORT_MATERIALS_MISSING',
  'SPLIT_JOINT_NO_CONNECTOR',
  'SPLIT_CONNECTOR_REDUCED',
  'SPLIT_LABEL_SKIPPED',
  'SPLIT_EMPTY_CELLS',
  'SPLIT_FRAGMENT_KEPT',
  'SPLIT_FRAGMENT_MERGED',
  'SPLIT_FRAGMENTS_DISCARDED',
  'SPLIT_PIECES_OVERLAP',
  'SPLIT_SHELLS_UNITED',
  'SPLIT_SHELLS_NOT_UNITED',
  'SPLIT_SHELLS_INVERTED',
  // Huecos interiores que se cruzan dentro de una misma parte (`count`): el volumen que se informa es aproximado.
  'CAVITIES_CROSSED',
  // Separar cuerpos o por color: las partes se cruzan y juntas suman más volumen que el modelo (`count`, `extraMm3`).
  'PARTS_OVERLAP',
  // La operación dejó piezas sin edición por parámetros (`count`, `names`, `ids`): solo en la respuesta del bus y del MCP.
  'PARAMETERS_LOST',
  // Exportar con un negativo sin aplicar que toca la pieza: sale sin ese hueco (`count`, `names`, `ids` de los negativos;
  // `pieceCount`, `pieces`); con `reason: 'unsure'`, solo se sabe al aplicar la resta.
  'EXPORT_NEGATIVE_NOT_APPLIED',
  'SPLIT_PLANE_THIN_SECTION',
  'SPLIT_JOINT_GLUE_ONLY',
  'SPLIT_GLUE_SUMMARY',
  'SPLIT_SURFACE_CHANGE_UNUSED',
  'ASSEMBLY_VOLUME_MISMATCH',
  'ASSEMBLY_INTERFERENCE',
  'ASSEMBLY_GAP',
  'ASSEMBLY_CONNECTOR_CLASH',
  'ASSEMBLY_BLOCKED',
  'ASSEMBLY_JOINT_GLUED_FOR_ORDER',
  'ASSEMBLY_JOINT_GLUED_FOR_CLASH',
  'ASSEMBLY_WEAK_JOINT',
  'SPLIT_LAP_NOT_PRINTABLE',
  'SPLIT_LABEL_DEPTH_CLAMPED',
  'ASSEMBLY_JOINT_TYPE_CHANGED',
  'SPLIT_JOINT_PARTIAL_GLUE',
  'SPLIT_JOINT_MESH_OPEN',
  'SPLIT_PART_NOT_CLOSED',
  'SPLIT_CONNECTOR_REINFORCED',
  'SPLIT_CONNECTOR_DEPTH_REDUCED',
  'SPLIT_JOINT_WEAK',
  'SPLIT_LABEL_DOTS',
  'MESH_WELDED_IMPLICITLY',
  'REPAIR_HOLES_LEFT',
  'REPAIR_LARGE_HOLES_FILLED',
  // Reparar cambió más de 1 % el volumen de una malla que ya estaba cerrada (antes, después y porcentaje).
  'REPAIR_VOLUME_CHANGED',
  'SPLIT_PART_REPAIRED',
  'SPLIT_HEAVY_MESH',
  'SMOOTH_STRENGTH_REDUCED',
  'SMOOTH_VOLUME_CHANGED',
  'SMOOTH_NO_EFFECT',
  'SMOOTH_ALREADY_SMOOTH',
  'SPLIT_MAGNET_NO_ROOM',
  'SPLIT_MAGNET_REDUCED',
  'SPLIT_MAGNET_NO_ROOM_BLOCK',
  'SPLIT_MANUAL_PIECE_TOO_BIG',
  'SPLIT_MANUAL_PIECE_THIN',
  'SPLIT_MANUAL_TILT_GLUE',
  'SPLIT_MANUAL_TILT_GLUED',
  'SPLIT_PREVIEW_SKIPPED',
  'SPLIT_PREVIEW_NARROW_JOINTS',
  'SPLIT_DOVETAIL_BLIND',
  // Dividir por zonas: la pieza de una zona quedó bajo el umbral de fragmentos y siguió con su vecina.
  'ZONES_PIECE_MERGED',
  // Dividir por zonas: piezas que salieron con pellizcos o abiertas y la reparación verificada dejó sanas; pieza que
  // cierra pero conserva pellizcos (`engine/zones/zonePieceRepair.ts`).
  'ZONES_PIECES_REPAIRED',
  'ZONES_PIECE_PINCHED',
  // Detallar (`engine/detail/`, `DETAIL_WARNING_CODES`): van en su informe y en la respuesta de `detail_mesh`.
  'DETAIL_NO_CHANGE',
  'DETAIL_BUDGET_REACHED',
  'DETAIL_REGION_PROTECTED',
  'DETAIL_OVERSHOOT',
  'DETAIL_VOLUME_CHANGED',
  'DETAIL_TOPOLOGY_CHANGED',
] as const;

export type EngineWarningCode = (typeof ENGINE_WARNING_CODES)[number];

/** Parámetros interpolables en los mensajes. */
export type EngineMessageParams = Record<string, string | number>;

/** Aviso tipado devuelto junto con un resultado válido. */
export interface EngineWarning {
  code: EngineWarningCode;
  params: EngineMessageParams;
}

/**
 * Redondea un número para un mensaje: 2 decimales; uno distinto de cero menor que 0,01 en valor absoluto conserva 3
 * cifras significativas (un mínimo de 0,005 no se muestra como 0,01, ni una tolerancia de 0,0025 como 0).
 */
function formatNumber(v: number): number {
  return v !== 0 && Math.abs(v) < 0.01 ? Number(v.toPrecision(3)) : Number(v.toFixed(2));
}

/** Redondea los números de los parámetros para mensajes legibles (`formatNumber`). */
function formatParams(params: EngineMessageParams): EngineMessageParams {
  const out: EngineMessageParams = {};
  for (const [k, v] of Object.entries(params)) {
    out[k] = typeof v === 'number' && Number.isFinite(v) ? formatNumber(v) : v;
  }
  return out;
}

/** Clave del mensaje: la variante del motivo (`engineError.<código>.<motivo>`) si existe; si no, la del código. */
function errorKey(code: EngineErrorCode, params: EngineMessageParams): TranslationKey {
  const variant = typeof params.reason === 'string' ? `engineError.${code}.${params.reason}` : '';
  return (variant in TRANSLATIONS_ES ? variant : `engineError.${code}`) as TranslationKey;
}

/** Motivos con que el motor rechaza una malla (código o mensaje en inglés de Manifold, o bordes contados), sin signos ni números. */
const MESH_CAUSES: Readonly<Record<string, TranslationKey>> = {
  notmanifold: 'meshCause.open',
  openedges: 'meshCause.open',
  nonfinitevertex: 'meshCause.badVertex',
  vertexoutofbounds: 'meshCause.badIndex',
  vertexindexoutofbounds: 'meshCause.badIndex',
};

/** Motivo de `MESH_INVALID` en palabras del usuario; `null` si el motor dio uno que no conocemos. */
export function meshCauseText(lang: LanguageCode, cause: unknown): string | null {
  const key = MESH_CAUSES[String(cause).toLowerCase().replace(/[^a-z]/g, '')];
  return key ? t(lang, key) : null;
}

/** Manifold no pudo armar un sólido tan grande: reparar la malla no ayuda. */
const isTooLarge = (cause: unknown): boolean => /too ?large|exceeds maximum size/i.test(String(cause));

/** El motor rechazó una malla y repararla puede servir. */
export const isRepairableMeshError = (err: unknown): boolean =>
  isEngineError(err) && err.code === 'MESH_INVALID' && !isTooLarge(err.params.cause);

/** Operaciones del motor cuyo nombre interno no es el de su avance (`progress.op.<nombre>`). */
const OPERATION_ALIASES: Readonly<Record<string, string>> = { simplify_mesh: 'simplify', detect_zones: 'detect_structures', manifold: 'generic' };

/** Nombre visible de una operación del motor; si no es una suya (p. ej. el nombre de una pieza) queda igual. */
function operationText(lang: LanguageCode, operation: unknown): string {
  const name = operation === undefined ? 'generic' : String(operation);
  const key = `progress.op.${OPERATION_ALIASES[name] ?? name}`;
  return key in TRANSLATIONS_ES ? t(lang, key as TranslationKey) : name;
}

/** Nombre visible de cada alternativa de «Ajustar a la impresora» (sin porcentaje). */
export const FIT_ALTERNATIVE_NAME_KEYS = {
  scale: 'fit.alt.scaleName',
  rotate: 'fit.alt.rotate',
  rotateScale: 'fit.alt.rotateScaleName',
  split: 'fit.alt.splitName',
} as const satisfies Record<string, TranslationKey>;

/** `FIT_ALTERNATIVE_UNAVAILABLE` con los nombres que ve el usuario; el identificador interno queda en `params`. */
function fitUnavailableText(lang: LanguageCode, { alternative, reason }: EngineMessageParams): string {
  const nameKey = (FIT_ALTERNATIVE_NAME_KEYS as Partial<Record<string, TranslationKey>>)[String(alternative)];
  const reasonKey = `fit.unavailable.${reason}`;
  if (!nameKey) return t(lang, 'engineError.FIT_ALTERNATIVE_UNAVAILABLE.other');
  if (reason === 'useSplit') return t(lang, reasonKey as TranslationKey, { tool: t(lang, 'split.title') });
  return t(lang, 'engineError.FIT_ALTERNATIVE_UNAVAILABLE', {
    alternative: t(lang, nameKey),
    reason: reasonKey in TRANSLATIONS_ES ? t(lang, reasonKey as TranslationKey, { tool: t(lang, 'split.title') }) : '',
  }).trim();
}

/** Texto de un error: los parámetros que el motor da en inglés (motivo de la malla, nombre de la operación) se traducen. */
function errorText(lang: LanguageCode, code: EngineErrorCode, params: EngineMessageParams): string {
  if (code === 'MESH_INVALID') {
    if (isTooLarge(params.cause)) return t(lang, 'engineError.MESH_INVALID.tooLarge');
    const cause = meshCauseText(lang, params.cause);
    return cause ? t(lang, 'engineError.MESH_INVALID', { cause }) : t(lang, 'engineError.MESH_INVALID.other');
  }
  if (code === 'BOOLEAN_EMPTY_RESULT') return t(lang, 'engineError.BOOLEAN_EMPTY_RESULT', { op: operationText(lang, `boolean:${params.op}`) });
  if (code === 'MESH_EMPTY') return t(lang, 'engineError.MESH_EMPTY', { operation: operationText(lang, params.operation) });
  if (code === 'FIT_ALTERNATIVE_UNAVAILABLE') return fitUnavailableText(lang, params);
  return t(lang, errorKey(code, params), params);
}

/** Error tipado del motor geométrico. */
export class EngineError extends Error {
  readonly code: EngineErrorCode;
  readonly params: EngineMessageParams;

  constructor(code: EngineErrorCode, params: EngineMessageParams = {}) {
    const fmt = formatParams(params);
    super(errorText('es', code, fmt));
    this.name = 'EngineError';
    this.code = code;
    this.params = fmt;
  }
}

/** Indica si un valor desconocido es un `EngineError`. */
export function isEngineError(err: unknown): err is EngineError {
  return err instanceof EngineError;
}

/** Texto de un rechazo sin tipo: su mensaje, o null si no trae uno que se pueda leer (`undefined`, `{}`, vacío). */
function rawErrorMessage(err: unknown): string | null {
  const text = typeof err === 'string' ? err : (err as { message?: unknown } | null | undefined)?.message;
  // Hay código que ya convirtió el vacío en texto con `String(err)`, a veces dentro de otro error («Error: undefined»).
  return typeof text === 'string' && text.trim() && !/^(\w*Error: ?)*(undefined|null|\[object \w+\])?$/.test(text.trim()) ? text : null;
}

/**
 * Mensaje localizado de un error del motor; si no es tipado, el suyo (salvo un rechazo de malla que llegó crudo), y si no
 * trae ninguno, uno genérico.
 */
export function localizeEngineError(lang: LanguageCode, err: unknown): string {
  if (err instanceof EngineError) {
    return errorText(lang, err.code, err.params);
  }
  const message = rawErrorMessage(err);
  if (message === null) return t(lang, 'engineError.unexplained');
  return meshCauseText(lang, message) ? errorText(lang, 'MESH_INVALID', { cause: message }) : message;
}

/** El volumen (mm³) que da un aviso: lo que sobra al separar, o lo que no se vacía; `null` si no da ninguno. */
export function warningVolumeMm3({ params }: EngineWarning): number | null {
  const volume = params.extraMm3 ?? params.pooledMm3;
  return typeof volume === 'number' ? volume : null;
}

/**
 * Texto del volumen (`extra`) de los avisos que dan uno: el que ya trae (la app lo da en la unidad elegida, `store/operationErrors.ts`) o
 * los mm³ del parámetro, como lo leen los comandos y el MCP.
 */
function withVolumeText(warning: EngineWarning): EngineMessageParams {
  const { params } = warning;
  const volume = warningVolumeMm3(warning);
  return volume !== null && params.extra === undefined ? { ...params, extra: `${volume} mm³` } : params;
}

/** Mensaje localizado de un aviso del motor; con `reason`, la variante `engineWarning.<código>.<motivo>` si existe. */
export function localizeEngineWarning(lang: LanguageCode, warning: EngineWarning): string {
  const reason = warning.params.reason;
  const variant = typeof reason === 'string' ? `engineWarning.${warning.code}.${reason}` : '';
  const key = variant in TRANSLATIONS_ES ? variant : `engineWarning.${warning.code}`;
  return t(lang, key as TranslationKey, formatParams(withVolumeText(warning)));
}

/** Crea un aviso con parámetros formateados. */
export function engineWarning(code: EngineWarningCode, params: EngineMessageParams = {}): EngineWarning {
  return { code, params: formatParams(params) };
}

/**
 * Valida que `value` sea un número finito dentro de `[min, max]`; lanza `INVALID_PARAMETER` si no.
 * Si `value` es `undefined` devuelve `fallback`.
 */
export function requireNumberInRange(
  name: string,
  value: number | undefined,
  min: number,
  max: number,
  fallback?: number
): number {
  const v = value === undefined && fallback !== undefined ? fallback : value;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    throw new EngineError('INVALID_PARAMETER', {
      name,
      value: typeof v === 'number' ? String(v) : String(value),
      min,
      max,
    });
  }
  return v;
}

/** Igual que `requireNumberInRange` pero exige un entero. */
export function requireIntegerInRange(
  name: string,
  value: number | undefined,
  min: number,
  max: number,
  fallback?: number
): number {
  const v = requireNumberInRange(name, value, min, max, fallback);
  if (!Number.isInteger(v)) {
    throw new EngineError('INVALID_PARAMETER', { name, value: String(v), min, max });
  }
  return v;
}

/**
 * Valida `value` contra un rango de la fuente única (`operationLimits`); `undefined` toma `fallback`.
 * Lanza `INVALID_PARAMETER` en vez de acotar en silencio.
 */
export function requireOperationRange(
  name: string,
  value: number | undefined,
  range: OperationRange,
  fallback?: number
): number {
  const v = value === undefined ? fallback : value;
  if (!isInOperationRange(v, range)) {
    throw new EngineError('INVALID_PARAMETER', { name, value: String(v), min: range.min, max: range.max });
  }
  return v;
}
