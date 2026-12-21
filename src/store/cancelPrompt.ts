/**
 * @file src/store/cancelPrompt.ts
 * @description «¿Cancelar <operación>?» (lote J). Cancelar del cuadro de avance, Esc, el Cancelar de Simplificar y el de
 * Exportar piden primero la decisión con el diálogo propio (`askDecision`); la operación sigue corriendo mientras se
 * pregunta. Si termina sola o cambia (otra toma el cuadro) la pregunta se cierra sin aviso; al confirmar se corta de
 * inmediato y solo si sigue siendo la misma operación. Con el ajuste apagado, con el tramo de Cancelar apagado o sin nada
 * cancelable se delega en `cancelBusyOperation` (corte directo, sin pregunta).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { operationLabel } from '../components/viewport/progressPhaseLabels';
import { restoreFocusAfterProgress, getProgressReturnFocus } from '../components/viewport/operationProgressFocus';
import { t } from '../i18n';
import { askDecision, settleDecision, CANCEL_DECISION } from '../utils/confirmDialog';
import { loadConfirmCancel } from './cancelConfirmPreference';
import type { KuraStoreState } from './storeTypes';
import { useKuraStore } from './useKuraStore';

/** Identidad de lo que se cancelaría ahora: operación (nombre + inicio) o la vista previa de Simplificar. */
function cancelTarget(st: KuraStoreState): { key: string; name: string } | null {
  const p = st.busyProgress ?? st.backgroundProgress;
  if (p?.cancellable) return { key: `${p.name}:${p.startedAt}`, name: p.name };
  if (!p && st.simplifyPreview?.status === 'computing') return { key: 'simplify-preview', name: 'simplify' };
  return null;
}

const CONFIRM = 'confirm';
let asking: string | null = null;

/** ¿Hay una pregunta de cancelar abierta? */
export const isAskingToCancel = () => asking !== null;

/**
 * Cancelar con pregunta. Devuelve true si se hizo cargo (preguntó, ya hay una pregunta abierta o cortó directo).
 */
export function requestCancelBusyOperation(): boolean {
  const st = useKuraStore.getState();
  if (asking !== null) return true;
  if (!loadConfirmCancel()) return st.cancelBusyOperation();
  const target = cancelTarget(st);
  if (!target) return st.cancelBusyOperation();

  const key = target.key;
  asking = key;
  const unwatch = useKuraStore.subscribe((now) => {
    // Terminó sola, la tomó otra operación o su Cancelar se apagó: la pregunta ya no tiene sentido.
    if (cancelTarget(now)?.key !== key) settleDecision(CANCEL_DECISION);
  });
  const op = operationLabel(st.language, target.name);
  const returnFocus = getProgressReturnFocus();
  void askDecision({
    title: t(st.language, 'progress.cancelAsk.title', { op }),
    message: t(st.language, 'progress.cancelAsk.message', { op }),
    safeId: 'keep',
    actions: [
      { id: CONFIRM, label: t(st.language, 'progress.cancelAsk.confirm'), tone: 'danger' },
      { id: 'keep', label: t(st.language, 'progress.cancelAsk.keep') },
    ],
  }).then((id) => {
    unwatch();
    asking = null;
    const state = useKuraStore.getState();
    const same = cancelTarget(state)?.key === key;
    if (id === CONFIRM && same) state.cancelBusyOperation();
    // La operación terminó mientras se preguntaba: el foco vuelve a quien la lanzó cuando el diálogo ya cerró.
    if (!same && id !== CONFIRM) void restoreFocusWhenDialogClosed(returnFocus);
  });
  return true;
}

async function restoreFocusWhenDialogClosed(target: HTMLElement | null): Promise<void> {
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 50));
    if (document.querySelector('dialog[open]')) continue;
    const active = document.activeElement;
    if (!active || active === document.body) restoreFocusAfterProgress(target);
    return;
  }
}
