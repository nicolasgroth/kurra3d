/**
 * @file src/store/slices/ioSlice.ts
 * @description Slice de importación y exportación: SVG extruido, relieve de imagen, mallas
 * STL/3MF/OBJ/PLY (escena o como módulo +/− sobre un objetivo), colocación de importaciones y
 * exportación única (STL, 3MF, OBJ+MTL, GLB, PLY).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { importPartsPhase, importStagePhase, parseImportParts, type ImportStage } from '../importPhase';
import * as engine from '../../engine';
import { HOLE_HELPER_COLOR, importSvg, imageRelief, positionOnTarget, readSvgContours } from '../../core/operations';
import { announceFreePlacement, createFreePlacer, type FreePlacer } from '../freePlacement';
import { buildSceneObject } from '../../core/scene/sceneObjects';
import { resolveModuleTarget } from '../../core/scene/sceneRules';
import { PRINT_COLOR_PALETTE, type ImageTo3DOptions, type SceneObject, type Vec3 } from '../../types/kura';

type ImageShapeMode = NonNullable<ImageTo3DOptions['shapeMode']>;
import { isTauriRuntime, MAX_MODEL_FILE_BYTES, openLocalFile, openLocalFiles } from '../../utils/platformBridge';
import { flushRecoveryDraft } from '../../project/recoveryFlush';
import { placementBedSize } from '../bedSize';
import { cloneSnapshot, isProjectDirty } from '../projectDocument';
import { createModelIoActions, type ModelImportSource } from '../modelIoActions';
import { loadInitialImportPlacement, STORAGE_IMPORT_PLACEMENT_KEY, writeStorage } from '../preferencesStorage';
import { tagModelImport } from '../historyLabels';
import { captureRecentFiles, rememberModelImports } from '../recentModelImports';
import { useFocoLayout } from '../focoLayout';
import { createExportTracking } from '../exportTracking';
import type { CancellableTask } from '../ownedCancel';
import { sharedSliceState } from '../sharedSliceState';
import type { StoreContext } from '../storeContext';
import { manualAxisText, mixedOrientationTarget } from '../importResultNotices';
import { straightenImported } from '../straightenImport';
import type { KuraStoreState } from '../storeTypes';

/** Lee un archivo STL, 3MF, OBJ o PLY en el Worker: piezas centradas listas para anclar a un objetivo. */
async function parseModelBufferToMeshes(file: { name: string; buffer: ArrayBuffer }) {
  // Los lectores ya validan índices, NaN, límites y orientación; aquí solo se centra cada pieza.
  const model = await engine.parseModelFileAsync(file.name, file.buffer);
  const parts = model.parts.map((part) => ({
    name: part.name || file.name.replace(/\.[^.]+$/, ''),
    mesh: engine.normalizeMeshToBed(part.mesh),
    color: part.color,
  }));
  return { parts, sourceParts: model.parts, warnings: model.warnings ?? [], assumedUpAxis: model.assumedUpAxis };
}

