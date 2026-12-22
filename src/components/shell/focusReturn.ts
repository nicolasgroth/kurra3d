/**
 * @file src/components/shell/focusReturn.ts
 * @description Retorno de foco único de la aplicación. Escalera: quien abrió (a la vista y habilitado), el selector
 * propio de la superficie, el título del panel que sigue abierto y el visor. Nunca deja el foco en `<body>` ni en un
 * botón que cree o destruya algo. Lo usan los diálogos, los paneles, el aviso, el cuadro de operación y la guarda.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { focusWithRing } from './focusRing';

/** El control sigue en el documento, a la vista y habilitado. */
export function isUsable(el: Element | null | undefined): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.isConnected || el === document.body) return false;
  if (el.matches(':disabled') || el.closest('[inert]')) return false;
  return isShown(el);
}

/** A la vista: ni `display: none` ni oculto en algún ancestro, ni `visibility: hidden`. */
function isShown(el: HTMLElement): boolean {
  if (typeof el.checkVisibility === 'function') return el.checkVisibility({ visibilityProperty: true });
  // Sin `checkVisibility` (jsdom) se miran el atributo `hidden` y los estilos calculados.
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    if (node.hidden || getComputedStyle(node).display === 'none') return false;
  }
  return getComputedStyle(el).visibility !== 'hidden';
}

/** El foco se perdió: no hay elemento activo, es `<body>` o ya no está en el documento. */
export function focusIsLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !document.contains(active);
}

/** El lienzo del visor 3D (`application` con tabindex) o, si aún no está, su contenedor. */
export function viewerElement(): HTMLElement | null {
  const canvas = document.querySelector<HTMLElement>('canvas[role="application"], .kura-viewport-wrap canvas');
  if (canvas) return canvas;
  return document.querySelector<HTMLElement>('.kura-viewport-wrap');
}

/** Enfoca un destino de la escalera; al contenedor del visor (sin `tabindex` propio) lo vuelve enfocable antes. */
export function focusTarget(el: HTMLElement | null): void {
  if (el && el.tabIndex < 0 && !el.hasAttribute('tabindex')) el.tabIndex = -1;
  focusWithRing(el, { preventScroll: true });
}

/** Títulos (no botones) de los paneles que pueden seguir abiertos, en orden de preferencia. */
const PANEL_TITLES = ['.kura-op-panel', '#kura-inspector-panel .kura-ctx-heading', '.kura-ctx-heading[tabindex]'];

export function openPanelTitle(): HTMLElement | null {
  for (const selector of PANEL_TITLES) {
    const el = document.querySelector<HTMLElement>(selector);
    if (isUsable(el)) return el;
  }
  return null;
}

export interface FocusLadder {
  /** Quien abrió. */
  origin?: HTMLElement | null;
  /** Selector propio de la superficie (su botón se volvió a montar). */
  selector?: string;
  /** Contenedores propios antes del título genérico (la lista o el árbol donde estaba el foco). */
  containers?: Array<HTMLElement | null | undefined>;
}

/** Primer destino útil de la escalera, sin enfocarlo. */
export function ladderTarget({ origin, selector, containers = [] }: FocusLadder): HTMLElement | null {
  if (isUsable(origin)) return origin;
  const own = selector ? document.querySelector<HTMLElement>(selector) : null;
  if (isUsable(own)) return own;
  return containers.find(isUsable) ?? openPanelTitle() ?? viewerElement();
}

/** Lleva el foco al primer destino útil de la escalera; devuelve dónde quedó. */
export function focusLadder(ladder: FocusLadder): HTMLElement | null {
  const target = ladderTarget(ladder);
  focusTarget(target);
  return target;
}
