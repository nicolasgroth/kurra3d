/**
 * @file src/components/viewport/operationProgressFocus.ts
 * @description Foco del cuadro de operación: recuerda dónde estaba el foco al empezar la operación y, cuando el cuadro
 * se cierra con el foco dentro de él (p. ej. en Cancelar), lo devuelve al control que la lanzó o, si ya no existe, al
 * primer control del panel activo o al visor. Nunca lo deja en `BODY`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Elemento con foco real fuera de `box` (null si el foco está en `body` o dentro del cuadro). */
export function focusedOutside(box: Element | null): HTMLElement | null {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el === document.body) return null;
  return box && box.contains(el) ? null : el;
}

/** Tipos de `input` donde se escribe (el Esc del campo revierte el valor): el resto (casillas, radios, deslizadores, archivo, color, botones) no. */
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'datetime-local', 'month', 'time', 'week']);

/**
 * ¿Es un campo donde el usuario escribe? `textarea`, `contenteditable` e `input` de texto, número, fecha u hora.
 * `select` no cuenta: no se escribe en él y, con la lista cerrada, el navegador no usa Esc; con la lista abierta el
 * navegador se queda el Esc antes que la página.
 */
export function isTextEntry(el: Element | null): boolean {
  if (!el) return false;
  const field = el.closest('input, textarea, [contenteditable]:not([contenteditable="false"])');
  if (!field) return false;
  if (field instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(field.type);
  return true;
}

let lastRestoreAt = -Infinity;

/** ¿El foco acaba de ponerlo la app al cerrar el cuadro? (El tooltip de ayuda no se abre por un foco así.) */
export function focusJustRestored(): boolean {
  return performance.now() - lastRestoreAt < 300;
}

let announcedReturn: { el: HTMLElement; at: number } | null = null;

/** Un control concreto al que debe volver el foco de la próxima operación (p. ej. el botón que abrió un diálogo que ya se cerró). */
export function setProgressReturnFocus(el: HTMLElement | null): void {
  announcedReturn = el ? { el, at: performance.now() } : null;
}

/** Lo anunciado con `setProgressReturnFocus`, una sola vez y solo si es reciente. */
export function takeProgressReturnFocus(): HTMLElement | null {
  const taken = announcedReturn;
  announcedReturn = null;
  return taken && performance.now() - taken.at < 2000 ? taken.el : null;
}

let currentReturnFocus: HTMLElement | null = null;

/** Recuerda a dónde vuelve el foco al terminar la operación en curso (lo usa la pregunta de cancelar). */
export function rememberProgressReturnFocus(el: HTMLElement | null): void {
  currentReturnFocus = el;
}

export function getProgressReturnFocus(): HTMLElement | null {
  return currentReturnFocus;
}

/** Tiempo máximo que se espera a que el control de origen vuelva a estar habilitado (estaba apagado durante la operación). */
const RETRY_WINDOW_MS = 800;

/**
 * Devuelve el foco: primero `previous` si sigue en la página, luego el panel activo y por último el visor.
 * Si `previous` existe pero aún no admite foco (el botón estaba apagado mientras corría la operación), el foco
 * queda en el destino de respaldo y se reintenta con `previous` unos cuadros después, sin pisar a un usuario que ya se movió.
 */
export function restoreFocusAfterProgress(previous: HTMLElement | null): boolean {
  const live = previous && previous.isConnected ? previous : null;
  const candidates: Array<HTMLElement | null> = [
    live,
    document.querySelector<HTMLElement>(`.kura-op-panel ${FOCUSABLE.split(', ').join(', .kura-op-panel ')}`),
    document.querySelector<HTMLElement>(`.kura-ctx-action ${FOCUSABLE.split(', ').join(', .kura-ctx-action ')}`),
    document.querySelector<HTMLElement>('.kura-viewport-wrap canvas'),
    document.querySelector<HTMLElement>('.kura-viewport-wrap'),
  ];
  for (const el of candidates) {
    if (!el) continue;
    if (el === document.querySelector('.kura-viewport-wrap') && el.tabIndex < 0) el.tabIndex = -1;
    lastRestoreAt = performance.now();
    el.focus({ preventScroll: true });
    if (document.activeElement !== el) continue;
    if (live && el !== live) retryFocus(live, el);
    return true;
  }
  return false;
}

function retryFocus(target: HTMLElement, fallback: HTMLElement): void {
  const until = performance.now() + RETRY_WINDOW_MS;
  const tick = () => {
    if (!target.isConnected || performance.now() > until) return;
    // El usuario ya movió el foco a otro sitio: no se le quita.
    if (document.activeElement !== fallback && document.activeElement !== document.body) return;
    lastRestoreAt = performance.now();
    target.focus({ preventScroll: true });
    if (document.activeElement !== target) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
