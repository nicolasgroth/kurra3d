/**
 * @file src/core/bus/commandSchemas.ts
 * @description Validación por comando del Command Bus (UI, IA y MCP). Cada función convierte los
 * parámetros crudos en opciones tipadas: tipos estrictos, vectores 3D finitos, rangos, enumeraciones
 * e IDs existentes. Los defaults solo cubren opciones ausentes e inocuas; nunca el objeto objetivo.
 * Funciones puras sobre una vista de la escena: no tocan el store.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { DEFAULT_KEPT_HALF_PLACEMENT, KEPT_HALF_PLACEMENTS } from '../scene/keptHalf';
import {
  DEFAULT_PRINTER_PROFILES,
  MATERIAL_PRESETS,
  type AlignMode,
  type BooleanOpType,
  type MaterialPresetId,
  type MoldOptions,
  type PlaneCutOptions,
  type PrimitiveParams,
  type PrimitiveType,
  type SceneObject,
  type SurfaceProjectionOptions,
  type TextureOptions,
  type ThreadOptions,
  type UnitSystem,
  type Vec3,
} from '../../types/kura';
import type { ObjectRole } from '../../types/kura';
import { OBJECT_ROLES, readRoleInput } from '../scene/objectRole';
import {
  EDGE_SCOPES_BY_TYPE, EDGE_STYLES, PRIMITIVE_LIMITS, PRIMITIVE_PARAM_RANGES, PRIMITIVE_PARAMS_BY_TYPE, TEXT_ALIGN_OPTIONS, primitiveRangeFor,
  type PrimitiveRangeKey,
} from '../../engine/primitiveLimits';
import { OPERATION_DEFAULTS, OPERATION_RANGES as OR } from '../../engine/operationLimits';
import { DEFAULT_OBJ_UP_AXIS, OBJ_UP_AXES, type ObjUpAxis } from '../../engine/io/objUpAxis';
import { brushReachesMesh } from '../../engine/paint';
import { threadDefaults } from '../../engine/threadDefaults';
import { ARRANGE_GRID_SPACING_MM } from '../operations/alignOperations';
import { CommandError } from './commandErrors';
import {
  findObject, requireSolid, requireUnlocked, resolveIdsOrSelection, resolveObjects, resolveTarget, selectedObjects, type SceneView,
} from './commandTargets';
import {
  nonNegative, pick, readBoolean, readColor, readEnum, readId, readIds, readNumber, readRange,
  readScale, readString, readVec3, type RawParams,
} from './commandValidation';

const CUT_DEFAULTS = OPERATION_DEFAULTS.cut;

const NAME_MAX = 200;
const FILE_NAME_MAX = 255;
const TEXT_MAX = 500;
const SVG_MAX = 5_000_000;
const AXES = ['x', 'y', 'z'] as const;
const PRIMITIVES: readonly PrimitiveType[] = ['box', 'cylinder', 'tube', 'sphere', 'cone', 'torus', 'prism', 'text'];
const MATERIALS = Object.keys(MATERIAL_PRESETS) as MaterialPresetId[];
const BOOLEAN_OPS: readonly BooleanOpType[] = ['union', 'subtract', 'intersect'];
const UNITS: readonly UnitSystem[] = ['mm', 'cm', 'm', 'in', 'ft'];
const ALIGN_MODES: readonly AlignMode[] = [
  'minX', 'centerX', 'maxX', 'minY', 'centerY', 'maxY', 'minZ', 'centerZ', 'maxZ', 'arrange_grid',
];

function missing(param: string, expected: string): CommandError {
  return new CommandError('invalid-params', 'bus.error.invalidParam', { param, expected });
}

function isPlainObject(value: unknown): value is RawParams {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}

// ---------------------------------------------------------------- creación

export interface CreatePrimitiveInput {
  type: PrimitiveType;
  params: PrimitiveParams;
  name?: string;
  color?: string;
  position?: Vec3;
  /** Ejes del usuario: grados (Euler XYZ) y factores por eje. */
  rotation?: Vec3;
  scale?: Vec3;
  role?: ObjectRole;
  materialPreset?: MaterialPresetId;
  placement: 'free' | 'origin';
  overSelection: boolean;
}

