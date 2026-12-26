/**
 * @file src/store/exportCommands.ts
 * @description Comandos `export_stl`, `export_3mf` y `export_obj` del Command Bus, con las reglas de exportar por placa (lote P6):
 * cada pieza respecto de la cama de su placa y, con `plateId`, solo esa placa. Con bytes (MCP o sin interfaz), un
 * 3MF con piezas de varias placas lleva todas las placas en un archivo; un STL con varias placas pide `plateId` (un
 * STL no tiene placas y el MCP escribe un solo `.stl`). Sin bytes, la app guarda como el diálogo (varias placas en
 * STL = un ZIP con un archivo por placa). Lo que no tiene placa se excluye y se informa en `skippedUnplaced`. El 3MF
 * con bytes de la escena completa (sin `onlySelected` ni `plateId`) es el mismo archivo que guarda la app: grupos,
 * `Metadata/kura_scene.json`, placas del laminador y bandejas centradas (`fullSceneObjects`, `threeMfTrayCentering.ts`).
 * Con bytes, `objectIds` exporta solo esos objetos (sus sólidos visibles; con `plateId`, los de esa placa) y su 3MF no
 * es el de escena; `binary: false` da el STL en texto. Sin bytes, `objectIds` es un error: la descarga del navegador
 * exporta la escena o la selección. `export_obj` sigue las reglas del STL y agrega `upAxis` (eje hacia arriba, Z por
 * defecto): con bytes entrega el OBJ y su MTL. Exportar no cambia la selección, la escena ni el historial.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { projectMetaOf } from '../project/projectMeta3mf';
import { BRAND } from '../brand';
import * as engine from '../engine';
import { isPrintable } from '../core/scene/objectRole';
import { unappliedNegatives } from '../core/scene/unappliedNegatives';
import { t } from '../i18n';
import type { SceneObject } from '../types/kura';
import { exportFileBase, objMaterialBase } from '../utils/exportNaming';
import { CommandError } from './commandErrors';
import * as schema from './commandSchemas';
import type { RawParams } from './commandValidation';
import { selectExportTargets } from './exportTargets';
import { fullSceneObjects, onlyPlate, singleFilePlan, slicerOptionsOf } from './plateExportFlow';
import { printPosedObjects } from './sceneLayout';
import type { KuraStoreState } from './useKuraStore';

type Deps = {
  get: () => KuraStoreState;
  toBase64: (bytes: Uint8Array) => string;
  /** Avisos que viajan en la respuesta del bus. */
  engineWarnings?: { add: (warnings: readonly engine.EngineWarning[]) => void };
};

const triangles = (objs: SceneObject[]) => objs.reduce((acc, o) => acc + o.stats.triangles, 0);
const headless = () => typeof document === 'undefined';

function required<T>(value: T, command: string): NonNullable<T> {
  if (value === null || value === undefined || value === false) throw new CommandError('failed', 'bus.error.failed', { command });
  return value as NonNullable<T>;
}

/** Objetos de la escena a exportar: todos o, con `objectIds`, solo esos (en el orden de la escena). Un id que no existe es un error. */
function exportPool(state: KuraStoreState, objectIds?: string[]): SceneObject[] {
  const posed = printPosedObjects(state);
  if (!objectIds) return posed;
  const known = new Set(state.objects.map((o) => o.id));
  const unknown = objectIds.find((id) => !known.has(id));
  if (unknown !== undefined) throw new CommandError('not-found', 'bus.error.notFound', { id: unknown });
  const wanted = new Set(objectIds);
  return posed.filter((o) => wanted.has(o.id));
}

/** La descarga del navegador (sin bytes) no exporta por identificador: se avisa en vez de bajar la escena completa. */
function rejectIdsWithoutBytes(input: schema.ExportInput) {
  if (!input.objectIds) return;
  throw new CommandError('invalid-params', 'bus.error.invalidParam', {
    param: 'objectIds', expected: 'only with returnBytes or outputPath (the browser download exports the scene or the selection)',
  });
}

/**
 * Piezas a exportar (siempre en pose de impresión), ya reducidas a los `objectIds` y a la placa pedida. `fullScene`
 * (3MF de la escena completa, como la app): el plan lleva además lo oculto y los negativos, que solo viajan en los metadatos de escena.
 */
