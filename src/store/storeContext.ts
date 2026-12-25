/**
 * @file src/store/storeContext.ts
 * @description Contexto compartido por los slices del store: `set` que descarta segmentaciones
 * obsoletas (y que mantiene cada imán en su cara a escala propia cuando su pieza se escala), traducción, historial, bloqueo durante operaciones o arrastres, puerta exclusiva de
 * operaciones asíncronas, avisos y errores, y el puente hacia `src/core/operations` (construcción
 * de objetos, nombres y aplicación de un `SceneChange`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { StoreApi } from 'zustand';
import type * as engine from '../engine';
import { isEngineError, isRepairableMeshError } from '../engine/engineErrors';
import { segmentationMatchesMesh } from '../engine/segmentationGuards';
import { t, type TranslationKey } from '../i18n';
import { limitsToBytes, trimHistory } from '../project/historyBudget';
import { ProjectCodecError } from '../project/projectSchema';
import { followAddonHosts } from '../core/addons/addonFollow';
import { applySceneChange, type OperationContext, type SceneChange } from '../core/operations';
import { EngineCancelledError, getEngineClient, isEngineCancelled, type EngineClient, type EngineJob } from '../core/operations/engineClient';
import type { EngineTaskArgs, EngineTaskName, EngineTaskResult } from '../core/operations/engineTasks';
import { createKeyedNaming, localeShortMm } from '../core/scene/resultNames';
import { APP_BUILD_POLICY, makeId } from '../core/scene/sceneObjects';
import { inputsAreCurrent } from '../core/scene/sceneRules';
import { reconcileGroups } from '../core/scene/groups';
import { projectBed } from '../core/scene/activePlateBed';
import { separateCopiedPrintPoses } from '../core/scene/layoutPoses';
import { adoptNewPieces } from '../core/scene/plateAdopt';
import { reassignMovedPieces } from '../core/scene/plateFollow';
import { reconcilePlates } from '../core/scene/plates';
import type { MeshData, SceneGroup, SceneObject } from '../types/kura';
import { colorName } from '../utils/colorNames';
import { structureLabel } from '../utils/structureLabels';
import { placementBedSize } from './bedSize';
import { StoreOperationError } from './commandErrors';
import { createExclusiveRunner } from './exclusiveOperation';
import type { CancellableTask } from './ownedCancel';
import { createOperationErrorTracker, localizeWarnings } from './operationErrors';
import { failedPiece, noteFailedPieces, piecesOf } from './failedPiece';
import { repairLeftOpen } from './repairLeftOpen';
import type { EngineWarningTarget } from './importResultNotices';
import { engineWarningKind } from './engineWarningKind';
import { cloneSnapshot } from './projectDocument';
import { notePushedStep } from './historyLabels';
import { createBackgroundProgress, type BackgroundProgress } from './backgroundProgress';
import { coalescePhases } from './progressCoalescer';
import { progressPatchForPhase } from './progressPhase';
import { createParamsLossGuard, type ParamsLossGuard } from './parametricLossGuard';
import type { RunUnattended } from './unattendedView';
import { createPendingCancel, progressKey, type PendingCancel } from './pendingCancel';
import type { HistoryStep, KuraStoreState, SceneSnapshot } from './storeTypes';

/** Tope de la espera a que una operación recién cancelada suelte el bloqueo (el criterio pide cerrarse en 2 s). */
export const CANCEL_RELEASE_WAIT_MS = 5000;

/** Diálogos y paneles que muestran el fallo de su operación dentro de sí (`OperationFailureAlert`). */
const DIALOG_SHOWS_FAILURE: ReadonlySet<string> = new Set(['svg', 'image', 'thread', 'mold', 'project', 'cut', 'splitForBed']);

type SetState = StoreApi<KuraStoreState>['setState'];
type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/** Estado mutable fuera de Zustand (no provoca renders). */
export interface StoreRuntime {
  /** Trazo de pincel en curso: un solo paso de historial por trazo. */
  paintStroke: { open: boolean; recorded: boolean };
  /** Trazo en vivo del visor: malla original (antes de preparar) y malla preparada sobre la que se pinta. */
  livePaint: { objectId: string; original: import('../types/kura').MeshData; prepared: import('../types/kura').MeshData } | null;
  /** Escena previa a un arrastre de transformación sin confirmar. */
  transformSnapshotBeforeDrag: SceneSnapshot | null;
  /** El aviso de pasos descartados por memoria ya se mostró en esta sesión. */
  historyBudgetWarned: boolean;
  /** Tarea en curso que el cuadro puede cancelar (del motor o propia: guardar, abrir, importar). */
  activeJob: CancellableTask | null;
  /**
   * Paso registrado en el turno en curso (se olvida en el siguiente turno del bucle de eventos): el que puede
   * reclamar un aviso de resultado que no nombra su paso. Un aviso emitido sin registrar paso no hereda uno anterior.
   */
  freshHistoryStep: HistoryStep | null;
}

