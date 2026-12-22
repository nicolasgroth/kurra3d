/**
 * @file src/components/toastFocus.ts
 * @description Foco del centro de mensajes: cuando un emergente o una fila del histórico se cierra o se usa, el foco
 * no cae a `<body>`; vuelve al elemento que lo tenía antes (si sigue en el documento y a la vista) o, si no, al
 * visor 3D (el `application` del lienzo).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { focusIsLost, focusLadder, focusTarget, viewerElement } from './shell/focusReturn';
import { retryFocus } from './shell/focusRetry';

export { focusIsLost, viewerElement } from './shell/focusReturn';

/** Lleva el foco al visor 3D. */
export function focusViewer(): void {
  focusTarget(viewerElement());
}

/**
 * Tras un cierre o una acción: en el siguiente cuadro, si el foco se perdió (no lo tomó un diálogo ni otro control),
 * vuelve a `previous` o, si ya no sirve, baja por la escalera común.
 */
export function restoreFocusAfter(previous: HTMLElement | null): void {
  requestAnimationFrame(() => {
    if (!focusIsLost()) return;
    const landed = focusLadder({ origin: previous });
    // Sigue apagado un instante (la acción aún no termina de pintarse): se le devuelve en cuanto sirva.
    if (landed && previous?.isConnected && landed !== previous) retryFocus(previous, landed);
  });
}
