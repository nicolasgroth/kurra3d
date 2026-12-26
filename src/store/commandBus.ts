/**
 * @file src/store/commandBus.ts
 * @description Command Bus unificado de Kurra Studio (UI, Servidor MCP y Chat IA). Aplica la política
 * lectura/escritura compartida, bloquea comandos que mutan la escena durante una operación o un
 * arrastre, valida cada comando con `commandSchemas` y traduce los errores tipados al idioma activo.
 * Suma los manejadores de los módulos (`store/modules/moduleBehaviors.ts`) y, antes de ejecutar uno, comprueba que
 * su módulo esté activo (si no, `module-disabled`), y que ningún parámetro sea de un módulo apagado (`commandOptions`). Se instancia desde el store con sus dependencias, sin cambiar
 * `executeCommand`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isReadCommand } from '../core/commands/commandPolicy';
import { isEngineCancelled } from '../core/operations/engineClient';
import * as engine from '../engine';
import { isEngineError, type EngineErrorCode } from '../engine/engineErrors';
import { OPERATION_DEFAULTS } from '../engine/operationLimits';
import { edgeReport } from '../engine/primitiveEdges';
import { localizeEngineErrorForUser } from './userEngineMessages';
import type { TranslationKey } from '../i18n';
import type { KuraCommandRequest, KuraCommandResponse, SceneObject } from '../types/kura';
import { captureViewportPng, isMcpCommandAllowed } from '../utils/mcpBridgeClient';
import { CommandError, type CommandErrorCode } from './commandErrors';
import { simplifyReportToUser } from '../core/bus/simplifySchema';
import { assertPrintLayout } from '../core/bus/plateCommandSchemas';
import type { SimplifyReport } from '../engine/simplify';
import * as schema from './commandSchemas';
import * as groupSchema from './groupCommandSchemas';
import { parseUpdatePrimitiveParams } from './parametricCommandSchemas';
import { parseValidateAssembly } from './splitCommandSchemas';
import { fitAnalysisToUser, parseFitToBed } from './fitCommandSchemas';
import { MEASURE_HANDLERS } from './measureCommands';
import { EXPORT_HANDLERS } from './exportCommands';
import { REPAIR_HANDLERS } from './repairCommands';
import { ROLE_HANDLERS } from './roleCommands';
import { SCREW_FIT_HANDLERS } from './screwFitCommands';
import { PIPE_COUPLING_HANDLERS } from './pipeCouplingCommands';
import { RECIPE_HANDLERS } from './recipeCommands';
import { ADDON_HANDLERS } from './addonCommands';
import { SMOOTH_ORIENT_HANDLERS } from './smoothOrientCommands';
import { PLATE_ARRANGE_HANDLERS } from './plateArrangeCommands';
import { mirrorWithPlane, PATTERN_HANDLERS } from './patternCommands';
import { isMirrorPlaneRequest } from '../core/bus/patternSchema';
import { PLATE_HANDLERS } from './plateCommands';
import { PROJECT_INFO_HANDLERS } from './projectInfoCommands';
import { ASSEMBLY_INSTRUCTIONS_HANDLERS } from './assemblyInstructionsCommands';
import { disabledOptionOwner, isCommandEnabledIn, moduleCommand, moduleOfCommand } from '../core/modules/moduleQueries';
import { moduleDisabledError } from '../core/bus/moduleErrors';
import type { ModuleCommandName } from '../core/modules/registry';
import { MODULE_HANDLERS } from './modules/moduleBehaviors';
import type { BusCommandHandler, BusCommandRequest, ModuleCommandHandler, ModuleSceneWrite } from './modules/moduleBehaviorTypes';
import { disabledModules, isModuleEnabled } from './modules/moduleStore';
import { userWarning } from '../core/scene/userEngineMessages';
import { localizeEngineWarning, type EngineWarning } from '../engine/engineErrors';
import type { OperationErrorTracker } from './operationErrors';
import type { RawParams } from './commandValidation';
import type { RefusalCode } from './commandRefusal';
import type { CommandSourceType, KuraStoreState } from './useKuraStore';
import {
  alignModeFromUser,
  assemblyResponseToUser,
  axisFromUser,
  structureRegionToUser,
  keepModeFromUser,
  objectSummaryToUser,
  planeFromUser,
  projectionAxisFromUser,
  rotationFromUser,
  scaleFromUser,
  statsToUser,
  toUserVector,
  transformToUser,
  vecFromUser,
} from './commandAxes';
import { fromUserVector } from '../core/scene/displayAxes';
import { isReference } from '../core/scene/objectRole';
import { summarizeObject } from '../core/scene/sceneSummary';
import { resolveActivePlate } from '../core/scene/plates';

interface OwnView {
  get: () => KuraStoreState;
  runSceneWrite: ModuleSceneWrite;
  lost: readonly EngineWarning[];
  outcome: Pick<OperationErrorTracker, 'take'>;
}

export interface CommandBusDeps {
  get: () => KuraStoreState;
  setSelectedIds: (ids: string[]) => void;
  /** true mientras hay una operación asíncrona o un arrastre de transformación sin confirmar. */
  isInteractionLocked: () => boolean;
  tr: (key: TranslationKey, params?: Record<string, string | number>) => string;
  toBase64: (bytes: Uint8Array) => string;
  /** Avisos del motor que mostraron las acciones del store: viajan en la respuesta (`warnings`). */
  engineWarnings?: { clear: () => void; take: () => EngineWarning[]; add: (warnings: readonly EngineWarning[]) => void };
  /**
   * Corre el comando sin preguntas al usuario (nadie las respondería): le da su propia vista del store y en `lost` los
   * `PARAMETERS_LOST` de ese comando, sin los de lo que haga el usuario mientras tanto (`unattendedView.ts`). `outcome`
   * registra por qué fallaron o no hicieron nada las acciones de ese comando (`actionOutcome.ts`).
   */
  runUnattended?: <T>(run: (own: OwnView) => T) => T;
  /** Escritura de escena de los comandos de módulos (ver `ModuleSceneWrite`). */
  runSceneWrite?: ModuleSceneWrite;
}

