/**
 * @file src/components/useViewportPanelRoom.ts
 * @description Despeje entre la pila de avisos del visor y un panel desplegado de la barra de vista (p. ej. «Vista de
 * corte»): mientras haya avisos en la zona del visor, publica `--kura-toast-room` (alto disponible entre el borde
 * superior del panel y el aviso, menos una holgura) y `toastZone.css` acota con él el alto del panel, que se desplaza
 * por dentro. Así el aviso nunca queda encima de la lista del panel ni el panel encima del aviso. No toca nodos que
 * React controla: solo una variable en `<html>`, como `useToastClearance`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect, type RefObject } from 'react';

/** Holgura entre el pie del panel y el aviso (px). */
export const PANEL_ROOM_GAP_PX = 8;
/** Alto mínimo que conserva el panel aunque el aviso quede muy arriba (px): sigue usable con desplazamiento. */
export const PANEL_ROOM_MIN_PX = 120;
/** Paneles desplegados de la barra de vista del visor. */
const PANEL_SELECTOR = '.kura-viewbar-menu';

/** Alto disponible para los paneles que se cruzan en horizontal con la pila y bajan hasta ella; `null` si ninguno. */
export function panelRoom(stack: DOMRect, panels: readonly DOMRect[]): number | null {
  let room: number | null = null;
  for (const panel of panels) {
    const crossesX = panel.left < stack.right && panel.right > stack.left;
    if (!crossesX || panel.top >= stack.top) continue;
    const available = Math.max(PANEL_ROOM_MIN_PX, Math.floor(stack.top - panel.top - PANEL_ROOM_GAP_PX));
    room = room === null ? available : Math.min(room, available);
  }
  return room;
}

export function useViewportPanelRoom(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    const root = document.documentElement;
    const stack = ref.current;
    const zone = stack?.closest('.kura-viewport-wrap');
    if (!active || !stack || !zone) return undefined;
    let frame = 0;
    let last: string | null = null;
    const publish = () => {
      frame = 0;
      // Solo cuenta el borde superior del panel, que no depende del tope que fija la variable (sin bucle de medidas).
      const room = panelRoom(stack.getBoundingClientRect(), Array.from(zone.querySelectorAll<HTMLElement>(PANEL_SELECTOR), (el) => el.getBoundingClientRect()));
      const value = room === null ? null : `${room}px`;
      if (value === last) return;
      last = value;
      if (value === null) root.style.removeProperty('--kura-toast-room');
      else root.style.setProperty('--kura-toast-room', value);
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(publish);
    };
    publish();
    // Un panel que se abre o se cierra cambia el árbol del visor; el aviso puede crecer (texto largo, dos avisos).
    const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(schedule);
    mutations?.observe(zone, { childList: true, subtree: true });
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    resize?.observe(stack);
    window.addEventListener('resize', schedule);
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      mutations?.disconnect();
      resize?.disconnect();
      window.removeEventListener('resize', schedule);
      root.style.removeProperty('--kura-toast-room');
    };
  }, [ref, active]);
}
