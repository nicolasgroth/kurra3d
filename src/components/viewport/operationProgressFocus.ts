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

let lastRestoreAt = -Infinity;

/** ¿El foco acaba de ponerlo la app al cerrar el cuadro? (El tooltip de ayuda no se abre por un foco así.) */
export function focusJustRestored(): boolean {
  return performance.now() - lastRestoreAt < 300;
}

/** Devuelve el foco: primero `previous` si sigue en la página, luego el panel activo y por último el visor. */
export function restoreFocusAfterProgress(previous: HTMLElement | null): boolean {
  const candidates: Array<HTMLElement | null> = [
    previous && previous.isConnected ? previous : null,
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
    if (document.activeElement === el) return true;
  }
  return false;
}