/** Avisos en ejes del usuario con mensaje en inglés (misma forma que el MCP sin interfaz). */
function responseWarnings(warnings: readonly EngineWarning[]): KuraCommandResponse['warnings'] {
  return warnings.map((w) => {
    const u = userWarning(w);
    return { code: u.code, params: u.params, message: localizeEngineWarning('en', u) };
  });
}

type Handler = BusCommandHandler<CommandBusDeps>;

/** Comandos de escritura que no modifican la escena (ajustes y exportaciones): no se bloquean. */
const NON_SCENE_WRITES = new Set(['set_printer_profile', 'set_unit_system', 'export_stl', 'export_3mf', 'export_obj', 'set_project_info']);

const brief = (o: SceneObject) => ({ id: o.id, name: o.name });
/**
 * `stats` del bus en dimensiones de mundo (rotación y escala aplicadas), igual que el MCP headless.
 * El contrato del bus usa los ejes del usuario (Z arriba): ver `commandAxes.ts`.
 */
const worldStats = (o: SceneObject) => statsToUser(engine.computeWorldStats(o.mesh, o.rotation, o.scale));
const withStats = (o: SceneObject) => ({ id: o.id, name: o.name, stats: worldStats(o) });

/** Convierte un resultado vacío de una acción del store en un error tipado. */
function required<T>(value: T, command: string): NonNullable<T> {
  const empty = value === null || value === undefined || value === false || (Array.isArray(value) && value.length === 0);
  if (empty) throw new CommandError('failed', 'bus.error.failed', { command });
  return value as NonNullable<T>;
}