let engineClientOverride: EngineClient | null = null;

/** Sustituye el cliente del motor (pruebas: Worker simulado). `null` vuelve al compartido. */
export function setStoreEngineClient(client: EngineClient | null): void {
  engineClientOverride = client;
}

export interface StoreContext {
  set: SetState;
  get: () => KuraStoreState;
  runtime: StoreRuntime;
  tr: Translate;
  /** Registra la escena actual como paso de deshacer y lo devuelve (identifica el paso para su aviso de resultado). */
  pushHistory: () => HistoryStep;
  /** Recorta pasado y futuro al presupuesto vigente; avisa una vez por sesión al descartar por memoria. */
  limitHistory: (past: HistoryStep[], future: HistoryStep[]) => { past: HistoryStep[]; future: HistoryStep[] };
  /** Agrega un paso (instantánea o delta) al pasado, vacía el futuro y recorta al presupuesto; devuelve el paso. */
  pushHistoryStep: (step: HistoryStep) => HistoryStep;
  isHistoryLocked: () => boolean;
  rejectWhileLocked: () => boolean;
  runExclusive: ReturnType<typeof createExclusiveRunner>;
  operationErrors: ReturnType<typeof createOperationErrorTracker>;
  reportOperationError: (err: unknown) => void;
  /** Muestra los avisos del motor; `targetOf` liga uno a sus piezas (con su acción), para que se vaya al resolverse. */
  reportEngineWarnings: (warnings: readonly engine.EngineWarning[] | undefined, targetOf?: EngineWarningTarget) => void;
  /** Guarda avisos para la respuesta del bus sin mostrarlos (la interfaz los resume aparte). */
  recordEngineWarnings: (warnings: readonly engine.EngineWarning[]) => void;
  currentSegmentationFor: (obj: SceneObject) => KuraStoreState['activeSegmentation'];
  projectErrorMessage: (error: unknown) => string;
  /** Contexto de `src/core/operations` con la política, IDs y nombres de la app. */
  opCtx: () => OperationContext;
  /** Lanza `stale-input` si las entradas cambiaron mientras corría la operación. */
  assertCurrent: (inputs: SceneObject[]) => void;
  /** Registra historial y aplica el cambio; opcionalmente fija selección y marca la aparición. Devuelve el paso. */
  commitChange: (change: SceneChange, options?: CommitOptions) => HistoryStep;
  /** Ejecuta una tarea pesada en el Worker del motor (en proceso sin Worker), cancelable. */
  runEngine: <N extends EngineTaskName>(name: N, args: EngineTaskArgs<N>) => Promise<EngineTaskResult<N>>;
  cancelBusyOperation: () => boolean;
  /** Igual que `runEngine` pero sin tomar el bloqueo ni registrarse como cancelable (exportar). */
  runEngineDetached: <N extends EngineTaskName>(name: N, args: EngineTaskArgs<N>) => Promise<EngineTaskResult<N>>;
  /** Tarea propia, cancelable y con progreso, que no toma el bloqueo (lecturas largas: Comprobar encaje). */
  startEngineJob: <N extends EngineTaskName>(name: N, args: EngineTaskArgs<N>, onProgress?: (phase: string) => void, onPartial?: (value: unknown) => void) => EngineJob<EngineTaskResult<N>>;
  /**
   * Muestra un análisis que no bloquea la escena en el cuadro común (`backgroundProgress`); `cancel` es la cancelación
   * de su dueño, que el cuadro (botón o Esc) llama cuando no hay una operación bloqueante en curso.
   */
  trackBackground: BackgroundProgress['track'];
  /** «Operación cancelada»: respuesta directa al usuario, siempre a la vista (no la tapa otro aviso). */
  noticeCancelled: () => void;
  /**
   * Tras Cancelar, la operación cortada tarda unos microtiempos en soltar el bloqueo: `wait` espera a que lo suelte
   * (true si había una cancelación en curso) para que relanzarla en el mismo turno corra en vez de rechazarse; `end`
   * lo llama quien suelta un bloqueo propio (guardar, abrir).
   */
  cancelRelease: { pending: () => boolean; wait: () => Promise<boolean>; end: () => void };
  /** Pregunta antes de que una operación deje piezas sin edición por parámetros (`parametricLossGuard.ts`). */
  paramsLoss: ParamsLossGuard;
  /** Corre algo sin esa pregunta (comando del bus, o ya aceptado) por una vista propia del store (`unattendedView.ts`). */
  runUnattended: RunUnattended;
  /** Anota las piezas que `change` deja sin parámetros. Solo hace algo en la vista sin preguntas: a quien sí se le preguntó ya lo sabe. */
  noteParametersLost: (change: SceneChange) => void;
  /** Avisos del motor mostrados desde el último comando del bus (los toma `createCommandBus`). */
  engineWarnings: { clear: () => void; take: () => engine.EngineWarning[] };
}

