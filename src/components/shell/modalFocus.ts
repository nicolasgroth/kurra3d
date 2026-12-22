/**
 * @file src/components/shell/modalFocus.ts
 * @description Foco de los diálogos modales, común a `NativeModal` y la paleta de comandos: Tab y Mayús+Tab dan la
 * vuelta dentro del diálogo de más arriba, el origen se recuerda al abrir y se recupera al cerrar, y el foco
 * inicial puede esperar a un control que llega tarde (si el usuario no se ha movido antes).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { findTopModal, markModalOpened } from '../useTopModal';
import { focusWithRing } from './focusRing';
import { focusIsLost, focusLadder, isUsable } from './focusReturn';
import { openerNow } from './useFocusGuard';

const CANDIDATES =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, [tabindex], [contenteditable]:not([contenteditable="false"]), audio[controls], video[controls]';

function isTabbable(el: HTMLElement): boolean {
  if (el.tabIndex < 0 || !isUsable(el)) return false;
  const closed = el.closest('details:not([open])');
  return !closed || (el.tagName === 'SUMMARY' && el.parentElement === closed);
}

const isRadio = (el: Element | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'radio' && el.name !== '';
const sameGroup = (a: Element, b: Element | null) => isRadio(a) && isRadio(b) && a.name === b.name && a.form === b.form;

/** Un cuerpo con desplazamiento y sin controles dentro es un tope propio en el navegador. */
const isScroller = (el: HTMLElement) =>
  el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY) && !el.querySelector(CANDIDATES);

/** Paradas de Tab de `root` en orden del documento: un solo tope por grupo de radio (el marcado o, según el sentido, el extremo). */
export function tabStops(root: HTMLElement, backwards = false): HTMLElement[] {
  const all = Array.from(root.querySelectorAll<HTMLElement>('*')).filter(
    (el) => (el.matches(CANDIDATES) && isTabbable(el)) || isScroller(el),
  );
  return all.filter((el) => {
    if (!isRadio(el)) return true;
    const group = all.filter((other) => sameGroup(el, other));
    const checked = group.find((other) => (other as HTMLInputElement).checked);
    return el === (checked ?? group[backwards ? group.length - 1 : 0]);
  });
}

/** A dónde debe ir Tab dentro del diálogo; `null` si el navegador ya lo resuelve solo. */
export function wrapTarget(dialog: HTMLElement, active: Element | null, backwards: boolean): HTMLElement | null {
  const stops = tabStops(dialog, backwards);
  if (stops.length === 0) return dialog;
  const edge = backwards ? stops[stops.length - 1] : stops[0];
  if (!active || active === dialog || !dialog.contains(active)) return edge;
  const after = stops.filter(
    (el) => el !== active && !sameGroup(el, active) && active.compareDocumentPosition(el) & (backwards ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING),
  );
  if (after.length === 0) return edge;
  const isStop = stops.some((el) => el === active || sameGroup(el, active));
  if (isStop) return null;
  return backwards ? after[after.length - 1] : after[0];
}

/** Abre un `<dialog>` como modal y anota el orden de apertura (quién está más arriba). */
export function showModalTracked(dialog: HTMLDialogElement): void {
  markModalOpened(dialog);
  dialog.showModal();
}

/** `true` mientras el usuario no haya pulsado tecla ni ratón desde que se creó; `stop()` deja de escuchar. */
export function watchUserMoved(): { moved: () => boolean; stop: () => void } {
  let moved = false;
  const mark = () => {
    moved = true;
  };
  document.addEventListener('keydown', mark, true);
  document.addEventListener('pointerdown', mark, true);
  return {
    moved: () => moved,
    stop: () => {
      document.removeEventListener('keydown', mark, true);
      document.removeEventListener('pointerdown', mark, true);
    },
  };
}

/** Enter sobre un radio no envía el formulario: aplicar o exportar es cosa del botón (o del campo de texto). */
export function blockEnterOnRadio(e: { key: string; target: EventTarget; preventDefault: () => void }): void {
  if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type === 'radio') e.preventDefault();
}

/** Foco inicial de un diálogo abierto: entra al selector en cuanto exista, salvo que el usuario ya se haya movido. */
function useModalInitialFocus(ref: RefObject<HTMLDialogElement | null>, open: boolean, selector?: string) {
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !selector || !dialog) return;
    const user = watchUserMoved();
    let frame = 0;
    let observer: MutationObserver | undefined;
    const stop = () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      user.stop();
    };
    const attempt = () => {
      const target = dialog.querySelector<HTMLElement>(selector);
      if (user.moved()) stop();
      else if (dialog.open && isUsable(target)) {
        focusWithRing(target, { preventScroll: false });
        stop();
      }
    };
    // Un cuadro: el contenido que el diálogo prepara al abrirse (formato recordado) ya está puesto.
    frame = requestAnimationFrame(() => {
      observer = new MutationObserver(attempt);
      observer.observe(dialog, { subtree: true, childList: true, attributes: true });
      attempt();
    });
    return stop;
  }, [ref, open, selector]);
}

/**
 * Foco completo de un `<dialog>` modal. Devuelve `restore()`, que se llama en su evento `close` (antes de avisar a
 * quien lo abrió) y devuelve el foco a quien lo abrió o al siguiente destino de la escalera.
 */
export function useModalFocus(ref: RefObject<HTMLDialogElement | null>, open: boolean, initialFocus?: string): { remember: () => void; restore: () => void } {
  const origin = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const dialog = ref.current;
      if (e.key !== 'Tab' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !dialog?.open || findTopModal() !== dialog) return;
      const target = wrapTarget(dialog, document.activeElement, e.shiftKey);
      if (!target) return;
      e.preventDefault();
      focusWithRing(target);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [ref, open]);

  useModalInitialFocus(ref, open, initialFocus);

  const remember = useCallback(() => {
    origin.current = openerNow(ref.current);
  }, [ref]);
  const restore = useCallback(() => {
    const dialog = ref.current;
    // El navegador puede haberlo devuelto ya, o algo más tomó el foco: entonces no se toca.
    const stillInside = Boolean(dialog && !dialog.open && dialog.contains(document.activeElement));
    const top = findTopModal();
    const back = origin.current;
    if (top && !(back && top.contains(back))) return;
    if (focusIsLost() || stillInside) focusLadder({ origin: back });
  }, [ref]);

  return { remember, restore };
}
