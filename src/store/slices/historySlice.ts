/**
 * @file src/store/slices/historySlice.ts
 * @description Slice de historial: deshacer y rehacer (bloqueados durante operaciones o
 * arrastres; los deltas de pintura se aplican sobre el estado actual), salto a un punto del historial
 * (varios pasos en un solo cambio) y confirmación o cancelación del paso de un arrastre de transformación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { DEFAULT_LAYOUT } from '../../core/scene/layoutPoses';
import { applyPaintDeltaStep, isPaintDeltaStep } from '../historySteps';
import { cloneSnapshot } from '../projectDocument';
import { carryStepLabel, historyTimeline } from '../historyLabels';
import { indexObjects, toastIsSticky } from '../toastActionState';
import type { ToastAction } from '../storeTypes';
import { clampHistoryLimits, loadInitialHistoryLimits, saveHistoryLimits } from '../preferencesStorage';
import type { StoreContext } from '../storeContext';
import type { KuraStoreState } from '../storeTypes';

export function createHistorySlice(ctx: StoreContext): Partial<KuraStoreState> {
  const { set, get, tr, rejectWhileLocked, runtime, limitHistory } = ctx;

  /**
   * Tras deshacer/rehacer una instantánea (p. ej. una división), la cámara asegura la selección
   * restaurada: si lo restaurado quedó fuera de vista (o tapado por paneles), se encuadra.
   */
  const ensureRestoredInView = (before: KuraStoreState['objects']) => {
    const { objects, selectedIds } = get();
    if (objects === before || selectedIds.length === 0) return;
    get().requestCameraPreset('ensure', [...selectedIds]);
  };

  /** Nombre del paso `position` (0 = inicio, 1..n) del historial actual, el mismo que ve el desplegable del historial. */
  const stepLabel = (position: number): string => {
    if (position <= 0) return tr('rediseno.history.start');
    const { entries } = historyTimeline(get().language, get(), 1, position - 1);
    return entries.find((e) => e.position === position)?.label ?? '';
  };

  /**
   * Tras deshacer o rehacer, los avisos informativos que describían el estado anterior (p. ej. «escalado ×100») ya no
   * dicen la verdad: salen de la vista (también los de un «Deshacer» que ya no vale). Se quedan los errores y los que
   * tienen una acción propia aún vigente. Después un aviso breve dice qué paso se deshizo o rehízo (o, tras un salto
   * de varios pasos en el desplegable, en qué paso quedó el historial) y reemplaza al anterior.
   */
  const announceHistoryMove = (kind: 'undone' | 'redone' | 'jumped') => {
    const index = indexObjects(get().objects);
    for (const toast of get().toasts) {
      const actions = [toast.action, toast.secondaryAction].filter((a): a is ToastAction => Boolean(a));
      if (toast.kind === 'error' || toastIsSticky(actions, index)) continue;
      get().expireToast(toast.id);
    }
    const position = kind === 'undone' ? get().past.length + 1 : get().past.length;
    const step = stepLabel(position);
    const key = kind === 'undone' ? 'historyMove.undone' : kind === 'redone' ? 'historyMove.redone' : 'historyMove.jumped';
    if (step) get().addToast(tr(key, { step }), 'info');
  };

  /** Un paso hacia atrás: el estado resultante (o `null` si no hay pasado). */
  const undoOnce = (state: KuraStoreState): Partial<KuraStoreState> | null => {
    if (state.past.length === 0) return null;
    const step = state.past[state.past.length - 1];
    if (isPaintDeltaStep(step)) {
      // Delta de pintura: se aplica hacia atrás y el mismo paso pasa al futuro.
      const objects = applyPaintDeltaStep(state.objects, step, 'undo');
      const { past, future } = limitHistory(state.past.slice(0, -1), objects ? [step, ...state.future] : state.future);
      return { objects: objects ?? state.objects, activeSegmentation: null, past, future };
    }
    const current = cloneSnapshot(state.objects, state.selectedIds, state.groups, state.plates, state.layout);
    // La acción deshecha conserva su nombre en el futuro (desplegable del historial).
    carryStepLabel(step, current);
    const { past, future } = limitHistory(state.past.slice(0, -1), [current, ...state.future]);
    return { objects: step.objects, selectedIds: step.selectedIds, selectionByUser: false, groups: step.groups ?? [], plates: step.plates ?? [], layout: step.layout ?? DEFAULT_LAYOUT, activeSegmentation: null, past, future };
  };

  /** Un paso hacia adelante: el estado resultante (o `null` si no hay futuro). */
  const redoOnce = (state: KuraStoreState): Partial<KuraStoreState> | null => {
    if (state.future.length === 0) return null;
    const step = state.future[0];
    if (isPaintDeltaStep(step)) {
      const objects = applyPaintDeltaStep(state.objects, step, 'redo');
      const { past, future } = limitHistory(objects ? [...state.past, step] : state.past, state.future.slice(1));
      return { objects: objects ?? state.objects, activeSegmentation: null, past, future };
    }
    const current = cloneSnapshot(state.objects, state.selectedIds, state.groups, state.plates, state.layout);
    carryStepLabel(step, current);
    const { past, future } = limitHistory([...state.past, current], state.future.slice(1));
    return { objects: step.objects, selectedIds: step.selectedIds, selectionByUser: false, groups: step.groups ?? [], plates: step.plates ?? [], layout: step.layout ?? DEFAULT_LAYOUT, activeSegmentation: null, past, future };
  };
  return {
    historyLimits: loadInitialHistoryLimits(),

    setHistoryLimits: (partial) => {
      const limits = clampHistoryLimits({ ...get().historyLimits, ...partial });
      saveHistoryLimits(limits);
      set({ historyLimits: limits });
      const { past, future } = get();
      const trimmed = limitHistory(past, future);
      if (trimmed.past !== past || trimmed.future !== future) set(trimmed);
    },

    clearHistory: () => {
      if (rejectWhileLocked()) return;
      set({ past: [], future: [] });
    },

    undo: () => {
      if (rejectWhileLocked()) return;
      const before = get().objects;
      const hadPast = get().past.length > 0;
      set((state) => undoOnce(state) ?? state);
      ensureRestoredInView(before);
      // Retira los avisos viejos (incluidos los de un «Deshacer» ya usado, como Simplificar) y dice qué se deshizo.
      if (hadPast) announceHistoryMove('undone');
    },

    redo: () => {
      if (rejectWhileLocked()) return;
      const before = get().objects;
      const hadFuture = get().future.length > 0;
      set((state) => redoOnce(state) ?? state);
      ensureRestoredInView(before);
      if (hadFuture) announceHistoryMove('redone');
    },

    jumpToHistory: (position) => {
      if (rejectWhileLocked()) return;
      const before = get().objects;
      const fromPosition = get().past.length;
      // Equivale a deshacer o rehacer N veces, en un solo cambio de estado (sin parpadeo intermedio).
      set((state) => {
        let current: KuraStoreState = state;
        let steps = position - state.past.length;
        while (steps !== 0) {
          const next = steps < 0 ? undoOnce(current) : redoOnce(current);
          if (!next) break;
          current = { ...current, ...next };
          steps += steps < 0 ? 1 : -1;
        }
        if (current === state) return state;
        const { objects, selectedIds, groups, plates, layout, activeSegmentation, past, future } = current;
        return { objects, selectedIds, groups, plates, layout, activeSegmentation, past, future };
      });
      ensureRestoredInView(before);
      // Como Ctrl+Z / Ctrl+Mayús+Z: un paso se anuncia igual; un salto de varios dice en qué paso quedó.
      const moved = get().past.length - fromPosition;
      if (moved !== 0) announceHistoryMove(moved === -1 ? 'undone' : moved === 1 ? 'redone' : 'jumped');
    },

    commitTransformSnapshot: () => {
      const snap = runtime.transformSnapshotBeforeDrag;
      if (!snap) return;
      runtime.transformSnapshotBeforeDrag = null;
      set((state) => limitHistory([...state.past, snap], []));
      get().settleDraggedPieces(snap.objects);
    },

    cancelTransformSnapshot: () => {
      const snap = runtime.transformSnapshotBeforeDrag;
      if (!snap) return;
      runtime.transformSnapshotBeforeDrag = null;
      set({ objects: snap.objects, selectedIds: snap.selectedIds, selectionByUser: false, groups: snap.groups ?? [], plates: snap.plates ?? [], layout: snap.layout ?? DEFAULT_LAYOUT });
    },
  };
}