/** Lee los parámetros de una primitiva con los rangos del motor (`primitiveLimits`) para `type`. */
export function readPrimitiveParams(raw: RawParams, type: PrimitiveType): PrimitiveParams {
  const out: PrimitiveParams = {};
  const set = <K extends keyof PrimitiveParams>(key: K, value: PrimitiveParams[K] | undefined) => {
    if (value !== undefined) out[key] = value;
  };
  for (const key of Object.keys(PRIMITIVE_PARAM_RANGES) as PrimitiveRangeKey[]) {
    set(key, readNumber(raw, primitiveRangeFor(type, key), key));
  }
  set('text', readString(raw, PRIMITIVE_LIMITS.maxTextLength, 'text'));
  set('textAlign', readEnum(raw, TEXT_ALIGN_OPTIONS, 'textAlign'));
  // Bordes: solo Caja, Cilindro, Tubo y Prisma; el alcance, el que admite cada una.
  set('edgeStyle', readEnum(raw, EDGE_SCOPES_BY_TYPE[type] ? EDGE_STYLES : (['sharp'] as const), 'edgeStyle'));
  set('edgeScope', readEnum(raw, EDGE_SCOPES_BY_TYPE[type] ?? [], 'edgeScope'));
  return out;
}

/** Rechaza la medida que esa primitiva no usa y el valor que no admite, en vez de crear otra cosa sin decirlo. */
export function assertPrimitiveParams(type: PrimitiveType, params: object): void {
  const allowed = PRIMITIVE_PARAMS_BY_TYPE[type];
  const foreign = Object.entries(params).find(([name, value]) => value !== undefined && !allowed.includes(name));
  if (foreign) throw missing(foreign[0], allowed.join(' | '));
  readPrimitiveParams(params as RawParams, type);
}

export function parseCreatePrimitive(p: RawParams): CreatePrimitiveInput {
  const nested = pick(p, 'params');
  if (nested && !isPlainObject(nested[1])) throw missing('params', 'object');
  const type = readEnum(p, PRIMITIVES, 'type', 'primitiveType') ?? 'box';
  if (nested) assertPrimitiveParams(type, nested[1] as RawParams);
  const placement = readPlacement(p);
  return {
    type,
    // Los parámetros planos tienen prioridad sobre el objeto anidado `params`.
    params: { ...(nested ? readPrimitiveParams(nested[1] as RawParams, type) : {}), ...readPrimitiveParams(p, type) },
    name: readString(p, NAME_MAX, 'name'),
    color: readColor(p, 'color'),
    position: readVec3(p, 'position'),
    // Giro (grados) y escala en ejes del usuario (Z = altura), como `transform_object` y el modo sin interfaz.
    rotation: readVec3(p, 'rotation'),
    scale: readScale(p, 'scale'),
    // `isHole` es alias obsoleto de `role` (una versión).
    role: readRoleInput({ role: readEnum(p, OBJECT_ROLES, 'role'), isHole: readBoolean(p, 'isHole') }),
    materialPreset: readEnum(p, MATERIALS, 'materialPreset'),
    // Por defecto 'origin' (comportamiento previo del bus); 'free' busca el primer hueco libre.
    placement: placement ?? 'origin',
    // Quien dice dónde va la pieza la quiere ahí: un negativo no salta sobre el sólido seleccionado.
    overSelection: placement === undefined,
  };
}

/** Sólido sobre el que se coloca un agujero roscado (opcional); si no se puede usar, dice por qué. */
export function resolveThreadTarget(scene: SceneView, p: RawParams, kind: ThreadOptions['kind']): SceneObject | undefined {
  const id = readId(p, 'targetId');
  if (id === undefined) return undefined;
  if (kind !== 'hole') throw missing('targetId', "kind = 'hole'");
  return requireSolid(resolveTarget(scene, { id }, { unlocked: true }));
}

export type PlacementMode = 'free' | 'origin';

/** Dónde queda lo que se crea: en un hueco libre o en el origen. */
export const readPlacement = (p: RawParams): PlacementMode | undefined => readEnum(p, ['free', 'origin'] as const, 'placement');

