/**
 * @file src/components/toastFocus.ts
 * @description Foco del centro de mensajes: cuando un emergente o una fila del histórico se cierra o se usa, el foco
 * no cae a `<body>`; vuelve al elemento que lo tenía antes (si sigue en el documento y a la vista) o, si no, al
 * visor 3D (el `application` del lienzo).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { focusWithRing } from './shell/focusRing';
import { focusIsLost, focusLadder, viewerElement } from './shell/focusReturn';

export { focusIsLost, viewerElement } from './shell/focusReturn';

/** Lleva el foco al visor 3D. */
export function focusViewer(): void {
  focusWithRing(viewerElement(), { preventScroll: true });
}

/**
 * Tras un cierre o una acción: en el siguiente cuadro, si el foco se perdió (no lo tomó un diálogo ni otro control),
 * vuelve a `previous` o, si ya no sirve, baja por la escalera común.
 */
export function restoreFocusAfter(previous: HTMLElement | null): void {
  requestAnimationFrame(() => {
    if (focusIsLost()) focusLadder({ origin: previous });
  });
}