const HANDLERS: Record<KuraCommandRequest['command'], Handler> = {
  ...MEASURE_HANDLERS,
  ...EXPORT_HANDLERS,
  ...REPAIR_HANDLERS,
  ...ROLE_HANDLERS,
  ...SCREW_FIT_HANDLERS,
  ...PIPE_COUPLING_HANDLERS,
  ...RECIPE_HANDLERS,
  ...ADDON_HANDLERS,
  ...SMOOTH_ORIENT_HANDLERS,
  ...PLATE_ARRANGE_HANDLERS,
  ...PATTERN_HANDLERS,
  ...PLATE_HANDLERS,
  ...PROJECT_INFO_HANDLERS,
  ...ASSEMBLY_INSTRUCTIONS_HANDLERS,
  get_scene_state: (_p, { get }) => {
    const s = get();
    return {
      engineReady: s.engineReady,
      uiDensity: s.uiDensity,
      unitSystem: s.unitSystem,
      language: s.language,
      printerProfile: s.printerProfile,
      selectedIds: s.selectedIds,
      objects: s.objects.map((o) => ({
        id: o.id, name: o.name, source: o.source, primitiveType: o.primitiveType,
        ...transformToUser(o), color: o.color,
        materialPreset: o.materialPreset ?? 'pla_matte', role: o.role, isHole: o.role === 'negative', visible: o.visible,
        locked: o.locked, stats: worldStats(o), groupId: o.groupRef ?? null, plateId: o.plateRef ?? null,
        // Vínculo de partes (`core/scene/pieceLinks.ts`): las partes de un mismo objeto de un 3MF.
        pieceId: o.pieceRef ?? null,
      })),
      groups: groupSchema.groupHierarchy(s),
      // Placas (detalle en `list_plates`) y modo de vista: imprimir o armado.
      layout: s.layout,
      plateCount: s.plates.length,
      activePlateId: resolveActivePlate(s.plates, s.activePlateId)?.id ?? null,
    };
  },

  create_primitive: async (p, { get }, command) => {
    const { type, params, ...options } = schema.parseCreatePrimitive(p);
    // `position`, `rotation` y `scale` llegan en ejes del usuario (Z arriba), como en el modo sin interfaz
    const obj = required(await get().createPrimitive(type, params, {
      ...options,
      position: vecFromUser(options.position),
      rotation: rotationFromUser(options.rotation),
      scale: scaleFromUser(options.scale),
    }), command);
    // Bordes: tamaño aplicado y si se acotó al tope de las medidas (nunca en silencio).
    return { ...withStats(obj), ...transformToUser(obj), ...edgeReport(obj.primitiveType, obj.primitiveParams) };
  },

  update_primitive_params: async (p, { get }, command) => {
    const { target, edit } = parseUpdatePrimitiveParams(get(), p);
    const obj = required(await get().updatePrimitiveParams(target.id, edit), command);
    return {
      ...withStats(obj),
      primitiveType: obj.primitiveType,
      ...(edit.kind === 'primitive' ? { primitiveParams: obj.primitiveParams, ...edgeReport(obj.primitiveType, obj.primitiveParams) } : { thread: obj.parametric?.thread }),
    };
  },

  create_thread: async (p, { get }, command) => {
    const options = schema.parseThread(p);
    return withStats(required(await get().createThreadObject(options, {
      targetId: schema.resolveThreadTarget(get(), p, options.kind)?.id, name: schema.readObjectName(p), placement: schema.readPlacement(p),
    }), command));
  },

  import_svg: async (p, { get }, command) =>
    brief(required(await get().importSvgModel(schema.parseImportSvg(p), schema.readPlacement(p)), command)),

  transform_object: (p, { get }, command) => {
    const { target: { id }, pose, meta, dropToBed, centerOnBed } = schema.parseTransform(get(), p);
    const onBed = dropToBed || centerOnBed;
    if (onBed) assertPrintLayout(get().layout);
    // Todo lo pedido entra en un solo paso de deshacer: lo registra el primer cambio. El bloqueo va al final.
    const posed = Object.keys(pose).length > 0;
    if (posed) {
      get().setObjectTransform(id, { position: vecFromUser(pose.position), rotation: rotationFromUser(pose.rotation), scale: scaleFromUser(pose.scale) }, true);
    }
    if (centerOnBed) get().centerObjectOnBed(id, !posed);
    else if (dropToBed) get().dropObjectToBed(id, !posed);
    if (Object.keys(meta).length > 0) get().updateObjectsMeta([id], meta, !posed && !onBed);
    const updated = required(get().objects.find((o) => o.id === id), command);
    // El mismo resumen que responde el modo sin interfaz: el estado que quedó.
    return objectSummaryToUser(summarizeObject({ ...updated, stats: engine.computeWorldStats(updated.mesh, updated.rotation, updated.scale) }));
  },

  delete_object: (p, { get }) => {
    const ids = schema.parseDelete(get(), p).map((o) => o.id);
    get().deleteObjects(ids);
    return { deleted: ids };
  },

  duplicate_object: (p, { get }, command) =>
    required(get().duplicateObjects(schema.parseDuplicate(get(), p).map((o) => o.id)), command).map(brief),

  boolean_operation: async (p, { get }, command) => {
    const { op, target, tools, ...options } = schema.parseBoolean(get(), p);
    const result = required(await get().runBooleanOnSelection(op, target.id, tools.map((o) => o.id), options), command);
    // Mismo contrato que el MCP headless: ids consumidos (una herramienta que no corta nada queda en la escena) e id resultante explícitos.
    return { ...withStats(result), resultId: result.id, consumedIds: [target.id, ...tools.map((o) => o.id)].filter((id) => !get().objects.some((o) => o.id === id)) };
  },

  hollow_object: async (p, { get }, command) => {
    const { target, ...opts } = schema.parseHollow(get(), p);
    required(await get().hollowObject(target.id, { enabled: true, ...opts }), command);
    return { id: target.id };
  },

  plane_cut: async (p, { get }, command) => {
    const { target, options: userOptions } = schema.parsePlaneCut(get(), p);
    const options = {
      ...userOptions,
      ...planeFromUser(userOptions.axis, userOptions.offset),
      keepMode: keepModeFromUser(userOptions.axis, userOptions.keepMode),
    };
    return required(await get().planeCutObject(target.id, options), command).map(brief);
  },

  fit_to_bed: async (p, deps, command) => {
    const { get } = deps;
    const { targets, bed, dryRun, alternative } = parseFitToBed(get(), p);
    const ids = targets.map((o) => o.id);
    // Con Dividir apagado, la alternativa «Dividir» no se ofrece (su herramienta respondería `module-disabled`).
    const view = { splitEnabled: isCommandEnabledIn('split_for_bed', disabledModules()) };
    if (alternative === 'split' && !view.splitEnabled) throw moduleDisabledError(moduleOfCommand('split_for_bed')!, (key) => deps.tr(key));
    if (dryRun || !alternative) return { dryRun: true, ...fitAnalysisToUser(required(await get().analyzeFitToBed(ids, bed), command), view) };
    const out = required(await get().applyFitToBed(ids, alternative, bed), command);
    return { dryRun: false, applied: alternative, factor: out.applied.factor, ...fitAnalysisToUser(out.analysis, view) };
  },

  validate_assembly: async (p, { get }, command) => {
    const targets = parseValidateAssembly(get(), p);
    return assemblyResponseToUser(required(await get().validateSplitAssembly(targets), command));
  },

  split_disconnected: async (p, { get }, command) => {
    const { id } = schema.parseEditableTarget(get(), p);
    return required(await get().splitDisconnectedObject(id), command).map(brief);
  },

  group_objects: (p, { get }, command) => {
    const { objects, name } = groupSchema.parseGroupObjects(get(), p);
    const group = required(get().groupObjects(objects.map((o) => o.id), name), command);
    return { id: group.id, name: group.name, objectIds: objects.map((o) => o.id) };
  },

  ungroup: (p, { get }, command) => {
    const groupId = groupSchema.parseUngroup(get(), p);
    // Sin grupo o con piezas bloqueadas devuelve 0 y registra cuál de los dos es el motivo.
    return { ungrouped: required(get().ungroupObjects(groupId) || null, command) };
  },

  combine_objects: (p, { get }, command) => {
    const { objects, name } = groupSchema.parseCombine(get(), p);
    const obj = required(get().combineObjects(objects.map((o) => o.id), name), command);
    return { ...brief(obj), volumeMm3: obj.stats.volumeMm3 };
  },

  separate_bodies: async (p, { get }, command) => {
    const target = groupSchema.parseSeparate(get(), p);
    return required(await get().separateBodies(target.id), command).map(brief);
  },

  split_by_color: async (p, { get }, command) => {
    const { target, depthMm } = schema.parseSplitByColor(get(), p);
    const parts = required(await get().splitObjectByColor(target.id, depthMm === undefined ? {} : { depthMm }), command);
    return parts.map((o) => ({ ...brief(o), color: o.color, volumeMm3: o.stats.volumeMm3 }));
  },

  apply_texture: (p, { get }, command) => {
    const { target, options } = schema.parseTexture(get(), p);
    required(get().applyTextureToObject(target.id, options), command);
    return { id: target.id };
  },

  paint_object: (p, { get }) => {
    const { target, color: rawColor, localPoint } = schema.parsePaint(get(), p);
    if (isReference(target)) throw new CommandError('precondition', 'reference.toast.notAllowed');
    const point = localPoint ? fromUserVector(localPoint) : null;
    // Antes de tocar el color elegido: si el punto no toca la pieza, el comando no cambia nada.
    const { brushRadiusMm: radiusMm } = OPERATION_DEFAULTS.paint;
    if (point) schema.assertBrushReaches(target, point, radiusMm);
    const color = rawColor ?? get().paintColor;
    get().setPaintSettings({ paintColor: color });
    // El pincel del comando es fijo: el tamaño que la persona dejó en su panel no cambia lo que se pide.
    get().paintObjectSurface(target.id, point, null, point ? 'brush' : 'whole', undefined, { radiusMm, refineEdge: true });
    return { id: target.id, color };
  },

  set_printer_profile: (p, { get }) => {
    get().setPrinterProfile(schema.parsePrinterProfile(p));
    return get().printerProfile;
  },

  set_unit_system: (p, { get }) => {
    const unit = schema.parseUnit(p);
    get().setUnitSystem(unit);
    return { unit };
  },

  set_material: (p, { get }) => {
    const { target, materialPreset } = schema.parseMaterial(get(), p);
    get().setObjectMaterial(target.id, materialPreset);
    return { id: target.id, materialPreset };
  },

  generate_mold: async (p, { get }, command) => {
    const { target, options } = schema.parseMold(get(), p);
    return required(await get().generateMoldForObject(target.id, options, schema.readPlacement(p)), command).map(brief);
  },

  project_on_surface: async (p, { get }, command) => {
    const { target, options: userOptions } = schema.parseProjection(get(), p);
    const options = { ...userOptions, axis: projectionAxisFromUser(userOptions.axis) };
    return withStats(required(await get().projectOnObjectSurface(target.id, options), command));
  },

  analyze_printability: async (p, { get }, command) => {
    const { target, infillPercent, overhangAngleDeg, materialPreset } = schema.parsePrintability(get(), p);
    const report = required(await get().runPrintabilityCheck(target.id, infillPercent, overhangAngleDeg, undefined, materialPreset), command);
    // Peso y filamento son una referencia muy aproximada (el valor real depende del slicer): no entran en el puntaje.
    return { ...report, approximate: true };
  },

  // Devuelve el informe aunque no se aplique (sin reducción o «Sin pérdida» rechazado: `applied: false`).
  // `dryRun`: el mismo informe sin tocar la escena ni el historial (queda guardado: aplicar después no recalcula).
  simplify_mesh: async (p, { get }, command) => {
    const { target, request, dryRun } = schema.parseSimplify(get(), p);
    if (dryRun) {
      const previewed = required(await get().previewSimplify(target.id, request, { rethrow: true }), command);
      return { id: target.id, dryRun: true, ...simplifyReportToUser(previewed) };
    }
    let report: SimplifyReport | null = null;
    await get().simplifySelectedMesh(target.id, request, { onReport: (r) => { report = r; } });
    const done = required(report as SimplifyReport | null, command);
    return { id: target.id, ...simplifyReportToUser(done) };
  },

  refine_mesh: async (p, { get }, command) => {
    const { target, targetEdgeLengthMm, smooth } = schema.parseRefine(get(), p);
    required(await get().refineSelectedMesh(target.id, targetEdgeLengthMm, smooth), command);
    const updated = get().objects.find((o) => o.id === target.id);
    return updated ? worldStats(updated) : null;
  },

  convex_hull: async (p, { get }, command) => {
    const { targets, name } = schema.parseHull(get(), p);
    return withStats(required(await get().runConvexHull(targets.map((o) => o.id), name), command));
  },

  align_objects: (p, deps) => {
    const { mode, objects, spacingIgnored } = schema.parseAlign(deps.get(), p);
    if (mode === 'arrange_grid') assertPrintLayout(deps.get().layout);
    if (objects) deps.setSelectedIds(objects.map((o) => o.id));
    const result = deps.get().alignSelectedObjects(alignModeFromUser(mode));
    return { mode, moved: result?.moved ?? 0, fitsBed: result?.fitsBed ?? true, ...(spacingIgnored ? { ignoredParams: ['spacingMm'] } : {}) };
  },

  mirror_object: (p, deps, command) => {
    // Con plano, base, desplazamiento o «conservar el original» es el espejo con copia (mismo plan que el panel «Patrón»).
    if (isMirrorPlaneRequest(p)) return mirrorWithPlane(p, deps);
    const { get } = deps;
    const { target, axis } = schema.parseMirror(get(), p);
    required(get().mirrorObject(target.id, axisFromUser(axis)), command);
    return { id: target.id, axis };
  },

  detect_structures: async (p, { get }, command) => {
    const { target, creaseAngleDeg, limits } = schema.parseDetect(get(), p);
    const seg = required(await get().detectObjectStructures(target.id, creaseAngleDeg, limits), command);
    return {
      objectId: seg.objectId,
      method: seg.method,
      totalTriangles: seg.totalTriangles,
      regions: seg.regions.map((r) => structureRegionToUser({
        id: r.id, labelEs: r.labelEs, labelEn: r.labelEn, archetype: r.archetype, color: r.color,
        triangleCount: r.triangleCount, percentOfModel: r.percentOfModel, percentBasis: r.percentBasis, dimensionsMm: r.dimensionsMm,
        centerMm: r.centerMm, confidence: r.confidence, isDisconnectedShell: r.isDisconnectedShell,
      })),
    };
  },

  colorize_structures: async (p, { get }, command) => {
    const { target, creaseAngleDeg } = schema.parseColorize(get(), p, get().activeSegmentation?.objectId);
    required(await get().colorizeDetectedStructures(target.id, creaseAngleDeg), command);
    return { objectId: target.id, regionsCount: get().activeSegmentation?.regions.length ?? 0 };
  },

  extract_structure: async (p, { get }, command) => {
    const input = schema.parseExtract(get(), p);
    if (input.objectId && get().activeSegmentation?.objectId !== input.objectId) {
      await get().detectObjectStructures(input.objectId);
    }
    const seg = get().activeSegmentation;
    if (!seg) throw new CommandError('precondition', 'bus.error.runDetectFirst');
    const region = seg.regions.find((r) => r.id === input.regionId)
      ?? (input.regionIndex !== undefined ? seg.regions[input.regionIndex] : undefined);
    if (!region) throw new CommandError('not-found', 'bus.error.regionNotFound');
    return withStats(required(await get().extractDetectedStructure(region.id, input.removeFromSource), command));
  },

  capture_viewport: () => {
    const dataUrl = captureViewportPng();
    if (!dataUrl) throw new CommandError('precondition', 'bus.error.viewportNotReady');
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    return { mimeType: 'image/png', base64, dataUrl };
  },
};

