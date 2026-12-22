/**
 * @file src/project/closeProtection.ts
 * @description Protección al cerrar la ventana de escritorio (Tauri): el pedido de cierre se frena siempre y la app
 * decide. Con un guardado o una apertura en curso avisa y no cierra; con cambios sin guardar pregunta con el diálogo
 * propio (`askDecision`, nunca el cuadro nativo del sistema) y, solo al elegir «Descartar», limpia el borrador y cierra
 * la ventana. Mientras el diálogo está abierto, otro pedido de cierre no abre un segundo diálogo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { LOG_TAG } from '../brand';
import { t } from '../i18n';
import { isProjectDirty, useKuraStore } from '../store/useKuraStore';
import { askDecision } from '../utils/confirmDialog';

/** Pregunta de cerrar con cambios sin guardar: mismos textos que el cuadro nativo de antes, con botones propios. */
export function askDiscardOnClose(): Promise<boolean> {
  const { language } = useKuraStore.getState();
  return askDecision({
    title: t(language, 'fileProject.menu'),
    message: t(language, 'fileProject.discard'),
    safeId: 'cancel',
    actions: [
      { id: 'discard', label: t(language, 'unsaved.discard'), tone: 'danger' },
      { id: 'cancel', label: t(language, 'unsaved.cancel') },
    ],
  }).then((choice) => choice === 'discard');
}

/**
 * Registra la protección en la ventana actual. `discardRecoveryOnClose` limpia el borrador de recuperación antes de
 * cerrar. Devuelve la función que la retira (también si se llama antes de terminar de registrarse).
 */
export function registerCloseProtection(discardRecoveryOnClose: () => Promise<void>): () => void {
  let disposed = false;
  let stopListening: (() => void) | undefined;
  let confirming = false;

  const register = async () => {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    if (disposed) return;
    const win = getCurrentWindow();
    const unlisten = await win.onCloseRequested(async (event) => {
      // La ventana se cierra recién cuando la app lo decide (`destroy`): el diálogo propio no alcanza a responder
      // antes de que el sistema la destruya si el cierre no se frena aquí.
      event.preventDefault();
      if (confirming) return;
      const state = useKuraStore.getState();
      if (state.projectBusy) {
        state.addToast(t(state.language, 'fileProject.busy'), 'info');
        return;
      }
      confirming = true;
      try {
        if (isProjectDirty(state) && !(await askDiscardOnClose())) return;
        await discardRecoveryOnClose();
        await win.destroy();
      } catch (error) {
        const { addToast, language } = useKuraStore.getState();
        addToast(t(language, 'toast.errorPrefix', { message: String(error) }), 'error');
      } finally {
        confirming = false;
      }
    });
    if (disposed) unlisten();
    else stopListening = unlisten;
  };

  void register().catch((error) => console.error(`${LOG_TAG} Project close protection:`, error));
  return () => {
    disposed = true;
    stopListening?.();
  };
}
