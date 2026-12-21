/**
 * @file src/store/slices/documentSlice.ts
 * @description Slice de documento: estado del motor, escena, historial y proyecto `.kura`
 * (nuevo, abrir, recuperar borrador, guardar con avance en la barra del visor, confirmar descarga) e inicialización del motor. Al abrir o
 * recuperar avisa si hay placas que se pisan (no las mueve). Guardar arma el documento desde una instantánea del store,
 * con la barra ya en «Preparando el proyecto» y cediendo el hilo; si el historial no cabía entero en el archivo, el aviso
 * de guardado dice cuántos pasos de Deshacer se conservaron.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { requestCancelBusyOperation } from '../cancelPrompt';
import { projectBed } from '../../core/scene/activePlateBed';
import { overlappingPlates } from '../../core/scene/plateOverlap';
import * as engine from '../../engine';
import { decodeProjectAsync, encodeProjectAsync, prewarmProjectCodec } from '../../project/projectCodecClient';
import { normalizeFileName, openProjectFile, PROJECT_NAME_MAX, saveProjectFile, SaveNotConfirmedError } from '../../project/projectFiles';
import { moveRecoveryDraft } from '../../project/projectRecoveryStorage';
import { loadRecoveryDocument } from '../../project/recoveryDraftStore';
import type { ProjectDocument } from '../../project/projectSchema';
import { compactInfo, infoNow, type ProjectInfo } from '../../project/projectInfo';
import { applyProjectInfoPatch } from '../../project/projectInfoPatch';
import { revealProjectNotes } from '../../utils/projectNotesFocus';
import { isExactExcess, projectFileExcessText } from '../../project/projectFileFit';
import { savedWithHistoryText } from '../../project/historyFitText';
import { captureProject, captureProjectAsync, fileHistoryFitOf, hasProjectChanged, makeProjectDraftId } from '../projectDocument';
import { claimCancel } from '../ownedCancel';
import { OPEN_OPERATION, OPEN_PHASE_DECODE, OPEN_PHASE_SCENE, isUserCancel, throwIfCancelled } from '../projectOpenProgress';
import { progressPatchForPhase } from '../progressPhase';
import { nextFrame, trackSaveProgress } from '../saveProgress';
import { isTauriRuntime } from '../../utils/platformBridge';
import type { StoreContext } from '../storeContext';
import type { BusyProgress, KuraStoreState } from '../storeTypes';

/** Evita doble inicialización concurrente del módulo WASM en React StrictMode. */
let engineInitPromise: Promise<void> | null = null;

/** Datos del proyecto que viven en el store (el tiempo de trabajo va aparte para no marcar cambios). */
const storedInfo = (info: ProjectInfo | undefined): Omit<ProjectInfo, 'workSeconds'> => {
  const { workSeconds: _work, ...rest } = info ?? {};
  return rest;
};