export function parseThread(p: RawParams): ThreadOptions {
  const kind = readEnum(p, ['bolt', 'nut', 'hole'] as const, 'kind') ?? 'bolt';
  const diameterMm = readRange(p, OR.thread.diameterMm, 'diameterMm') ?? 8;
  // Sin paso o largo: los del diámetro (paso grueso ISO, tuerca ≈ ISO 4032, perno 2,5·d).
  const defaults = threadDefaults(diameterMm, kind);
  return {
    kind,
    diameterMm,
    pitchMm: readRange(p, OR.thread.pitchMm, 'pitchMm') ?? defaults.pitchMm,
    lengthMm: readRange(p, OR.thread.lengthMm, 'lengthMm') ?? defaults.lengthMm,
    clearanceMm: readRange(p, OR.thread.clearanceMm, 'clearanceMm'),
    includeHead: readBoolean(p, 'includeHead') ?? true,
  };
}

export interface SvgImportInput {
  svgContent: string;
  name: string;
  depth: number;
  targetWidth: number;
  curveSegments: number;
}

/** Nombre de un SVG importado por comando sin decir cuál. */
export const DEFAULT_SVG_NAME = 'SVG';

export function parseImportSvg(p: RawParams): SvgImportInput {
  const svgContent = readString(p, SVG_MAX, 'svgContent') ?? '';
  if (!svgContent.trim()) throw new CommandError('invalid-params', 'bus.error.missingSvg');
  return {
    svgContent,
    name: readString(p, NAME_MAX, 'name') ?? DEFAULT_SVG_NAME,
    depth: readRange(p, OR.svg.depth, 'depth') ?? 6,
    targetWidth: readRange(p, OR.svg.targetWidth, 'targetWidth') ?? 60,
    curveSegments: readRange(p, OR.svg.curveSegments, 'curveSegments') ?? 12,
  };
}

// ---------------------------------------------------------------- escena

export interface TransformInput {
  target: SceneObject;
  /** Posición, giro y escala pedidos (ejes del usuario). */
  pose: Partial<Pick<SceneObject, 'position' | 'rotation' | 'scale'>>;
  /** Nombre, rol, visibilidad y bloqueo pedidos. */
  meta: Partial<Pick<SceneObject, 'name' | 'role' | 'visible' | 'locked'>>;
  dropToBed: boolean;
  centerOnBed: boolean;
}

/** Nombre nuevo de una pieza: sin espacios alrededor y nunca vacío. */
export function readObjectName(p: RawParams, key = 'name'): string | undefined {
  const name = readString(p, NAME_MAX, key)?.trim();
  if (name === '') throw missing(key, 'non-empty string');
  return name;
}

/** Los campos de `fields` que vienen. */
const given = <T extends object>(fields: T): Partial<T> =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Partial<T>;

/**
 * Regla de `transform_object` con y sin la app: hay algo que cambiar y, si la pieza está bloqueada, es solo su bloqueo.
 *
 * @param changes Nombres de los campos pedidos.
 */
export function assertTransformAllowed(target: SceneObject, changes: readonly string[]): void {
  if (changes.length === 0) throw missing('position | rotation | scale | name | isHole | visible | locked', 'at least one');
  if (changes.some((field) => field !== 'locked')) requireUnlocked(target);
}

export function parseTransform(scene: SceneView, p: RawParams): TransformInput {
  const target = resolveTarget(scene, p);
  const pose = given({ position: readVec3(p, 'position'), rotation: readVec3(p, 'rotation'), scale: readScale(p, 'scale') });
  const meta = given({
    name: readObjectName(p),
    // `isHole` es alias obsoleto de `role` (una versión).
    role: readRoleInput({ role: readEnum(p, OBJECT_ROLES, 'role'), isHole: readBoolean(p, 'isHole') }),
    visible: readBoolean(p, 'visible'),
    locked: readBoolean(p, 'locked'),
  });
  const dropToBed = readBoolean(p, 'dropToBed') ?? false;
  const centerOnBed = readBoolean(p, 'centerOnBed') ?? false;
  assertTransformAllowed(target, [...Object.keys(pose), ...Object.keys(meta), ...(dropToBed || centerOnBed ? ['bed'] : [])]);
  return { target, pose, meta, dropToBed, centerOnBed };
}