/**
 * Respuesta del bus: la estándar más el código de error tipado cuando falla. Si el fallo vino del
 * motor geométrico, `errorCode` es el código estable del `EngineError` (p. ej. `HOLLOW_WALL_TOO_THICK`). Si una acción no
 * hizo nada, trae el motivo que registró (`actionOutcome.ts`); si no registró ninguno, el genérico.
 */
export type CommandBusResponse = KuraCommandResponse & { errorCode?: RefusalCode | EngineErrorCode };

/** Crea la función `executeCommand` del store a partir de sus dependencias. */
export function createCommandBus(deps: CommandBusDeps) {
  return async (req: BusCommandRequest, source: CommandSourceType = 'ui'): Promise<CommandBusResponse> => {
    const command = String(req.command);
    deps.engineWarnings?.clear();
    let outcome: OwnView['outcome'] | undefined;
    try {
      // Un comando inexistente es `unknown-command` desde cualquier origen, antes de la política de solo lectura.
      const handler: Handler | ModuleCommandHandler | undefined = Object.prototype.hasOwnProperty.call(HANDLERS, command)
        ? HANDLERS[command as KuraCommandRequest['command']]
        : Object.prototype.hasOwnProperty.call(MODULE_HANDLERS, command)
          ? MODULE_HANDLERS[command as ModuleCommandName]
          : undefined;
      if (!handler) throw new CommandError('unknown-command', 'bus.error.unknownCommand', { command: command.slice(0, 64) });
      // Un comando de un módulo apagado no se ejecuta desde ningún origen; el mensaje nombra el módulo.
      const owner = moduleOfCommand(command);
      if (owner && !isModuleEnabled(owner.id)) {
        throw moduleDisabledError(owner, (key) => deps.tr(key));
      }
      if (source === 'mcp' && !isMcpCommandAllowed(command, deps.get().mcpConfig.readOnly)) {
        throw new CommandError('read-only', 'bus.error.readOnly');
      }
      const sceneWrite = !NON_SCENE_WRITES.has(command) && moduleCommand(command)?.sceneWrite !== false;
      if (!isReadCommand(command) && sceneWrite && deps.isInteractionLocked()) {
        throw new CommandError('busy', 'bus.error.busy');
      }
      const params = req.params;
      if (params !== undefined && params !== null && (typeof params !== 'object' || Array.isArray(params))) {
        throw new CommandError('invalid-params', 'bus.error.invalidParam', { param: 'params', expected: 'object' });
      }
      // Un parámetro que aporta un módulo apagado (p. ej. `cuts` de «Cortes a mano») tampoco se acepta.
      const optionOwner = disabledOptionOwner(command, params, disabledModules());
      if (optionOwner) throw moduleDisabledError(optionOwner, (key) => deps.tr(key));
      // Los avisos que agrega el propio comando van aparte: otro que empiece a la vez vacía los comunes.
      const added: EngineWarning[] = [];
      const engineWarnings = deps.engineWarnings && { ...deps.engineWarnings, add: (list: readonly EngineWarning[]) => void added.push(...list) };
      const execute = async (own?: OwnView) =>
        handler((params ?? {}) as RawParams, { ...deps, engineWarnings, ...(own ? { get: own.get, runSceneWrite: own.runSceneWrite } : {}) }, command, req.id);
      let lost: readonly EngineWarning[] = [];
      const result = await (deps.runUnattended ? deps.runUnattended((own) => (({ lost, outcome } = own), execute(own))) : execute());
      const warnings = [...lost, ...added, ...(deps.engineWarnings?.take() ?? [])];
      return warnings.length > 0 ? { id: req.id, ok: true, result, warnings: responseWarnings(warnings) } : { id: req.id, ok: true, result };
    } catch (err) {
      // Una acción del store que devolvió vacío: el motivo es el que registró ella (un fallo o un rechazo).
      const failure = outcome?.take();
      if (err instanceof CommandError && err.code === 'failed' && failure) {
        return { id: req.id, ok: false, error: failure.message, errorCode: failure.code ?? 'failed' };
      }
      if (err instanceof CommandError) {
        return { id: req.id, ok: false, error: deps.tr(err.key, err.params), errorCode: err.code };
      }
      if (isEngineError(err)) {
        // El mismo texto que el aviso de la app, si ya se informó.
        const error = failure?.code === err.code ? failure.message : localizeEngineErrorForUser(deps.get().language, err);
        return { id: req.id, ok: false, error, errorCode: err.code };
      }
      if (isEngineCancelled(err)) return { id: req.id, ok: false, error: deps.tr('store.operationCancelled'), errorCode: 'cancelled' };
      return { id: req.id, ok: false, error: localizeEngineErrorForUser(deps.get().language, err), errorCode: 'failed' };
    }
  };
}