export function createDocumentSlice(ctx: StoreContext): Partial<KuraStoreState> {
  const { set, get, tr, projectErrorMessage } = ctx;

  const canChangeDocument = () => {
    const state = get();
    return state.engineReady && !state.busyOperation && !state.aiBusy && !ctx.runtime.transformSnapshotBeforeDrag;
  };

  const replaceProject = (
    document: ProjectDocument,
    name: string | null,
    { location, recoveredDraftId }: { location?: string; recoveredDraftId?: string } = {},
  ) => {
    // Los mensajes del proyecto anterior no viajan al nuevo; se limpia antes de que la apertura emita los suyos.
    get().resetMessages();
    ctx.runtime.paintStroke = { open: false, recorded: false };
    ctx.runtime.livePaint = null;
    // La vista de sección es un estado de visualización: abrir un proyecto o recuperar un borrador
    // no la reactiva (ni su aviso "Salir de la sección").
    document = { ...document, sectionPlane: { ...document.sectionPlane, enabled: false } };
    set((state) => ({
      ...document,
      groups: document.groups ?? [],
      plates: document.plates ?? [],
      layout: document.layout ?? 'print',
      activePlateId: null,
      groupContextId: null,
      temporarySectionView: null,
      projectName: name,
      // Abrir no cambia fechas: un archivo sin fecha queda sin ella (no se inventa).
      projectInfo: storedInfo(document.info),
      projectWorkSeconds: document.info?.workSeconds ?? 0,
      projectLocation: location,
      projectDraftId: recoveredDraftId ?? makeProjectDraftId(),
      projectRecovered: Boolean(recoveredDraftId),
      projectRenamed: false,
      savedProject: document,
      pendingDownloadSave: null,
      activeTool: 'select',
      transformMode: 'translate',
      activePrintReport: null,
      showOverhangs: false,
      activeSegmentation: null,
      activeDialog: null,
      commandPaletteOpen: false,
      cutPreview: { ...state.cutPreview, active: false, objectId: null },
      spawnedAtById: {},
      cameraRequest: { preset: 'scene', nonce: (state.cameraRequest?.nonce ?? 0) + 1 },
    }));
  };

  /** Aviso discreto (no un modal) al abrir o recuperar un proyecto con notas, con «Ver notas». */
  const noticeNotes = () => {
    if (!get().projectInfo.notes?.trim()) return;
    get().addToast(tr('projectInfo.notesNotice'), 'info', {
      label: tr('projectInfo.notesView'),
      ariaLabel: tr('projectInfo.notesViewAria'),
      run: () => revealProjectNotes(get().showProjectPanel),
      transient: true,
    });
  };

  /** Placas del archivo que se pisan: no se recolocan (ver `plateOverlap.ts`), se avisa con sus nombres. */
  const warnOverlappingPlates = () => {
    const state = get();
    const pairs = overlappingPlates(state.plates, projectBed(state));
    if (pairs.length === 0) return;
    const name = (id: string) => state.plates.find((p) => p.id === id)?.name ?? id;
    const names = pairs.map(([a, b]) => `${name(a)} / ${name(b)}`).join(', ');
    get().addToast(tr('plates.overlap.opened', { names }), 'info');
  };

  return {
    engineReady: false,
    engineError: null,
    busyOperation: null,
    busyProgress: null,
    backgroundProgress: null,
    cancelBusyOperation: () => ctx.cancelBusyOperation(),
    requestCancelBusyOperation: () => requestCancelBusyOperation(),
    lastOperationError: null,

    objects: [],
    selectedIds: [],
    groups: [],
    groupContextId: null,
    past: [],
    future: [],
    projectName: null,
    projectDraftId: makeProjectDraftId(),
    projectRecovered: false,
    projectRenamed: false,
    // Un proyecto nuevo (también el vacío del arranque) nace con su fecha de creación.
    projectInfo: { createdAt: infoNow() },
    projectWorkSeconds: 0,
    savedProject: null,
    pendingDownloadSave: null,
    projectBusy: false,

    setProjectInfo: (patch) => {
      if (get().projectBusy) return false;
      // Misma regla que el modo sin interfaz del servidor MCP (`applyProjectInfoPatch`).
      const { next, changed } = applyProjectInfoPatch(get().projectInfo, patch);
      if (changed) set({ projectInfo: next });
      return changed;
    },

    addProjectWorkSeconds: (seconds) => {
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      set((state) => ({ projectWorkSeconds: Math.floor(state.projectWorkSeconds + seconds) }));
    },

    renameProject: (input) => {
      if (get().projectBusy || !input.trim()) return false;
      const name = normalizeFileName(input.trim().slice(0, PROJECT_NAME_MAX));
      if (name === get().projectName) return true;
      // Otro nombre es otro archivo: el próximo guardado pregunta dónde (no sobrescribe el anterior).
      set({ projectName: name, projectLocation: undefined, projectRenamed: true });
      return true;
    },

    newProject: () => {
      if (get().projectBusy || !canChangeDocument()) return false;
      replaceProject({
        ...captureProject(get()),
        objects: [],
        selectedIds: [],
        groups: [],
        plates: [],
        layout: 'print',
        past: [],
        future: [],
        sectionPlane: { enabled: false, heightMm: 25 },
        info: { createdAt: infoNow() },
      }, null);
      return true;
    },

    openProject: async (loadFile = openProjectFile) => {
      // Recién cancelado algo, se espera a que suelte el bloqueo; si sigue ocupado se avisa (nunca en silencio).
      if (get().projectBusy || get().busyOperation) await ctx.cancelRelease.wait();
      if (get().projectBusy) {
        get().addToast(tr('fileProject.busy'), 'info');
        return false;
      }
      if (!canChangeDocument()) return false;
      set({ projectBusy: true });
      let cancel: ReturnType<typeof claimCancel> | null = null;
      // Paso n de m en la barra: leer el archivo (cancelable) y armar la escena (no se interrumpe).
      const phase = (name: string, patch: Partial<BusyProgress> = {}) => {
        const current = get().busyProgress;
        if (current?.name === OPEN_OPERATION) set({ busyProgress: { ...current, ...progressPatchForPhase(current, name), ...patch } });
      };
      try {
        const file = await loadFile();
        if (!file) return false;
        // Elegido el archivo, la lectura se ve en la barra y se puede cancelar (termina el Worker del códec).
        cancel = claimCancel(ctx.runtime);
        if (!get().busyProgress) set({ busyProgress: { name: OPEN_OPERATION, phase: null, startedAt: Date.now(), cancellable: cancel.registered } });
        phase(OPEN_PHASE_DECODE);
        const document = await decodeProjectAsync(file.bytes, cancel.signal);
        throwIfCancelled(cancel.signal);
        cancel.block();
        phase(OPEN_PHASE_SCENE, { cancellable: false });
        await nextFrame();
        if (!canChangeDocument()) throw new Error(tr('fileProject.busy'));
        replaceProject(document, file.name, { location: file.location });
        get().addToast(tr('fileProject.opened', { name: file.name }), 'success');
        noticeNotes();
        warnOverlappingPlates();
        get().offerPreferredBed();
        return true;
      } catch (error) {
        if (isUserCancel(error)) ctx.noticeCancelled();
        else get().addToast(tr('fileProject.openError', { message: projectErrorMessage(error) }), 'error');
        return false;
      } finally {
        cancel?.release();
        if (get().busyProgress?.name === OPEN_OPERATION) set({ busyProgress: null });
        set({ projectBusy: false });
        ctx.cancelRelease.end();
      }
    },

    recoverProject: async (draft) => {
      if (get().projectBusy || !canChangeDocument()) return false;
      set({ projectBusy: true });
      try {
        // Lee el borrador v2 (manifiesto + bloques) o uno antiguo v1 (un .kura entero).
        const stored = await loadRecoveryDocument(draft.id);
        if (!stored || stored.updatedAt !== draft.updatedAt) {
          throw new Error(tr('recovery.status.changedElsewhere'));
        }
        const { document } = stored;
        if (!canChangeDocument()) throw new Error(tr('fileProject.busy'));

        const previousState = get();
        const previousDocument = captureProject(previousState);
        const recoveredDraftId = makeProjectDraftId();
        if (!(await moveRecoveryDraft(draft, recoveredDraftId))) {
          throw new Error(tr('recovery.status.changedElsewhere'));
        }
        const state = get();
        if (state.projectDraftId !== previousState.projectDraftId ||
            hasProjectChanged(previousDocument, state) || !canChangeDocument()) {
          // The moved draft retains its bytes if the scene received a concurrent edit.
          throw new Error(tr('recovery.status.sceneChanged'));
        }
        replaceProject(document, stored.name, { recoveredDraftId });
        get().addToast(tr('recovery.status.restored'), 'success');
        noticeNotes();
        warnOverlappingPlates();
        return true;
      } catch (error) {
        get().addToast(tr('recovery.status.restoreFailed', { message: projectErrorMessage(error) }), 'error');
        return false;
      } finally {
        set({ projectBusy: false });
      }
    },

    acknowledgeDownloadSave: () => {
      const pending = get().pendingDownloadSave;
      if (!pending) return;
      set((state) => ({
        projectName: pending.name, savedProject: pending.document, projectRecovered: false, projectRenamed: false, pendingDownloadSave: null,
        // La descarga quedó confirmada: esa es la fecha de guardado; lo escrito después se conserva.
        projectInfo: { ...state.projectInfo, ...(pending.document.info?.modifiedAt ? { modifiedAt: pending.document.info.modifiedAt } : {}) },
      }));
    },

    saveProject: async (saveAs = false) => {
      if (get().projectBusy || get().busyOperation) await ctx.cancelRelease.wait();
      if (get().projectBusy) {
        get().addToast(tr('fileProject.busy'), 'info');
        return false;
      }
      if (!canChangeDocument()) {
        // Nunca en silencio: el usuario pidió guardar y debe saber por qué no ocurrió.
        get().addToast(tr('fileProject.busy'), 'info');
        return false;
      }
      // UNA instantánea del store (inmutable): es lo que se guarda y lo que queda como guardado. Si se edita mientras se
      // prepara o se escribe, el proyecto queda con cambios sin guardar.
      const state = get();
      // Un límite que se conoce sin codificar (conteos) se dice al tiro, con qué hacer, y no tras preparar y comprimir
      // la escena entera. Los estimados (manifiesto, bytes) solo se avisan: el códec decide al guardar. El historial ya
      // viene recortado hasta caber: solo la escena sola puede no caber.
      const fit = fileHistoryFitOf(state);
      if (fit.excess && isExactExcess(fit.excess)) {
        get().addToast(tr('fileProject.saveError', { message: projectFileExcessText(state.language, fit.excess) }), 'error');
        return false;
      }
      set({ projectBusy: true });
      // Cancelar vale mientras se prepara y codifica; al escribir el archivo queda apagado (archivo a medias).
      const cancel = claimCancel(ctx.runtime);
      const progress = trackSaveProgress(get, set, Date.now, cancel.registered);
      try {
        // La fecha de modificación se fija al guardar (no al abrir ni al editar).
        const withDate = compactInfo({ ...state.projectInfo, workSeconds: state.projectWorkSeconds, modifiedAt: infoNow() });
        const dated = (doc: ProjectDocument): ProjectDocument => ({ ...doc, ...(withDate ? { info: withDate } : {}) });
        const prepared: { document?: ProjectDocument } = {};
        const name = state.projectName ?? `${tr('app.untitled')}.kura`;
        const saved = await saveProjectFile(
          name,
          async () => {
            // Se llama ya elegido el archivo (en la web, después del selector, que exige el gesto reciente: por eso nada
            // pesado antes). La barra parte con «Preparando el proyecto», se cede un cuadro para que pinte y el documento
            // se arma cediendo el hilo entre trozos; luego se cede otro cuadro antes de copiar el proyecto al Worker.
            progress.preparing();
            await nextFrame();
            const document = dated(await captureProjectAsync(state, nextFrame));
            throwIfCancelled(cancel.signal);
            prepared.document = document;
            progress.update(0, 'encode');
            await nextFrame();
            const bytes = await encodeProjectAsync(document, progress.update, cancel.signal);
            throwIfCancelled(cancel.signal);
            cancel.block();
            // En escritorio, sin ubicación conocida, el diálogo nativo se abre DESPUÉS de codificar: ahí no hay avance.
            if (isTauriRuntime() && (saveAs || !state.projectLocation)) progress.end();
            else progress.writing();
            return bytes;
          },
          saveAs ? undefined : state.projectLocation,
        );
        if (!saved) {
          get().addToast(tr('uxEscena.saveCancelled'), 'info');
          return false;
        }
        const document = prepared.document ?? dated(captureProject(state));
        // Pasos de Deshacer que viajan en el archivo, solo si se descartaron pasos porque no cabían (el recorte habitual
        // a 40 pasos sigue sin aviso).
        const kept = fit.droppedToFit > 0 ? document.past.length + document.future.length : null;
        const language = get().language;
        if (saved.viaDownload) {
          set({ pendingDownloadSave: { name: saved.name, document } });
          get().addToast(savedWithHistoryText(language, tr('uxEscena.savedDownload', { name: saved.name }), kept, true), 'info');
          return true;
        }
        set((current) => ({
          projectName: saved.name, projectLocation: saved.location, savedProject: document, projectRecovered: false, projectRenamed: false, pendingDownloadSave: null,
          projectInfo: { ...current.projectInfo, ...(document.info?.modifiedAt ? { modifiedAt: document.info.modifiedAt } : {}) },
        }));
        get().addToast(savedWithHistoryText(language, tr('fileProject.saved', { name: saved.name }), kept), 'success');
        return true;
      } catch (error) {
        if (isUserCancel(error)) {
          ctx.noticeCancelled();
          return false;
        }
        if (error instanceof SaveNotConfirmedError) {
          // El proyecto sigue con cambios sin guardar; solo se avisa.
          get().addToast(tr('fileProject.saveNotConfirmed'), 'info');
          return false;
        }
        get().addToast(tr('fileProject.saveError', { message: projectErrorMessage(error) }), 'error');
        return false;
      } finally {
        cancel.release();
        progress.end();
        set({ projectBusy: false });
        ctx.cancelRelease.end();
      }
    },

    initEngine: async () => {
      if (get().engineReady) return;
      if (engineInitPromise) return engineInitPromise;

      engineInitPromise = (async () => {
        try {
          await engine.initManifoldEngine();
          set({ engineReady: true, engineError: null, savedProject: captureProject(get()) });
          // El Worker del códec arranca ahora (en segundo plano): el primer guardado no paga su carga.
          prewarmProjectCodec();
          // Sin toast: el estado del motor ya se ve en la barra de estado (avisarlo en cada carga era ruido).
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          // Libera la promesa para que la próxima llamada reintente en vez de reutilizar el fallo.
          engineInitPromise = null;
          set({ engineReady: false, engineError: message });
          get().addToast(tr('toast.errorPrefix', { message }), 'error');
        }
      })();

      return engineInitPromise;
    },
  };
}