function scopedTargets(deps: Deps, input: schema.ExportInput, fullScene = false) {
  const state = deps.get();
  const plates = state.plates ?? [];
  if (input.plateId && !plates.some((p) => p.id === input.plateId)) throw new CommandError('not-found', 'bus.error.plateNotFound', { id: input.plateId });
  const selection = selectExportTargets(exportPool(state, input.objectIds), state.selectedIds, input.onlySelected);
  const targets = input.plateId ? onlyPlate(selection.targets, plates, input.plateId) : selection.targets;
  if (targets.length === 0) throw new CommandError('precondition', 'toast.nothingToExport');
  const plan = singleFilePlan(targets, plates, fullScene ? fullSceneObjects(state) : undefined);
  if (plan.targets.length === 0) throw new CommandError('precondition', 'toast.nothingToExport');
  // Sin guardar desde la app nadie más avisa: lo que sale sin el hueco de un negativo va en la respuesta.
  const exported = plan.targets.filter((o) => isPrintable(o)).map((o) => o.id);
  if (input.wantsBytes || headless()) deps.engineWarnings?.add(unappliedNegatives(printPosedObjects(state), exported).warnings);
  return { plan, skippedHoles: selection.holes.length, skippedReferences: selection.skippedReferences };
}

/** Piezas y cifras de respuesta de un formato que no guarda placas (STL, OBJ): con dos o más hay que elegir una. */
function onePlateTargets(deps: Deps, input: schema.ExportInput, format: 'STL' | 'OBJ') {
  const { plan, skippedHoles, skippedReferences } = scopedTargets(deps, input);
  if (plan.plateCount >= 2) throw new CommandError('precondition', 'bus.error.exportPlatesNeedPlateId', { count: plan.plateCount, format });
  const report = { triangleCount: triangles(plan.targets), skippedHoles, skippedReferences, skippedUnplaced: plan.excluded, plateCount: plan.plateCount };
  return { targets: plan.targets, report };
}

export const EXPORT_HANDLERS = {
  export_stl: async (p: RawParams, deps: Deps, command: string) => {
    const input = schema.parseExport(p);
    if (input.wantsBytes || headless()) {
      const { targets, report } = onePlateTargets(deps, input, 'STL');
      const binaryBytes = engine.exportSceneToBinarySTL(targets, engine.stlBrandHeader(BRAND));
      const bytes = input.binary ? binaryBytes : new TextEncoder().encode(engine.binaryStlToAscii(binaryBytes, BRAND.name));
      return { format: 'stl', binary: input.binary, bytesBase64: deps.toBase64(bytes), ...report };
    }
    rejectIdsWithoutBytes(input);
    if (input.plateId) scopedTargets(deps, input);
    required(await deps.get().exportSceneStl(input.onlySelected, input.plateId), command);
    return { format: 'stl' };
  },

  // `slicerTarget` está obsoleto: se acepta e ignora (un único 3MF estándar, compatible con OrcaSlicer, Bambu Studio, PrusaSlicer y Cura).
  export_3mf: async (p: RawParams, deps: Deps, command: string) => {
    const input = schema.parseExport(p);
    if (input.wantsBytes || headless()) {
      // Escena completa: el mismo 3MF que la app (`exportModel` con alcance de escena). Con `objectIds` no lo es.
      const fullScene = !input.onlySelected && !input.plateId && !input.objectIds;
      const { plan, skippedHoles, skippedReferences } = scopedTargets(deps, input, fullScene);
      const state = deps.get();
      const slicer = { ...slicerOptionsOf(state), ...(input.piecesAsObjects ? {} : { piecesAsObjects: false }) };
      const scene = fullScene ? { groups: state.groups ?? [] } : undefined;
      const bytes = engine.exportSceneTo3MF(plan.targets, state.unitSystem, undefined, BRAND, scene, plan.plateLayout, projectMetaOf(state), slicer);
      return {
        format: '3mf', bytesBase64: deps.toBase64(bytes), triangleCount: triangles(plan.targets.filter(isPrintable)), skippedHoles, skippedReferences,
        skippedUnplaced: plan.excluded, plateCount: plan.plateCount,
      };
    }
    rejectIdsWithoutBytes(input);
    if (input.plateId) scopedTargets(deps, input);
    required(await deps.get().exportScene3mf(input.onlySelected, input.plateId, input.piecesAsObjects), command);
    return { format: '3mf' };
  },

  export_obj: async (p: RawParams, deps: Deps, command: string) => {
    const input = schema.parseExportObj(p);
    const { upAxis } = input;
    if (input.wantsBytes || headless()) {
      const { targets, report } = onePlateTargets(deps, input, 'OBJ');
      const state = deps.get();
      const base = input.fileName ? objMaterialBase(input.fileName) : exportFileBase(undefined, state.projectName, targets, t(state.language, 'app.untitled'));
      const { obj, mtl } = engine.exportSceneToOBJ(targets, base, BRAND, upAxis);
      const enc = new TextEncoder();
      return {
        format: 'obj', upAxis, bytesBase64: deps.toBase64(enc.encode(obj)), mtlBase64: deps.toBase64(enc.encode(mtl)), mtlFileName: `${base}.mtl`,
        ...report,
      };
    }
    rejectIdsWithoutBytes(input);
    if (input.plateId) scopedTargets(deps, input);
    required(await deps.get().exportSceneObj(input.onlySelected, input.plateId, upAxis, input.fileName), command);
    return { format: 'obj', upAxis };
  },
};