/** Borrar exige IDs explícitos o un único objeto seleccionado: nunca una selección múltiple implícita. */
export function parseDelete(scene: SceneView, p: RawParams): SceneObject[] {
  const ids = readIds(p, 'ids', 'objectIds');
  const targets = ids ? resolveObjects(scene, ids) : [resolveTarget(scene, p)];
  const removable = targets.filter((o) => !o.locked);
  if (removable.length === 0) throw new CommandError('locked', 'bus.error.locked', { name: targets[0].name });
  return removable;
}

export function parseDuplicate(scene: SceneView, p: RawParams): SceneObject[] {
  const id = readId(p, 'id', 'objectId');
  return id ? [findObject(scene, id)] : resolveIdsOrSelection(scene, p);
}

export interface BooleanInput {
  op: BooleanOpType;
  target: SceneObject;
  tools: SceneObject[];
  /** Deja las piezas de partida en la escena. */
  keepTools?: boolean;
  /** Nombre del resultado. */
  name?: string;
}

export function parseBoolean(scene: SceneView, p: RawParams): BooleanInput {
  const op = readEnum(p, BOOLEAN_OPS, 'op', 'operation');
  if (!op) throw missing('op', BOOLEAN_OPS.join(' | '));
  const targetId = readId(p, 'targetId', 'id', 'objectId');
  const toolIds = readIds(p, 'toolIds') ?? (readId(p, 'toolId') ? [readId(p, 'toolId')!] : undefined);
  let objects: SceneObject[];
  if (targetId || toolIds) {
    if (!targetId) throw missing('targetId', 'id');
    if (!toolIds) throw missing('toolId | toolIds', 'id');
    objects = resolveObjects(scene, [targetId, ...toolIds], true);
  } else {
    objects = resolveObjects(scene, selectedObjects(scene).map((o) => o.id), true);
  }
  if (objects.length < 2 || new Set(objects.map((o) => o.id)).size !== objects.length) {
    throw new CommandError('precondition', 'bus.error.booleanNeedsTwo');
  }
  return { op, target: objects[0], tools: objects.slice(1), ...given({ keepTools: readBoolean(p, 'keepTools'), name: readObjectName(p, 'resultName') }) };
}

export function parseUnit(p: RawParams): UnitSystem {
  const unit = readEnum(p, UNITS, 'unit', 'unitSystem', 'units');
  if (!unit) throw missing('unit', UNITS.join(' | '));
  return unit;
}

export function parsePrinterProfile(p: RawParams): string {
  const profileId = readString(p, NAME_MAX, 'profileId');
  if (!profileId) throw missing('profileId', 'string');
  if (!DEFAULT_PRINTER_PROFILES.some((profile) => profile.id === profileId)) {
    throw new CommandError('not-found', 'bus.error.unknownProfile', { id: profileId });
  }
  return profileId;
}

export function parseMaterial(scene: SceneView, p: RawParams): { target: SceneObject; materialPreset: MaterialPresetId } {
  const materialPreset = readEnum(p, MATERIALS, 'materialPreset', 'material');
  if (!materialPreset) throw missing('materialPreset', MATERIALS.join(' | '));
  return { target: resolveTarget(scene, p, { unlocked: true }), materialPreset };
}

/**
 * `align_objects`. `spacingMm` solo aplica a `arrange_grid` (donde el motor usa un paso fijo de
 * `ARRANGE_GRID_SPACING_MM`: otro valor es invalid-params); en los demás modos se acepta y se ignora
 * (`spacingIgnored`). El MCP sin interfaz aplica la misma regla.
 */
