/**
 * @file src/components/useToastBarRoom.ts
 * @description Despeje entre la pila de avisos del visor y la barra flotante de acciones del objeto seleccionado: la
 * que se mueve es la pila, nunca la barra. Si en su lugar habitual la tapa, primero se compacta y baja hasta el
 * Consejo (`data-bar-room="low"`); si aun así no cabe (textos de varias líneas), sube por encima de la barra
 * (`"high"`). Los estilos de ambos lugares están en `toastZone.css`. La disposición Foco no se toca: tiene su propio pie.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect, type RefObject } from 'react';

/** Holgura entre la pila compacta y el Consejo, y entre la pila subida y la barra (px). */
export const BAR_ROOM_GAP_PX = 6;
/** Separación mínima para dar por libre la barra (px). */
const CLEAR_PX = 2;
const BAR_SELECTOR = '.kura-floating-bar';
const TIP_SELECTOR = '.kura-protip-wrap';
const TOP_SELECTOR = '.kura-hud-top-stack';

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

const touches = (a: Box, b: Box) =>
  a.left < b.right + CLEAR_PX && a.right > b.left - CLEAR_PX && a.top < b.bottom + CLEAR_PX && a.bottom > b.top - CLEAR_PX;

/** La barra oculta (arrastrando, fuera de vista o sin colocar) no se puede tapar. */
const barIsShown = (bar: HTMLElement) =>
  bar.dataset.placed === 'true' && bar.dataset.busy !== 'true' && bar.dataset.offscreen !== 'true';

/** Prueba los lugares de la pila en orden de preferencia y deja puesto el primero que no toca la barra. */
export function placeStackAroundBar(stack: HTMLElement, zone: HTMLElement): void {
  delete stack.dataset.barRoom;
  stack.style.removeProperty('--kura-toast-bar-bottom');
  const bar = zone.querySelector<HTMLElement>(BAR_SELECTOR);
  if (!bar || !barIsShown(bar) || zone.closest('[data-foco]')) return;
  const barBox = bar.getBoundingClientRect();
  if (!touches(stack.getBoundingClientRect(), barBox)) return;

  const floor = zone.getBoundingClientRect().bottom;
  const place = (room: 'low' | 'high', bottom: number | null) => {
    stack.dataset.barRoom = room;
    if (bottom === null) stack.style.removeProperty('--kura-toast-bar-bottom');
    else stack.style.setProperty('--kura-toast-bar-bottom', `${Math.ceil(bottom)}px`);
    return stack.getBoundingClientRect();
  };
  const tip = zone.querySelector(TIP_SELECTOR)?.getBoundingClientRect();
  const low = tip && tip.height > 0 ? floor - tip.top + BAR_ROOM_GAP_PX : null;
  if (!touches(place('low', low), barBox)) return;
  const ceiling = zone.querySelector(TOP_SELECTOR)?.getBoundingClientRect().bottom ?? 0;
  // Sin sitio en ningún lado se queda abajo: es donde menos tapa.
  if (place('high', floor - barBox.top + BAR_ROOM_GAP_PX).top < ceiling) place('low', low);
}

export function useToastBarRoom(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    const stack = ref.current;
    const zone = stack?.closest<HTMLElement>('.kura-viewport-wrap');
    if (!active || !stack || !zone) return undefined;
    let frame = 0;
    const schedule = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        placeStackAroundBar(stack, zone);
      });
    };
    placeStackAroundBar(stack, zone);
    // La barra se mueve sin React (`style.transform` y `data-*`), y aparece o se va con la selección.
    const barMoves = typeof MutationObserver === 'undefined' ? null : new MutationObserver(schedule);
    let watched: Element | null = null;
    const watchBar = () => {
      const bar = zone.querySelector(BAR_SELECTOR);
      if (bar === watched) return;
      barMoves?.disconnect();
      watched = bar;
      if (bar) barMoves?.observe(bar, { attributes: true, attributeFilter: ['style', 'data-busy', 'data-offscreen', 'data-placed'] });
      schedule();
    };
    watchBar();
    const tree = typeof MutationObserver === 'undefined' ? null : new MutationObserver(watchBar);
    tree?.observe(zone, { childList: true, subtree: true });
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    resize?.observe(stack);
    resize?.observe(zone);
    // La entrada del aviso es animada: se vuelve a medir en su posición final.
    stack.addEventListener('animationend', schedule);
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      barMoves?.disconnect();
      tree?.disconnect();
      resize?.disconnect();
      stack.removeEventListener('animationend', schedule);
      delete stack.dataset.barRoom;
      stack.style.removeProperty('--kura-toast-bar-bottom');
    };
  }, [ref, active]);
}