export function createIoSlice(ctx: StoreContext): Partial<KuraStoreState> {
  const { set, get, tr, pushHistory, runExclusive, runtime, projectErrorMessage, opCtx, reportEngineWarnings } = ctx;

  /** Igual que en `importModelFiles`: no se importa durante otra operación, la IA o un arrastre. */
  const rejectWhileBusy = () => {
    const state = get();
    if (state.projectBusy || state.busyOperation || state.aiBusy || runtime.transformSnapshotBeforeDrag) {
      ctx.refuse('fileProject.busy');
      return true;
    }
    return false;
  };

  // Tras importar se encuadra SIEMPRE todo lo importado (con margen y descontando paneles): con
  // `ensure` un conjunto grande que ya asomaba en pantalla quedaba diminuto o a medias.
  /** Fase de la importación en la barra de progreso (no pisa un avance por piezas del motor). */
  const setImportStage = (stage: ImportStage) => {
    const progress = get().busyProgress;
    if (!progress || progress.name !== 'import_mesh' || parseImportParts(progress.phase)) return;
    const phase = importStagePhase(stage);
    if (progress.phase !== phase) set({ busyProgress: { ...progress, phase } });
  };
  const fitImported = (_preset: 'fit' | 'ensure', ids?: string[]) => get().requestCameraPreset('fit', ids);
  const repairDeps = { repairMesh: (id: string) => get().repairObjectMesh(id), repairMeshes: (groups: string[][]) => get().repairObjectMeshes(groups) };
  const exportTracking = sharedSliceState(ctx.runtime, 'exportTracking', () => createExportTracking((args) => ctx.startEngineJob('export', args), ctx.trackBackground, isTauriRuntime));
  /** Avisos de negativos sin aplicar de la última exportación. */
  const negativeToasts = sharedSliceState<string[]>(ctx.runtime, 'negativeToasts', () => []);
  const modelIo = createModelIoActions({
    get: () => ({ ...get(), requestCameraPreset: fitImported }),
    set: (updater) => set((state) => updater(state) as Partial<KuraStoreState>),
    tr,
    // La importación entra por tandas: su paso de deshacer guarda la escena de antes de empezar.
    pushHistory: (before) => (before ? ctx.pushHistoryStep(cloneSnapshot(before.objects, before.selectedIds, before.groups, before.plates ?? get().plates, get().layout)) : pushHistory()),
    buildObject: ({ name, mesh, position, color, role, rotation, scale, stats }) =>
      (setImportStage('place'), buildSceneObject({ name, source: 'imported', mesh, position, rotation, scale, stats, color: color || PRINT_COLOR_PALETTE[get().objects.length % PRINT_COLOR_PALETTE.length], role })),
    onBuildProgress: (done, total) => {
      const progress = get().busyProgress;
      if (progress) set({ busyProgress: { ...progress, phase: importPartsPhase(done, total), done, total } });
    },
    refuse: ctx.refuse,
    noteCancelled: ctx.noteCancelled,
    exportFiles: exportTracking.exportFiles,
    beforeExportSave: exportTracking.beforeSave,
    reportWarnings: reportEngineWarnings,
    reportNegatives: (warnings) => {
      for (const id of negativeToasts.splice(0)) get().expireToast(id);
      const before = new Set(get().toasts.map((toast) => toast.id));
      reportEngineWarnings(warnings);
      negativeToasts.push(...get().toasts.map((toast) => toast.id).filter((id) => !before.has(id)));
    },
    openSimplify: (id) => get().requestSimplifyPanel(id, { mode: 'target' }),
    ...repairDeps,
    separateBodies: (id) => void get().splitDisconnectedObject(id),
    straighten: (files) => get().straightenImported(files),
    bedSize: () => {
      setImportStage('place');
      return placementBedSize(get());
    },
    // Antes de un modelo grande: si hay cambios sin guardar, el borrador de recuperación queda escrito.
    ensureRecoveryDraft: async () => {
      if (isProjectDirty(get())) await flushRecoveryDraft();
    },
  });

  const freePlacer = () => createFreePlacer(get);

  /** Agrega un objeto creado, lo selecciona, avisa con su nombre y lo deja a la vista. */
  const addCreated = (obj: SceneObject, toastKey: 'toast.imported' | `toast.imageDone.${ImageShapeMode}`, free: FreePlacer) => {
    pushHistory();
    set((state) => ({ objects: [...state.objects, obj], selectedIds: [obj.id], selectionByUser: false }));
    get().addResultToast(tr(toastKey, { name: obj.name }));
    announceFreePlacement(get(), tr, free.result, obj.id);
    return obj;
  };

  return {
    importModelAsModule: async (file, mode, targetId) => {
      if (rejectWhileBusy()) return null;
      return runExclusive(`import_module_${mode}`, null, async () => {
        await get().initEngine();
        const { parts: parsedParts, sourceParts, warnings, assumedUpAxis } = await parseModelBufferToMeshes(file);
        if (parsedParts.length === 0) return null;

        const state = get();
        const targetObj = resolveModuleTarget(state.objects, state.selectedIds, targetId);
        const isHole = mode === 'negative';
        const prefix = isHole ? '−' : '+';
        const created = parsedParts.map((part) => {
          const position: Vec3 | undefined = targetObj ? positionOnTarget(targetObj, part.mesh) : undefined;
          return buildSceneObject({
            name: `${prefix} ${part.name}`,
            source: 'imported',
            mesh: part.mesh,
            position,
            color: isHole ? HOLE_HELPER_COLOR : part.color || PRINT_COLOR_PALETTE[0],
            role: isHole ? 'negative' : 'solid',
          });
        });

        pushHistory();
        const now = Date.now();
        set((prev) => ({
          objects: [...prev.objects, ...created],
          selectedIds: isHole || !targetObj ? created.map((c) => c.id) : [targetObj.id, ...created.map((c) => c.id)],
          selectionByUser: false,
          spawnedAtById: { ...prev.spawnedAtById, ...Object.fromEntries(created.map((c) => [c.id, now])) },
        }));
        get().addResultToast(tr('toast.modularHelperCreated', { mode: prefix, name: created[0].name }));
        const entries = created.map((object, i) => ({ object, part: sourceParts[i], fileName: file.name }));
        reportEngineWarnings(warnings, mixedOrientationTarget(entries, { tr, ...repairDeps }));
        // Va anclada a su pieza, no a la cama: enderezarla con el botón la soltaría. Al final, para que
        // ningún otro aviso lo tape.
        if (assumedUpAxis) get().addToast(manualAxisText(tr, [file.name]), 'info');
        return created[0];
      });
    },

    importModelAsModuleFromDialog: async (mode, targetId) => {
      const file = await openLocalFile('.stl,.3mf,.obj,.ply');
      if (!file) return null;
      return get().importModelAsModule(file, mode, targetId);
    },

    importSvgModel: async (options, placement) =>
      runExclusive('import_svg', null, async () => {
        await get().initEngine();
        // Los contornos se leen aquí (SVGLoader necesita DOMParser); la extrusión corre en el Worker.
        const mesh = await ctx.runEngine('svgMesh', { options, contours: readSvgContours(options) });
        const free = freePlacer();
        const obj = await importSvg(opCtx(), options, { name: options.name || 'SVG Extruido', color: PRINT_COLOR_PALETTE[0], place: placement === 'origin' ? undefined : free.place }, mesh);
        return addCreated(obj, 'toast.imported', free);
      }),

    generateImageRelief: async (options) =>
      runExclusive('image_to_3d', null, async () => {
        await get().initEngine();
        // La malla se genera en el Worker (se transfiere una copia del RGBA: el diálogo la conserva
        // para reintentar) y se ubica después en un hueco libre de la escena vigente.
        const mesh = await ctx.runEngine('imageReliefMesh', { options });
        const free = freePlacer();
        const obj = await imageRelief(opCtx(), options, { name: options.name || 'Relieve 3D', color: PRINT_COLOR_PALETTE[6], place: free.place }, mesh);
        return addCreated(obj, `toast.imageDone.${options.shapeMode ?? 'flat'}`, free);
      }),

    importPlacementMode: loadInitialImportPlacement(),
    setImportPlacementMode: (mode) => {
      writeStorage(STORAGE_IMPORT_PLACEMENT_KEY, mode);
      set({ importPlacementMode: mode });
    },

    importMeshFromDialog: async (placement, options) => {
      let files: ModelImportSource[];
      try {
        files = await openLocalFiles(engine.MODEL_IMPORT_ACCEPT, MAX_MODEL_FILE_BYTES);
      } catch (err) {
        get().addToast(tr('toast.errorPrefix', { message: projectErrorMessage(err) }), 'error');
        return;
      }
      if (files.length > 0) await get().importModelFiles(files, { placement, asReference: options?.asReference });
    },

    rescaleObjects: (ids, factor) => (rejectWhileBusy() ? false : modelIo.rescaleObjects(ids, factor)),
    straightenImported: (files) => (rejectWhileBusy() ? false : straightenImported(ctx, files)),

    importModelFiles: async (files, options) => {
      if (files.length === 0) return false;
      if (rejectWhileBusy()) return false;
      return runExclusive(
        'import_mesh',
        false,
        async () => {
          await get().initEngine();
          // La lectura corre en su propio Worker: la barra de progreso la puede cancelar (botón o Esc).
          const controller = new AbortController();
          const job: CancellableTask = { cancel: () => controller.abort() };
          ctx.runtime.activeJob = job;
          const progress = get().busyProgress;
          if (progress) set({ busyProgress: { ...progress, cancellable: true } });
          try {
            // Etapas visibles en la barra: leer el archivo, interpretarlo (Worker) y colocarlo en la escena.
            setImportStage('read');
            const accepted: ModelImportSource[] = [];
            const snapshots = useFocoLayout.getState().enabled ? captureRecentFiles(controller.signal) : undefined;
            const staged = files.map((file) => ({
              ...file,
              onParsed: () => accepted.push(file),
              recentBlob: () => snapshots?.files.get(file),
              read: async () => {
                setImportStage('read');
                const data = await file.read();
                // Al devolver el buffer el Worker puede transferirlo y desconectarlo.
                if (snapshots) await snapshots.capture(file, data);
                controller.signal.throwIfAborted();
                setImportStage('parse');
                return data;
              },
            }));
            const previous = get().past.at(-1);
            const inserted = await modelIo.importModelFiles(staged, { ...options, signal: controller.signal });
            if (inserted) {
              // No publicar lecturas parciales si la inserción se canceló. Cada acceso usa
              // la fuente original, nunca la envoltura de progreso de esta operación.
              const sources = accepted.filter(file => !/\.mtl$/i.test(file.name));
              const step = get().past.at(-1);
              if (step && step !== previous && sources.length) tagModelImport(step, sources[0].name, sources.length);
              // La decisión se toma al iniciar el lote. Clásico etiqueta el historial
              // pero no publica archivos temporales en la lista privada de Foco.
              if (snapshots) void rememberModelImports(accepted, Boolean(options?.asReference), snapshots);
            }
            return inserted;
          } finally {
            if (ctx.runtime.activeJob === job) ctx.runtime.activeJob = null;
            const current = get().busyProgress;
            if (current) set({ busyProgress: { ...current, cancellable: false } });
          }
        },
        { onError: (err) => get().addToast(tr('toast.errorPrefix', { message: projectErrorMessage(err) }), 'error') },
      );
    },

    // Un segundo pedido (doble Enter en «Exportar») no se encola detrás de la exportación en curso: se rechaza y se avisa.
    exportModel: (request) => {
      if (!exportTracking.isRunning()) return exportTracking.run(() => modelIo.exportModel(request));
      ctx.refuse('export.alreadyRunning');
      return Promise.resolve(false);
    },
    exportSceneStl: async (onlySelected = false, plateId) =>
      modelIo.exportModel({ format: 'stl', scope: onlySelected ? 'selection' : 'scene', ...(plateId ? { plateId } : {}) }),
    exportScene3mf: async (onlySelected = false, plateId, piecesAsObjects) =>
      modelIo.exportModel({
        format: '3mf', scope: onlySelected ? 'selection' : 'scene', ...(plateId ? { plateId } : {}),
        ...(piecesAsObjects === false ? { piecesAsObjects } : {}),
      }),
    exportSceneObj: async (onlySelected = false, plateId, upAxis, fileName) =>
      modelIo.exportModel({
        format: 'obj', scope: onlySelected ? 'selection' : 'scene', ...(plateId ? { plateId } : {}),
        ...(upAxis ? { objUpAxis: upAxis } : {}), ...(fileName ? { fileName } : {}),
      }),
  };
}