export function parseAlign(scene: SceneView, p: RawParams): { mode: AlignMode; objects?: SceneObject[]; spacingIgnored: boolean } {
  const ids = readIds(p, 'objectIds', 'ids');
  const mode = readEnum(p, ALIGN_MODES, 'mode') ?? 'arrange_grid';
  const spacing = readRange(p, OR.align.spacingMm, 'spacingMm');
  if (mode === 'arrange_grid' && spacing !== undefined && spacing !== ARRANGE_GRID_SPACING_MM) {
    throw new CommandError('invalid-params', 'bus.error.alignSpacing', { value: spacing, fixed: ARRANGE_GRID_SPACING_MM });
  }
  return {
    mode,
    objects: ids ? resolveObjects(scene, ids) : undefined,
    spacingIgnored: spacing !== undefined && mode !== 'arrange_grid',
  };
}

export interface ExportInput {
  onlySelected: boolean;
  wantsBytes: boolean;
  /** Solo las piezas de esta placa, respecto de su cama (lote P6). */
  plateId?: string;
  /** 3MF: cada pieza de dos o más partes como un objeto con sus partes (por defecto true, como el diálogo y MCP). */
  piecesAsObjects: boolean;
  /** Solo estos objetos (los sólidos visibles de ellos). Una lista vacía equivale a no pasarla, como el MCP sin la app. */
  objectIds?: string[];
  /** STL: binario (por defecto) o en texto con `false`. */
  binary: boolean;
}

/**
 * `slicerTarget` (obsoleto) se acepta en `p` pero se ignora: hay un único 3MF estándar. `objectIds` y `onlySelected`
 * son dos alcances distintos: juntos se rechazan.
 */
export function parseExport(p: RawParams): ExportInput {
  // Como el MCP sin la app: los ids repetidos cuentan una vez (se conserva el primero) y una lista vacía es no pasarla.
  const rawIds = Array.isArray(p.objectIds) ? [...new Set(p.objectIds)] : p.objectIds;
  const objectIds = Array.isArray(rawIds) && rawIds.length === 0 ? undefined : readIds({ objectIds: rawIds }, 'objectIds');
  const onlySelected = readBoolean(p, 'onlySelected') ?? false;
  if (objectIds && onlySelected) {
    throw new CommandError('invalid-params', 'bus.error.invalidParam', {
      param: 'objectIds', expected: 'not together with onlySelected (two different export scopes: pass one of them)',
    });
  }
  return {
    onlySelected,
    wantsBytes: Boolean(readBoolean(p, 'returnBytes')) || Boolean(readString(p, 4096, 'outputPath')),
    plateId: readId(p, 'plateId'),
    piecesAsObjects: readBoolean(p, 'piecesAsObjects') ?? true,
    objectIds,
    binary: readBoolean(p, 'binary') ?? true,
  };
}

export interface ExportObjInput extends ExportInput {
  /** Eje hacia arriba del archivo (por defecto Z). Solo existe en OBJ: los otros comandos de exportar lo ignoran. */
  upAxis: ObjUpAxis;
  /** Nombre con que se guardará el OBJ: de él sale el del `.mtl` que el OBJ nombra (`mtlFileName` en la respuesta). */
  fileName?: string;
}

export function parseExportObj(p: RawParams): ExportObjInput {
  return { ...parseExport(p), upAxis: readEnum(p, OBJ_UP_AXES, 'upAxis') ?? DEFAULT_OBJ_UP_AXIS, fileName: readString(p, FILE_NAME_MAX, 'fileName') };
}

// ---------------------------------------------------------------- mallas

/** Objetivo único modificable (separar partes, separar por color). */
export function parseEditableTarget(scene: SceneView, p: RawParams): SceneObject {
  return resolveTarget(scene, p, { unlocked: true });
}

export function parseHollow(scene: SceneView, p: RawParams) {
  return {
    target: resolveTarget(scene, p, { unlocked: true }),
    wallThickness: readRange(p, OR.hollow.wallThickness, 'wallThickness') ?? 2,
    drainHole: readBoolean(p, 'drainHole') ?? false,
    drainHoleRadius: readRange(p, OR.hollow.drainHoleRadius, 'drainHoleRadius') ?? OPERATION_DEFAULTS.hollow.drainHoleRadiusMm,
  };
}

