/**
 * @file src/components/shell/focusRetry.ts
 * @description Reintento único para devolver el foco a un control que se apagó durante un cálculo: mientras el foco
 * siga en el respaldo (o en ningún sitio) espera a que vuelva a servir y se lo devuelve. Uno nuevo cancela al
 * anterior, así que la guarda y el cuadro de operación nunca compiten; si la persona se mueve, se abandona.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { focusIsLost, isUsable } from './focusReturn';
import { focusWithRing } from './focusRing';

const EVERY_MS = 50;
/** Cuánto se espera a que el control vuelva a encenderse. */
export const RETRY_WINDOW_MS = 2000;

let cancelCurrent = () => {};

export function retryFocus(target: HTMLElement, fallback: HTMLElement, beforeFocus?: () => void): () => void {
  cancelCurrent();
  const until = performance.now() + RETRY_WINDOW_MS;
  const timer = window.setInterval(() => {
    const moved = !focusIsLost() && document.activeElement !== fallback;
    if (moved || !target.isConnected || performance.now() > until) cancel();
    else if (isUsable(target)) {
      cancel();
      beforeFocus?.();
      focusWithRing(target, { preventScroll: true });
    }
  }, EVERY_MS);
  const cancel = () => window.clearInterval(timer);
  cancelCurrent = cancel;
  return cancel;
}
