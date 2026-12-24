/**
 * @file src/store/useKuraStore.ts
 * @description Store central Zustand de Kurra Studio: compone los slices por responsabilidad
 * (documento, historial, selección y transformación, interfaz y preferencias, IA y MCP,
 * importación/exportación y operaciones geométricas) y el Command Bus unificado para UI, servidor
 * MCP y chat IA. La lógica de escena vive en `src/core`; aquí solo se ensambla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';
import { createCommandBus } from './commandBus';
import { createStoreContext, type StoreContext } from './storeContext';
import { requestCancelBusyOperation } from './cancelPrompt';
import { CommandError } from '../core/bus/commandErrors';
import { isEngineCancelled } from '../core/operations/engineClient';
import type { ModuleSceneWrite } from './modules/moduleBehaviorTypes';
import type { EngineTaskArgs, EngineTaskName, EngineTaskResult } from '../core/operations/engineTasks';
import type { SceneChange } from '../core/operations/operationTypes';
import type { SceneObject } from '../types/kura';
import type { KuraStoreState } from './storeTypes';
import { createUnattendedRunner, wrapActions } from './unattendedView';
import { createAiMcpSlice, hydrateSecrets } from './slices/aiMcpSlice';
import { createCreationSlice } from './slices/creationSlice';
import { createDocumentSlice } from './slices/documentSlice';
import { createGeometrySlice } from './slices/geometrySlice';
import { createHistorySlice } from './slices/historySlice';
import { createIoSlice } from './slices/ioSlice';
import { createPaintSlice } from './slices/paintSlice';
import { createPartsSlice } from './slices/partsSlice';
import { clearPreviewOnSelectionChange, createPreviewSlice, exitInteriorSectionOnTargetLoss } from './slices/previewSlice';
import { createSelectionSlice } from './slices/selectionSlice';
import { createViewModeSlice } from './slices/viewModeSlice';
import { clearSmoothOnSelectionChange, createSmoothSlice } from './slices/smoothSlice';
import { createParamsLossSlice } from './slices/paramsLossSlice';
import { clearSimplifyPreviewOnSelectionChange, createSimplifyPreviewSlice } from './slices/simplifyPreviewSlice';
import { createSplitSlice } from './slices/splitSlice';
import { createSplitJointsSlice } from './slices/splitJointsSlice';
import { createSplitPrefsSlice } from './slices/splitPrefsSlice';
import { createFitToBedSlice } from './slices/fitToBedSlice';
import { createFitCheckSlice, invalidateFitCheckOnSceneChange } from './slices/fitCheckSlice';
import { createConnectorCheckSlice } from './slices/connectorCheckSlice';
import { createOrientSlice, invalidateOrientOnSceneChange } from './slices/orientSlice';
import { closeActionOnTargetLoss } from './actionTargetGuard';
import { pruneResolvedToastsOnSceneChange } from './toastCenter';
import { resetToolWhenUnavailable } from './toolAvailabilityGuard';
import { createRecipesSlice } from './slices/recipesSlice';
import { createBedProfilesSlice } from './slices/bedProfilesSlice';
import { createMagnetSlice } from './slices/magnetSlice';
import { createScrewBossSlice } from './slices/screwBossSlice';
import { createKeyholeSlice } from './slices/keyholeSlice';
import { createScrewFitSlice } from './slices/screwFitSlice';
import { createCablePassSlice } from './slices/cablePassSlice';
import { createUiSlice } from './slices/uiSlice';
import { createMenuIdeasSlice } from './slices/menuIdeasSlice';
import { createGroupsSlice } from './slices/groupsSlice';
import { createPlatesSlice } from './slices/platesSlice';
import { createPlateArrangeSlice } from './slices/plateArrangeSlice';
import { createPatternSlice } from './slices/patternSlice';
import { createLayoutSlice } from './slices/layoutSlice';
import { createRepairSlice } from './slices/repairSlice';
import { createViewPrefsSlice } from './slices/viewPrefsSlice';

export type {
  ActiveDialogType,
  CameraPresetType,
  CommandSourceType,
  KuraStoreState,
  PaintBrushMode,
  SettingsTabType,
  ToastMessage,
} from './storeTypes';
export { captureProject, isProjectDirty } from './projectDocument';
/** Genera un token hexadecimal aleatorio seguro (re-exportado desde `utils/mcpTokenStore`). */
export { generateRandomTokenHex } from '../utils/mcpTokenStore';