export function parsePlaneCut(scene: SceneView, p: RawParams): { target: SceneObject; options: PlaneCutOptions } {
  return {
    target: resolveTarget(scene, p, { unlocked: true }),
    options: {
      // Ejes del usuario (Z = altura): el bus convierte a internos con `planeFromUser`.
      axis: readEnum(p, AXES, 'axis') ?? 'z',
      offset: readRange(p, OR.cut.offset, 'offset') ?? 0,
      // Valores por defecto de la fuente única (`OPERATION_DEFAULTS.cut`), los mismos del MCP.
      connectorType: readEnum(p, ['none', 'dowel', 'peg', 'dovetail'] as const, 'connectorType') ?? CUT_DEFAULTS.connectorType,
      connectorSize: readRange(p, OR.cut.connectorSize, 'connectorSize') ?? CUT_DEFAULTS.connectorSize,
      connectorDepth: readRange(p, OR.cut.connectorDepth, 'connectorDepth') ?? CUT_DEFAULTS.connectorDepth,
      tolerance: readRange(p, OR.cut.tolerance, 'tolerance') ?? CUT_DEFAULTS.tolerance,
      connectorCount: readRange(p, OR.cut.connectorCount, 'connectorCount') ?? CUT_DEFAULTS.connectorCount,
      keepMode: readEnum(p, ['both', 'positive', 'negative'] as const, 'keepMode') ?? 'both',
      keptHalfPlacement: readEnum(p, KEPT_HALF_PLACEMENTS, 'keptHalfPlacement') ?? DEFAULT_KEPT_HALF_PLACEMENT,
    },
  };
}

export function parseTexture(scene: SceneView, p: RawParams): { target: SceneObject; options: TextureOptions } {
  return {
    target: resolveTarget(scene, p, { unlocked: true }),
    options: {
      pattern: readEnum(p, ['none', 'fuzzy', 'knurling', 'waves', 'honeycomb', 'grid'] as const, 'pattern') ?? 'fuzzy',
      depth: readRange(p, OR.texture.depth, 'depth') ?? 0.4,
      scale: readRange(p, OR.texture.scale, 'scale') ?? 4,
    },
  };
}

export function parsePaint(scene: SceneView, p: RawParams) {
  return {
    target: resolveTarget(scene, p, { unlocked: true }),
    color: readColor(p, 'color'),
    localPoint: readVec3(p, 'localPoint'),
  };
}

/** Lanza si el pincel de `radiusMm` en `localPoint` (ejes de la escena) no toca la pieza: no se pintaría nada. */
export function assertBrushReaches(target: SceneObject, localPoint: Vec3, radiusMm: number): void {
  if (!brushReachesMesh(target, localPoint, radiusMm)) {
    throw new CommandError('precondition', 'bus.error.paintMissed', { name: target.name, radius: radiusMm });
  }
}

export function parseMold(scene: SceneView, p: RawParams): { target: SceneObject; options: MoldOptions } {
  return {
    target: resolveTarget(scene, p),
    options: {
      mode: readEnum(p, ['direct_1part', 'direct_2part', 'silicone_master', 'core_cavity'] as const, 'mode') ?? 'silicone_master',
      wallMarginMm: readRange(p, OR.mold.wallMarginMm, 'wallMarginMm') ?? 6,
      boxWallMm: readRange(p, OR.mold.boxWallMm, 'boxWallMm') ?? 3,
      // Eje de partición horizontal en ejes del usuario ('x' | 'y'); se devuelve en ejes internos.
      splitAxis: readEnum(p, ['x', 'y'] as const, 'splitAxis') === 'y' ? 'z' : 'x',
      pourSpout: readBoolean(p, 'pourSpout') ?? true,
      pourSpoutRadiusMm: readRange(p, OR.mold.pourSpoutRadiusMm, 'pourSpoutRadiusMm') ?? 5,
      keyToleranceMm: readRange(p, OR.mold.keyToleranceMm, 'keyToleranceMm') ?? 0.25,
      cavityWallMm: readRange(p, OR.mold.cavityWallMm, 'cavityWallMm') ?? 3,
    },
  };
}

