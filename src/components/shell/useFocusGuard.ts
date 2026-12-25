/**
 * @file src/components/shell/useFocusGuard.ts
 * @description Guarda única del foco (se monta una vez en la aplicación). Recuerda el control con foco y, si
 * desaparece o se apaga y nadie más lo toma tras una espera breve (`focusSettle.ts`), aplica la escalera de retorno desde su
 * contenedor; un clic en un área vacía no la dispara. También hace que el primer Tab, sin foco en ningún sitio, llegue
 * a los enlaces de salto, y sabe qué control abrió un diálogo aunque el menú de donde salió ya no exista.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect } from 'react';
import { findTopModal } from '../useTopModal';
import { retryFocus } from './focusRetry';
import { focusLadder, isUsable } from './focusReturn';
import { focusWithRing } from './focusRing';
import { afterFocusSettles } from './focusSettle';

/** Atributos con que el visor oculta la barra flotante sin desmontarla (`floatingBar.css`). */
const HIDING_DATA = ['data-placed', 'data-busy', 'data-offscreen'];
const COMPOSITES = '[role="listbox"][tabindex], [role="tree"][tabindex], [role="grid"][tabindex]';

interface Tracked {
  el: HTMLElement;
  /** Lista o árbol donde estaba (sobrevive a sus filas). */
  containers: Array<HTMLElement | null>;
  /** Era un ítem de menú: si desaparece, el foco vuelve a quien abrió el menú. */
  inMenu: boolean;
  /** Llegó a apagarse, a ocultarse o a salir del documento: el foco no lo dejó la persona. */
  dropped?: boolean;
}

/** Último control con foco fuera de menús y diálogos: es quien abrió lo que salga de un menú. */
let lastOutsideMenu: HTMLElement | null = null;

/** Quién abre `dialog` en este instante (el botón del menú, no el ítem que se desmonta). */
export function openerNow(dialog: Element | null): HTMLElement | null {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body && !dialog?.contains(active) && !active.closest('[role="menu"]')) return active;
  return lastOutsideMenu;
}

export function useFocusGuard(): void {
  useEffect(() => {
    let tracked: Tracked | null = null;
    /** Cancela la espera en curso, si la hay. */
    let pending: (() => void) | null = null;
    /** Hubo un clic y el foco no entró en nada: el navegador sigue el Tab desde ese punto. */
    let clickedEmpty = false;
    let stopReviving = () => {};

    const rescue = () => {
      pending = null;
      const lost = tracked;
      if (!lost) return;
      const active = document.activeElement;
      if (active && active !== document.body && active !== lost.el) return;
      if (isUsable(lost.el as Element)) {
        // Se apagó u ocultó un instante (cálculo corto, barra flotante que se recoloca) y el navegador soltó el foco: vuelve al mismo control.
        if (lost.dropped && active === document.body) focusWithRing(lost.el, { preventScroll: true });
        // Volvió sin perder el foco: la caída quedó atrás.
        else if (active === lost.el) lost.dropped = false;
        return;
      }
      tracked = null;
      const modal = findTopModal();
      let target: HTMLElement | null = modal;
      if (modal) {
        modal.tabIndex = -1;
        focusWithRing(modal, { preventScroll: true });
      } else target = focusLadder({ origin: lost.inMenu ? lastOutsideMenu : null, containers: lost.containers.filter((el) => el !== lost.el) });
      stopReviving();
      if (target && lost.el.isConnected) stopReviving = retryFocus(lost.el, target);
    };

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLElement) || el === document.body) return;
      clickedEmpty = false;
      tracked = { el, containers: [el.parentElement?.closest<HTMLElement>(COMPOSITES) ?? null], inMenu: el.closest('[role="menu"]') !== null };
      if (!el.closest('[role="menu"], dialog')) lastOutsideMenu = el;
    };
    // Un clic donde nada toma el foco es del usuario: no hay nada que rescatar después.
    const onPointerDown = (e: PointerEvent) => {
      if (tracked && e.target instanceof Node && tracked.el.contains(e.target)) return;
      tracked = null;
      // Un clic en un ítem de menú no borra a quien abrió el menú: es el origen del diálogo que salga de ahí.
      if (!(e.target instanceof Element && e.target.closest('[role="menu"]'))) lastOutsideMenu = null;
      clickedEmpty = true;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const active = document.activeElement;
      if (clickedEmpty || (active && active !== document.body) || findTopModal()) return;
      const first = document.querySelector<HTMLElement>('.kura-skip-link');
      if (!first) return;
      e.preventDefault();
      focusWithRing(first);
    };

    const observer = new MutationObserver(() => {
      if (!tracked) return;
      if (!isUsable(tracked.el as Element) && !tracked.dropped) {
        tracked.dropped = true;
        // Cualquier cambio de la página pudo abrir ya la espera: se cuenta entera desde la caída.
        pending?.();
        pending = null;
      }
      pending ??= afterFocusSettles(rescue);
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'class', 'style', 'inert', 'open', ...HIDING_DATA] });
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      observer.disconnect();
      pending?.();
      stopReviving();
      lastOutsideMenu = null;
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