/** Convierte un Uint8Array a Base64 de forma segura tanto en navegador como en Node.js. */
function uint8ToBase64(bytes: Uint8Array): string {
  const globalBuf = (
    globalThis as { Buffer?: { from: (arr: Uint8Array) => { toString: (enc: string) => string } } }
  ).Buffer;
  if (globalBuf) return globalBuf.from(bytes).toString('base64');
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/** `runSceneWrite` de los comandos de módulos (ver `ModuleSceneWrite`): las mismas piezas del contexto que los slices. */
function moduleSceneWrite(ctx: StoreContext): ModuleSceneWrite {
  return async <N extends EngineTaskName>(
    operation: string, inputs: SceneObject[], task: N, args: EngineTaskArgs<N>,
    apply: (result: EngineTaskResult<N>) => { change: SceneChange; select?: string[] } | null,
    ready?: EngineTaskResult<N>,
  ): Promise<EngineTaskResult<N>> => {
    const state: { ran: boolean; failure?: { error: unknown } } = { ran: false };
    const result = await ctx.runExclusive<EngineTaskResult<N> | null>(operation, null, async () => {
      state.ran = true;
      const out: EngineTaskResult<N> = ready ?? (await ctx.runEngine(task, args));
      ctx.assertCurrent(inputs);
      const applied = apply(out);
      // Sin cambio no hay paso de historial.
      if (!applied) return out;
      const { change, select } = applied;
      ctx.commitChange(change, select ? { select } : {});
      ctx.reportEngineWarnings(change.warnings);
      return out;
    }, {
      onError: (error) => {
        // Cancelar no es un error: aviso informativo y error tipado de cancelación (como los slices).
        if (isEngineCancelled(error)) {
          ctx.noticeCancelled();
          state.failure = { error: new CommandError('cancelled', 'store.operationCancelled') };
          return;
        }
        state.failure = { error };
        ctx.reportOperationError(error);
      },
    });
    if (!state.ran) throw new CommandError('busy', 'bus.error.busy');
    if (state.failure) throw state.failure.error;
    return result as EngineTaskResult<N>;
  };
}

export const useKuraStore = create<KuraStoreState>((rawSet, get, api) => {
  const ctx = createStoreContext(rawSet, get);
  const base = {
    ...createDocumentSlice(ctx),
    ...createUiSlice(ctx),
    ...createAiMcpSlice(ctx),
    ...createHistorySlice(ctx),
    ...createSelectionSlice(ctx),
    ...createCreationSlice(ctx),
    ...createGeometrySlice(ctx),
    ...createPaintSlice(ctx),
    ...createPartsSlice(ctx),
    ...createIoSlice(ctx),
    ...createPreviewSlice(ctx),
    ...createSplitSlice(ctx),
    ...createSplitJointsSlice(ctx),
    ...createSplitPrefsSlice(ctx),
    ...createFitToBedSlice(ctx),
    ...createFitCheckSlice(ctx),
    ...createConnectorCheckSlice(ctx),
    ...createOrientSlice(ctx),
    ...createRecipesSlice(ctx),
    ...createBedProfilesSlice(ctx),
    ...createMagnetSlice(ctx),
    ...createScrewBossSlice(ctx),
    ...createKeyholeSlice(ctx),
    ...createScrewFitSlice(ctx),
    ...createCablePassSlice(ctx),
    ...createMenuIdeasSlice(ctx),
    ...createGroupsSlice(ctx),
    ...createPlatesSlice(ctx),
    ...createPlateArrangeSlice(ctx),
    ...createPatternSlice(ctx),
    ...createLayoutSlice(ctx),
    ...createRepairSlice(ctx),
    ...createViewPrefsSlice(ctx),
    ...createViewModeSlice(ctx),
    ...createSmoothSlice(ctx),
    ...createSimplifyPreviewSlice(ctx),
    ...createParamsLossSlice(ctx),
  } as Partial<KuraStoreState>;
  // Las acciones de cama se rechazan fuera de Imprimir en el punto de ejecución (teclado, menús, paleta y MCP).
  const actions = wrapActions(ctx, base);
  ctx.runUnattended = createUnattendedRunner(ctx, base, actions);
  return {
    ...actions,
    // «¿Cancelar …?» recibe el store (sin importarlo): no hay ciclo store → slice → pregunta → store.
    requestCancelBusyOperation: () => requestCancelBusyOperation(api),
    executeCommand: createCommandBus({
      get,
      setSelectedIds: (ids) => ctx.set({ selectedIds: ids, selectionByUser: false }),
      isInteractionLocked: () => ctx.isHistoryLocked(),
      tr: ctx.tr,
      toBase64: uint8ToBase64,
      operationErrors: ctx.operationErrors,
      engineWarnings: ctx.engineWarnings,
      runSceneWrite: moduleSceneWrite(ctx),
      runUnattended: (run) => ctx.runUnattended((view) => run({ get: view.get, runSceneWrite: moduleSceneWrite(view.ctx), lost: view.lost })),
    }),
  } as KuraStoreState;
});

hydrateSecrets(useKuraStore);
clearPreviewOnSelectionChange(useKuraStore);
exitInteriorSectionOnTargetLoss(useKuraStore);
clearSmoothOnSelectionChange(useKuraStore);
clearSimplifyPreviewOnSelectionChange(useKuraStore);
invalidateFitCheckOnSceneChange(useKuraStore);
invalidateOrientOnSceneChange(useKuraStore);
closeActionOnTargetLoss(useKuraStore);
pruneResolvedToastsOnSceneChange(useKuraStore);
resetToolWhenUnavailable(useKuraStore);
