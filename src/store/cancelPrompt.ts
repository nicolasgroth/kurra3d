/**
 * @file src/store/cancelPrompt.ts
 * @description «¿Cancelar <operación>?» (lote J). Cancelar del cuadro de avance, Esc, el Cancelar de Simplificar y el de
 * Exportar piden primero la decisión con el diálogo propio (`openDecision`); la operación sigue corriendo mientras se
 * pregunta. La pregunta pertenece a una operación (nombre + inicio): se cierra sola, sin aviso, cuando esa operación
 * terminó, cuando otra tomó el cuadro o cuando entró en un tramo que no se puede interrumpir (`cancelBlocked`: escribir
 * el archivo), nunca por el instante sin tarea viva entre dos tareas del motor. Al confirmar se corta en el acto o, si
 * justo no hay tarea que cortar, la cancelación queda pendiente y se aplica en la siguiente (`pendingCancel.ts`). Con el
 * ajuste apagado, con el tramo de Cancelar apagado o sin nada cancelable se delega en `cancelBusyOperation` (sin pregunta).
 * Recibe el store por parámetro (`useKuraStore.ts` lo inyecta): así no hay ciclo de imports con el store.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { StoreApi } from 'zustand';
import { cancelOperationLabel } from '../components/viewport/progressPhaseLabels';
import { restoreFocusAfterProgress, getProgressReturnFocus } from '../components/viewport/operationProgressFocus';
import { t } from '../i18n';
import { openDecision, settleDecision, CANCEL_DECISION } from '../utils/confirmDialog';
import { loadConfirmCancel } from './cancelConfirmPreference';
import { progressKey } from './pendingCancel';
import type { KuraStoreState } from './storeTypes';

type Store = Pick<StoreApi<KuraStoreState>, 'getState' | 'subscribe'>;

const SIMPLIFY_PREVIEW = 'simplify-preview';
const shownProgress = (st: KuraStoreState) => st.busyProgress ?? st.backgroundProgress;

/** Identidad de lo que se cancelaría ahora (operación o vista previa de Simplificar), o null si no hay nada cancelable. */
function cancelTarget(st: KuraStoreState): { key: string; name: string } | null {
  const p = shownProgress(st);
  if (p?.cancellable) return { key: progressKey(p)!, name: p.name };
  if (!p && st.simplifyPreview?.status === 'computing') return { key: SIMPLIFY_PREVIEW, name: 'simplify' };
  return null;
}

/** ¿La pregunta sobre `key` sigue teniendo sentido? Misma operación en el cuadro y fuera del tramo no interrumpible. */
function stillAsking(st: KuraStoreState, key: string): boolean {
  if (key === SIMPLIFY_PREVIEW) return st.simplifyPreview?.status === 'computing';
  const p = shownProgress(st);
  return progressKey(p) === key && !p!.cancelBlocked;
}

const CONFIRM = 'confirm';
let asking: string | null = null;

/** ¿Hay una pregunta de cancelar abierta? */
export const isAskingToCancel = () => asking !== null;

/**
 * Cancelar con pregunta. Devuelve true si se hizo cargo (preguntó, ya hay una pregunta abierta o cortó directo).
 */
export function requestCancelBusyOperation(store: Store): boolean {
  const st = store.getState();
  if (asking !== null) return true;
  if (!loadConfirmCancel()) return st.cancelBusyOperation();
  const target = cancelTarget(st);
  if (!target) return st.cancelBusyOperation();

  const key = target.key;
  asking = key;
  const op = cancelOperationLabel(st.language, target.name);
  const returnFocus = getProgressReturnFocus();
  let ended = false;
  const { token, result } = openDecision({
    title: t(st.language, 'progress.cancelAsk.title', { op }),
    message: t(st.language, 'progress.cancelAsk.message', { op }),
    safeId: 'keep',
    actions: [
      { id: CONFIRM, label: t(st.language, 'progress.cancelAsk.confirm'), tone: 'danger' },
      { id: 'keep', label: t(st.language, 'progress.cancelAsk.keep') },
    ],
    // La operación terminó mientras se preguntaba: con el diálogo ya cerrado, el foco vuelve a quien la lanzó (nunca BODY).
    afterClose: () => {
      if (!ended || typeof document === 'undefined') return;
      const active = document.activeElement;
      if (!active || active === document.body) restoreFocusAfterProgress(returnFocus);
    },
  });
  const unwatch = store.subscribe((now) => {
    if (stillAsking(now, key)) return;
    ended = true;
    settleDecision(CANCEL_DECISION, token);
  });
  void result.then((id) => {
    unwatch();
    asking = null;
    const state = store.getState();
    // Solo se corta la operación sobre la que se preguntó; si justo no hay tarea viva, queda pendiente (`cancelBusyOperation`).
    if (id === CONFIRM && stillAsking(state, key)) state.cancelBusyOperation();
  });
  return true;
}
