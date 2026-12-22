/**
 * @file src/components/shell/usePanelFocus.ts
 * @description Foco de los paneles de herramienta: `usePanelFocusReturn` recuerda qué control tenía el foco al
 * abrirse (se lee en un efecto de layout, no al pintar; si el efecto vuelve a correr con el foco ya dentro, conserva
 * el origen) y lo devuelve al cerrar; `usePanelInitialFocus` lleva el foco al primer control del cuerpo (o a un
 * respaldo) si la propia sección no lo tomó ya.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { focusWithRing } from './focusRing';
import { focusIsLost, focusLadder, isUsable } from './focusReturn';

export const PANEL_FOCUSABLE = 'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])';

/** Cuadros que se espera a que el control de origen se vuelva a montar o encender tras cerrar el panel. */
const RETURN_TRIES = 3;

/**
 * Retorno al cerrar un panel: quien lo abrió (o su selector) en cuanto sirva; si no llega, la escalera común. No le
 * quita el foco a quien ya lo tomó fuera del panel.
 */
function returnAfterClose(panel: HTMLElement | null, origin: HTMLElement | null, selector: string | undefined): void {
  const own = () => (selector ? document.querySelector<HTMLElement>(selector) : null);
  const free = () => focusIsLost() || Boolean(panel?.contains(document.activeElement));
  if (!free()) return;
  if (isUsable(origin)) {
    focusWithRing(origin, { preventScroll: true });
    return;
  }
  let tries = 0;
  const seek = () => {
    if (!free()) return;
    const target = isUsable(origin) ? origin : own();
    if (isUsable(target)) focusWithRing(target, { preventScroll: true });
    else if (++tries < RETURN_TRIES) requestAnimationFrame(seek);
    else focusLadder({});
  };
  requestAnimationFrame(seek);
}

export interface PanelFocusReturnOptions {
  /** El panel está abierto (los de operación se montan siempre y se muestran con `open`). */
  active?: boolean;
  /** Cambia cuando se abre otra cosa en el mismo panel (la acción activa). */
  key?: unknown;
  /** Devuelve el foco, de forma síncrona, al desmontarse o desactivarse (paneles de operación). */
  restoreOnClose?: boolean;
  /** `false`: no recuerda el origen; `restore` va directo a los respaldos (el riel de herramientas). */
  remember?: boolean;
  /** Con `restoreOnClose`: si el origen ya no existe (su botón se desmontó al abrir), se enfoca la primera coincidencia visible. */
  returnSelector?: string;
}

/**
 * Recuerda el elemento que tenía el foco al abrir el panel. `restore(...)` lo devuelve en el siguiente cuadro:
 * primero el recordado (si sigue a la vista y habilitado), luego los respaldos en orden y al final la escalera común
 * (título del panel abierto y visor).
 */
export function usePanelFocusReturn(rootRef: RefObject<HTMLElement | null>, opts: PanelFocusReturnOptions = {}) {
  const { active = true, key, restoreOnClose = false, remember = true, returnSelector } = opts;
  const returnRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!active || !remember) return;
    const current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const origin = current && current !== document.body && !rootRef.current?.contains(current) ? current : null;
    // Si el foco ya está dentro del panel (el efecto vuelve a correr tras tomarlo una sección, p. ej. el doble montaje de
    // desarrollo), se conserva el origen ya recordado en vez de perderlo.
    returnRef.current = origin ?? (returnRef.current?.isConnected ? returnRef.current : null);
    if (!restoreOnClose) return;
    const panel = rootRef.current;
    return () => returnAfterClose(panel ?? rootRef.current, returnRef.current, returnSelector);
  }, [active, key, restoreOnClose, remember, rootRef, returnSelector]);
  const restore = useCallback((...fallbacks: Array<() => HTMLElement | null>) => {
    const target = returnRef.current;
    requestAnimationFrame(() => {
      const fallback = fallbacks.map((find) => find()).find(isUsable);
      focusLadder({ origin: isUsable(target) ? target : fallback });
    });
  }, []);
  return restore;
}

export interface PanelInitialFocusOptions {
  active?: boolean;
  key?: unknown;
  /** Contenedor del cuerpo (el primer control se busca dentro: «Volver» va antes en el DOM). */
  bodySelector: string;
  /** Control preferido dentro del cuerpo. */
  preferred?: string;
  /** Qué es enfocable en el cuerpo. */
  focusable?: string;
  /** Respaldo si el cuerpo no tiene controles. */
  fallbackSelector?: string | 'root';
}

/** Lleva el foco al panel al abrirlo, salvo que algo dentro ya lo tenga. */
export function usePanelInitialFocus(rootRef: RefObject<HTMLElement | null>, opts: PanelInitialFocusOptions): void {
  const { active = true, key, bodySelector, preferred, focusable = PANEL_FOCUSABLE, fallbackSelector } = opts;
  useEffect(() => {
    if (!active) return;
    const root = rootRef.current;
    if (!root) return;
    const current = document.activeElement;
    if (current && root.contains(current) && current !== root) return;
    const body = root.querySelector<HTMLElement>(bodySelector);
    const wanted = preferred ? body?.querySelector<HTMLElement>(preferred) : null;
    const fallback = fallbackSelector === 'root' ? root : fallbackSelector ? root.querySelector<HTMLElement>(fallbackSelector) : null;
    focusWithRing(wanted ?? body?.querySelector<HTMLElement>(focusable) ?? fallback, { preventScroll: true });
  }, [active, key, bodySelector, preferred, focusable, fallbackSelector, rootRef]);
}