export interface CommitOptions {
  select?: string[];
  spawned?: SceneObject[];
  extra?: Partial<KuraStoreState>;
}

/**
 * Lo que reemplaza a objetos de un mismo grupo (unir, cortar, separar…) queda en ese grupo: si todo lo
 * que sale compartía grupo, las piezas nuevas sin grupo lo heredan.
 */
function inheritGroupRef(objects: SceneObject[], change: SceneChange): SceneChange {
  if (change.added.length === 0 || change.removedIds.length === 0) return change;
  const removed = new Set(change.removedIds);
  const refs = new Set(objects.filter((o) => removed.has(o.id)).map((o) => o.groupRef));
  const [ref] = refs;
  if (refs.size !== 1 || ref === undefined) return change;
  return { ...change, added: change.added.map((o) => (o.groupRef === undefined ? { ...o, groupRef: ref } : o)) };
}

export function createStoreContext(rawSet: SetState, get: () => KuraStoreState): StoreContext {
  // Toda escritura pasa por aquí: si la malla segmentada ya no es la analizada, se descarta.
  let verifiedSegmentationMesh: MeshData | null = null;
  const dropStaleSegmentation = () => {
    const seg = get().activeSegmentation;
    if (!seg) return;
    const obj = get().objects.find((o) => o.id === seg.objectId);
    if (obj && obj.mesh === verifiedSegmentationMesh) return;
    if (obj && segmentationMatchesMesh(obj.mesh, seg)) {
      verifiedSegmentationMesh = obj.mesh;
      return;
    }
    rawSet({ activeSegmentation: null });
  };
  // Tras cualquier cambio de objetos o grupos, los grupos quedan coherentes (sin huérfanos ni vacíos,
  // miembros contiguos, ojo y candado resumidos): así ninguna operación existente necesita conocerlos.
  const keepGroupsCoherent = (before: SceneObject[] | undefined, beforeGroups: SceneGroup[] | undefined) => {
    const state = get();
    if (state.objects === before && state.groups === beforeGroups) return;
    if (!state.groups?.length && !state.objects.some((o) => o.groupRef !== undefined)) return;
    const clean = reconcileGroups({ objects: state.objects, groups: state.groups ?? [] });
    if (clean.objects !== state.objects || clean.groups !== state.groups) rawSet({ objects: clean.objects, groups: clean.groups });
  };
  // Igual con las placas: ninguna pieza apunta a una placa que no existe (deshacer, borrar, abrir).
  const keepPlatesCoherent = (before: SceneObject[] | undefined, beforePlates: KuraStoreState['plates'] | undefined) => {
    const state = get();
    if (state.objects === before && state.plates === beforePlates) return;
    if (!state.plates?.length && !state.objects.some((o) => o.plateRef !== undefined)) return;
    const clean = reconcilePlates({ objects: state.objects, plates: state.plates ?? [] });
    if (clean.objects !== state.objects || clean.plates !== state.plates) rawSet({ objects: clean.objects, plates: clean.plates });
  };
  // Con placas, lo nuevo cae en la placa de lo que reemplaza, en la que está debajo o en la activa y elegir una pieza activa su placa.
  // Solo cuando las placas no cambiaron en el mismo paso: deshacer, rehacer y abrir un archivo las reemplazan, y
  // sus piezas ya traen la placa que les toca (una pieza sin placa sigue sin ella).
  const keepActivePlateInSync = (prev: KuraStoreState) => {
    const state = get();
    if (!state.plates?.length || state.plates !== prev.plates) return;
    let reassigned = false;
    if (state.objects !== prev.objects && state.layout !== 'assembly') {
      const bed = state.printerProfile ? projectBed(state) : null;
      const next = adoptNewPieces(prev.objects, state.objects, state.plates, state.activePlateId, bed);
      if (next) rawSet({ objects: next });
      // La placa sigue a la posición por cualquier camino (panel, bus, alinear…), no solo al arrastrar. Cambiar
      // de modo intercambia poses: no es mover.
      const moved = bed && state.layout === prev.layout ? reassignMovedPieces(prev.objects, get().objects, state.plates, bed) : null;
      if (moved) rawSet({ objects: moved });
      // Durante un arrastre la placa activa no salta (Esc lo deshace todo); al soltar, el arrastre la ajusta.
      reassigned = moved !== null && runtime.transformSnapshotBeforeDrag === null;
    }
    // Elegir piezas (o que las elegidas cambien de placa) activa su placa.
    if ((state.selectedIds !== prev.selectedIds || reassigned) && state.plates.length > 1 && state.selectedIds.length > 0) {
      const refs = new Set(get().objects.filter((o) => state.selectedIds.includes(o.id)).map((o) => o.plateRef));
      const [only] = refs;
      if (refs.size === 1 && only !== undefined && only !== state.activePlateId && state.plates.some((p) => p.id === only)) rawSet({ activePlateId: only });
    }
  };
  // Una copia hecha en armado recibe su propia pose de impresión: al volver a imprimir no queda encima de su original.
  const keepCopiesApartInPrint = (before: SceneObject[]) => {
    const state = get();
    if (state.layout !== 'assembly' || state.objects === before) return;
    const next = separateCopiedPrintPoses(before, state.objects, (plateRef) => placementBedSize(state, plateRef));
    if (next) rawSet({ objects: next });
  };
  // Un imán conserva su medida: si su pieza cambia de escala (por cualquier camino), vuelve a su cara a escala propia.
  const keepMagnetsOnHosts = (before: SceneObject[] | undefined) => {
    const objects = get().objects;
    if (!before || objects === before) return;
    const next = followAddonHosts(before, objects);
    if (next !== objects) rawSet({ objects: next });
  };
  // Cancelación confirmada entre dos tareas (`pendingCancel.ts`): se crea más abajo, cuando ya hay avisos.
  let pendingCancel: PendingCancel | null = null;
  const set: SetState = ((...args: Parameters<SetState>) => {
    const prev = get();
    (rawSet as (...a: unknown[]) => void)(...args);
    if (prev) keepMagnetsOnHosts(prev.objects);
    if (prev) keepGroupsCoherent(prev.objects, prev.groups);
    if (prev) keepPlatesCoherent(prev.objects, prev.plates);
    if (prev) keepActivePlateInSync(prev);
    if (prev) keepCopiesApartInPrint(prev.objects);
    dropStaleSegmentation();
    pendingCancel?.settle(progressKey(get()?.busyProgress));
  }) as SetState;

  const runtime: StoreRuntime = {
    paintStroke: { open: false, recorded: false },
    livePaint: null,
    transformSnapshotBeforeDrag: null,
    historyBudgetWarned: false,
    activeJob: null,
    freshHistoryStep: null,
  };
  const tr: Translate = (key, params) => t(get().language, key, params);

  const limitHistory: StoreContext['limitHistory'] = (past, future) => {
    const result = trimHistory(past, future, limitsToBytes(get().historyLimits));
    if (result.droppedByBudget > 0 && !runtime.historyBudgetWarned) {
      runtime.historyBudgetWarned = true;
      get().addToast(tr('toast.historyTrimmed'), 'info');
    }
    return { past: result.past, future: result.future };
  };

  const pushHistoryStep = (step: HistoryStep) => {
    notePushedStep(step);
    set(limitHistory([...get().past, step], []));
    runtime.freshHistoryStep = step;
    setTimeout(() => {
      if (runtime.freshHistoryStep === step) runtime.freshHistoryStep = null;
    }, 0);
    return step;
  };
  const pushHistory = () => {
    const state = get();
    return pushHistoryStep(cloneSnapshot(state.objects, state.selectedIds, state.groups, state.plates, state.layout));
  };

  const operationErrors = createOperationErrorTracker();
  const reportOperationError = (err: unknown) => {
    // Malla abierta: el aviso ofrece reparar la pieza que falló; si ya se probó y no cerró, lo dice (también al bus).
    const piece = isRepairableMeshError(err) ? failedPiece(err, get().objects, get().selectedIds[0]) : undefined;
    const cannotRepair = repairLeftOpen(piece?.mesh);
    const message = operationErrors.record(err, get().language, cannotRepair ? tr('repair.leftOpen') : undefined);
    set({ lastOperationError: message, lastOperationEngineError: isEngineError(err) ? err : null });
    // Si el error pertenece a un diálogo abierto se muestra solo dentro de él (sin toast); queda en el historial.
    const inDialog = DIALOG_SHOWS_FAILURE.has(get().activeDialog ?? '');
    get().addToast(
      tr('toast.errorPrefix', { message }),
      'error',
      piece && !cannotRepair ? { label: tr('repair.action'), run: () => void get().repairObjectMesh(piece.id), targetIds: [piece.id], watch: 'mesh', repairs: true } : undefined,
      inDialog ? { historyOnly: true } : undefined,
    );
  };
  // Avisos mostrados desde el último comando del bus: el bus los devuelve en la respuesta.
  let busWarnings: engine.EngineWarning[] = [];
  const engineWarnings = {
    clear: () => {
      busWarnings = [];
    },
    take: () => {
      const out = busWarnings;
      busWarnings = [];
      return out;
    },
  };
  const recordEngineWarnings = (warnings: readonly engine.EngineWarning[]) => {
    busWarnings.push(...warnings);
  };
  const reportEngineWarnings: StoreContext['reportEngineWarnings'] = (warnings, targetOf) => {
    if (warnings) busWarnings.push(...warnings);
    const texts = localizeWarnings(get().language, warnings, get().unitSystem);
    (warnings ?? []).forEach((warning, i) => {
      const target = targetOf?.(warning);
      get().addToast(texts[i], engineWarningKind(warning), target?.action, target && { objectIds: target.objectIds });
    });
  };

  // Historial y borrado quedan bloqueados durante una operación asíncrona o un arrastre sin confirmar.
  const isHistoryLocked = () => Boolean(get().busyOperation) || runtime.transformSnapshotBeforeDrag !== null;
  const rejectWhileLocked = () => {
    if (!isHistoryLocked()) return false;
    get().addToast(tr('store.error.busy'), 'info');
    return true;
  };
  const noticeCancelled = () => void get().addToast(tr('store.operationCancelled'), 'info', undefined, { direct: true });
  pendingCancel = createPendingCancel(() => void get().addToast(tr('progress.cancelAsk.tooLate'), 'info', undefined, { direct: true }));
  let release: { promise: Promise<void>; resolve: () => void } | null = null;
  const holdRelease = () => {
    if (release) return;
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    release = { promise, resolve };
  };
  const cancelRelease = {
    pending: () => release !== null,
    // Con tope: si la cancelada no suelta el bloqueo a tiempo, quien espera sigue y recibe el aviso de ocupado.
    wait: async () => {
      const pending = release;
      if (!pending) return false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<false>((r) => (timer = setTimeout(() => r(false), CANCEL_RELEASE_WAIT_MS)));
      try {
        return await Promise.race([pending.promise.then(() => true as const), timeout]);
      } finally {
        clearTimeout(timer);
      }
    },
    end: () => {
      const pending = release;
      release = null;
      pending?.resolve();
    },
  };
  const runExclusive = createExclusiveRunner({
    isLocked: isHistoryLocked,
    waitForRelease: cancelRelease.wait,
    setBusy: (name) => {
      if (name === null) {
        runtime.activeJob = null;
        cancelRelease.end();
      }
      // Una nueva acción deja atrás los errores anteriores: el aviso no se queda tapando la interfaz.
      else get().dismissErrorToasts();
      set({
        busyOperation: name,
        busyProgress: name === null ? null : { name, phase: null, startedAt: Date.now(), cancellable: false },
      });
    },
    onRejected: () => get().addToast(tr('store.error.busy'), 'info'),
    onError: (err) => {
      if (isEngineCancelled(err)) noticeCancelled();
      else reportOperationError(err);
    },
  });

  const currentSegmentationFor = (obj: SceneObject) => {
    const seg = get().activeSegmentation;
    return seg && seg.objectId === obj.id && segmentationMatchesMesh(obj.mesh, seg) ? seg : null;
  };

  const projectErrorMessage = (error: unknown) => {
    if (error instanceof ProjectCodecError) {
      const message = tr(error.code === 'too-large' ? 'fileProject.tooLarge' : `fileProject.${error.code}`);
      // La causa (objeto o selección) llega como `tipo:valor`.
      const sep = error.detail ? error.detail.indexOf(':') : -1;
      const kind = sep > 0 ? error.detail!.slice(0, sep) : '';
      const value = sep > 0 ? error.detail!.slice(sep + 1) : '';
      if (kind === 'object') return `${message} (${tr('fileProject.detail.object', { name: value })})`;
      if (kind === 'selection') return `${message} (${tr('fileProject.detail.selection', { id: value })})`;
      return message;
    }
    return error instanceof Error ? error.message : String(error);
  };

  const opCtx = (): OperationContext => {
    const lang = get().language;
    return {
      policy: APP_BUILD_POLICY,
      newId: () => makeId('mesh'),
      naming: createKeyedNaming(tr, {
        color: (hex) => colorName(lang, hex),
        structure: (regions, id) => structureLabel(lang, regions, id),
        shortMm: (v) => localeShortMm(lang, v),
      }),
    };
  };

  const assertCurrent = (inputs: SceneObject[]) => {
    if (!inputsAreCurrent(get().objects, inputs)) throw new StoreOperationError('stale-input', tr('store.error.staleInput'));
  };

  const paramsLoss = createParamsLossGuard({
    get,
    stopAsking: () => set({ askBeforeParamsLoss: false }),
    isLocked: isHistoryLocked,
    releasePending: cancelRelease.pending,
    waitForRelease: cancelRelease.wait,
    onStale: () => void get().addToast(tr('store.error.staleInput'), 'info'),
  });

  const commitChange = (change: SceneChange, options: CommitOptions = {}) => {
    const step = pushHistory();
    const now = Date.now();
    set((state) => {
      const spawned = options.spawned?.length
        ? { spawnedAtById: { ...state.spawnedAtById, ...Object.fromEntries(options.spawned.map((o) => [o.id, now])) } }
        : {};
      return {
        objects: applySceneChange(state.objects, inheritGroupRef(state.objects, change)),
        // Una operación que fija la selección la elige ella: deja de ser del usuario.
        ...(options.select ? { selectedIds: options.select, selectionByUser: false } : {}),
        ...spawned,
        ...options.extra,
      };
    });
    return step;
  };

  /** Cambia campos de `busyProgress`; si ninguno cambia no escribe (una fase repetida no notifica ni repinta). */
  const patchProgress = (patch: Partial<NonNullable<KuraStoreState['busyProgress']>>) => {
    const current = get().busyProgress;
    if (!current) return;
    const keys = Object.keys(patch) as (keyof typeof patch)[];
    if (keys.every((key) => current[key] === patch[key])) return;
    set({ busyProgress: { ...current, ...patch } });
  };

  const runEngine = async <N extends EngineTaskName>(name: N, args: EngineTaskArgs<N>): Promise<EngineTaskResult<N>> => {
    const client = engineClientOverride ?? getEngineClient();
    // El progreso puede llegar antes de que `run` devuelva (ruta en proceso).
    // Los avisos se agrupan por cuadro (`progressCoalescer.ts`): una ráfaga de fases no es una ráfaga de renders.
    // Solo escribe mientras sea la tarea de la barra: tras cancelarla, o con otra ya en curso, sus avisos no pisan.
    let job: EngineJob<EngineTaskResult<N>> | null = null;
    const phases = coalescePhases((phase) => {
      const current = get().busyProgress;
      if (current && (job === null || runtime.activeJob === job)) patchProgress(progressPatchForPhase(current, phase));
    });
    // Cancelar confirmado entre la tarea anterior y esta: esta no corre (la operación se desenrolla como cancelada).
    if (pendingCancel?.take(progressKey(get().busyProgress))) {
      phases.stop();
      if (get().busyOperation || get().projectBusy) holdRelease();
      throw new EngineCancelledError();
    }
    job = client.run(opCtx(), name, args, phases.push);
    // Una tarea propia de la operación (importar, guardar) vuelve a ser la cancelable cuando esta termina.
    const previous = runtime.activeJob;
    runtime.activeJob = job as EngineJob<unknown>;
    // Desde el primer instante el cuadro dice en qué va: pasar la malla al motor puede tardar más de un segundo antes de su
    // primer aviso (Orientar con 250 mil triángulos: 1,5 s sin fase). Los avisos del motor reemplazan este texto.
    patchProgress(get().busyProgress?.phase ? { cancellable: true } : { cancellable: true, phase: 'init' });
    try {
      return await job.promise;
    } catch (err) {
      noteFailedPieces(err, piecesOf(args));
      throw err;
    } finally {
      // Sigue siendo la tarea de la barra: su último aviso queda escrito. Si no (cancelada), no pisa a otra.
      if (runtime.activeJob === job) phases.flush();
      phases.stop();
      // Cancelar sigue encendido: entre esta tarea y la siguiente de la misma operación, confirmar deja la cancelación
      // pendiente (`pendingCancel`) en vez de apagar el botón y cerrar la pregunta por un instante sin tarea viva.
      if (runtime.activeJob === job) runtime.activeJob = previous;
    }
  };

  const runEngineDetached = <N extends EngineTaskName>(name: N, args: EngineTaskArgs<N>) =>
    (engineClientOverride ?? getEngineClient()).run(opCtx(), name, args).promise;

  const startEngineJob = <N extends EngineTaskName>(name: N, args: EngineTaskArgs<N>, onProgress?: (phase: string) => void, onPartial?: (value: unknown) => void): EngineJob<EngineTaskResult<N>> => {
    const client = engineClientOverride ?? getEngineClient();
    const jobCtx = { ...opCtx(), ...(onPartial && { onPartial }) };
    if (!onProgress) return client.run(jobCtx, name, args);
    // Mismo agrupador por cuadro que `runEngine`; al terminar se escribe el último aviso (antes que quien espera la
    // promesa, que registra su espera después) y al cancelar ya no llega ninguno.
    const phases = coalescePhases(onProgress);
    const job = client.run(jobCtx, name, args, phases.push);
    const settle = () => {
      phases.flush();
      phases.stop();
    };
    job.promise.then(settle, settle);
    return { ...job, cancel: (mode) => (phases.stop(), job.cancel(mode)) };
  };

  const background = createBackgroundProgress(get, set);

  const cancelBusyOperation = () => {
    const shown = get().busyProgress;
    // Un tramo que no se puede interrumpir (escribir el archivo) no se cancela por ningún camino.
    if (shown && !shown.cancellable && shown.cancelBlocked) return false;
    const job = runtime.activeJob;
    if (job) {
      // Quien la tomó suelta el bloqueo al desenrollar; hasta entonces un relanzamiento espera en vez de rechazarse.
      if (get().busyOperation || get().projectBusy) holdRelease();
      runtime.activeJob = null;
      pendingCancel?.markCancelled(progressKey(shown));
      job.cancel('hard');
      return true;
    }
    // La vista previa de Simplificar tiene su propio trabajo: Esc y «Cancelar» la cortan igual que a una operación.
    if (get().simplifyPreview?.status === 'computing') {
      get().cancelSimplifyPreview();
      return true;
    }
    // El cuadro muestra lo que bloquea antes que un análisis. Sin tarea viva (entre dos tareas del motor) la cancelación
    // queda pendiente para esta operación y se aplica al arrancar la siguiente (`pendingCancel.ts`).
    if (shown) return Boolean(get().busyOperation || get().projectBusy) && pendingCancel!.defer(progressKey(shown)!);
    const cancelled = background.cancel();
    if (cancelled) noticeCancelled();
    return cancelled;
  };

  return {
    set, get, runtime, tr, pushHistory, pushHistoryStep, limitHistory, isHistoryLocked, rejectWhileLocked, runExclusive, operationErrors,
    reportOperationError, reportEngineWarnings, recordEngineWarnings, currentSegmentationFor, projectErrorMessage, opCtx, assertCurrent, commitChange,
    runEngine, cancelBusyOperation, runEngineDetached, startEngineJob, trackBackground: background.track, noticeCancelled, cancelRelease, paramsLoss,
    engineWarnings, noteParametersLost: () => undefined,
    // La pone quien ensambla el store: necesita las acciones de todos los slices.
    runUnattended: () => {
      throw new Error('runUnattended: store not assembled');
    },
  };
}