export function parseProjection(
  scene: SceneView,
  p: RawParams,
): { target: SceneObject; options: SurfaceProjectionOptions } {
  return {
    target: resolveTarget(scene, p, { unlocked: true }),
    options: {
      kind: readEnum(p, ['text', 'svg'] as const, 'kind') ?? 'text',
      text: readString(p, TEXT_MAX, 'text') ?? '',
      svgContent: readString(p, SVG_MAX, 'svgContent'),
      mode: readEnum(p, ['emboss', 'deboss', 'flush_inlay'] as const, 'mode') ?? 'emboss',
      // Dirección en ejes del usuario ('+z' = arriba); el bus la convierte. Por defecto, la cara frontal.
      axis: readEnum(p, ['+z', '-z', '+x', '-x', '+y', '-y', 'cylindrical'] as const, 'axis') ?? '-y',
      widthMm: readRange(p, OR.projection.widthMm, 'widthMm') ?? 18,
      depthMm: readRange(p, OR.projection.depthMm, 'depthMm') ?? 1.2,
      colorHex: readColor(p, 'colorHex') ?? '#f97316',
      offsetU: readRange(p, OR.projection.offsetU, 'offsetU') ?? 0,
      offsetV: readRange(p, OR.projection.offsetV, 'offsetV') ?? 0,
    },
  };
}

export function parsePrintability(scene: SceneView, p: RawParams) {
  return {
    target: resolveTarget(scene, p),
    infillPercent: readRange(p, OR.printability.infillPercent, 'infillPercent') ?? OPERATION_DEFAULTS.printability.infillPercent,
    overhangAngleDeg: readRange(p, OR.printability.overhangAngleDeg, 'overhangAngleDeg') ?? OPERATION_DEFAULTS.printability.overhangAngleDeg,
    materialPreset: readEnum(p, MATERIALS, 'materialPreset'),
  };
}

/** `simplify_mesh`: modos y objetivo en su propio esquema (lo comparte el MCP sin interfaz). */
export { parseSimplify } from './simplifySchema';

/** `split_by_color`: objeto editable y profundidad opcional del color (mm). */
export function parseSplitByColor(scene: SceneView, p: RawParams) {
  return {
    target: resolveTarget(scene, p, { unlocked: true }),
    depthMm: readRange(p, OR.colorSplit.depthMm, 'depthMm'),
  };
}

export function parseRefine(scene: SceneView, p: RawParams) {
  return {
    target: resolveTarget(scene, p, { unlocked: true }),
    targetEdgeLengthMm: readRange(p, OR.refine.targetEdgeLengthMm, 'targetEdgeLengthMm') ?? 1.5,
    smooth: readBoolean(p, 'smooth') ?? false,
  };
}

export function parseHull(scene: SceneView, p: RawParams): { targets: SceneObject[]; name?: string } {
  return { targets: resolveIdsOrSelection(scene, p), name: readObjectName(p) };
}

export function parseMirror(scene: SceneView, p: RawParams) {
  return {
    target: resolveTarget(scene, p, { unlocked: true }),
    axis: readEnum(p, AXES, 'axis') ?? 'x',
  };
}

export function parseDetect(scene: SceneView, p: RawParams) {
  return {
    target: resolveTarget(scene, p),
    creaseAngleDeg: readRange(p, OR.detect.creaseAngleDeg, 'creaseAngleDeg'),
    limits: given({
      minRegionPercent: readRange(p, OR.detect.minRegionPercent, 'minRegionPercent'),
      maxRegions: readRange(p, OR.detect.maxRegions, 'maxRegions'),
    }),
  };
}

export function parseColorize(scene: SceneView, p: RawParams, activeObjectId?: string) {
  return {
    target: resolveTarget(scene, p, { unlocked: true, fallbackId: activeObjectId }),
    creaseAngleDeg: readRange(p, OR.detect.creaseAngleDeg, 'creaseAngleDeg'),
  };
}

export function parseExtract(scene: SceneView, p: RawParams) {
  const objectId = readId(p, 'objectId');
  if (objectId) findObject(scene, objectId);
  return {
    objectId,
    regionId: readString(p, NAME_MAX, 'regionId') ?? (typeof p.id === 'string' ? readId(p, 'id') : undefined),
    regionIndex: readNumber(p, { min: 0, max: 100_000, integer: true }, 'regionIndex'),
    removeFromSource: readBoolean(p, 'removeFromSource') ?? false,
  };
}
