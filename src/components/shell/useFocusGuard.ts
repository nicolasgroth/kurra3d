/**
 * @file src/components/shell/useFocusGuard.ts
 * @description Guarda única del foco (se monta una vez en la aplicación). Recuerda el control con foco y, si
 * desaparece o se apaga y nadie más lo toma tras una espera breve, aplica la escalera de retorno desde su
 * contenedor; un clic en un área vacía no la dispara. También hace que el primer Tab, sin foco en ningún sitio, llegue
 * a los enlaces de salto, y sabe qué control abrió un diálogo aunque el menú de donde salió ya no exista.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect } from 'react';
import { findTopModal } from '../useTopModal';
import { focusWithRing } from './focusRing';
import { focusLadder, isUsable } from './focusReturn';

/** Espera antes de actuar: deja que quien cerró o aplicó ponga el foco donde quiera. */
const SETTLE_MS = 80;
/** Cuánto se espera a que el control apagado por el cálculo vuelva a encenderse. */
const REVIVE_MS = 2000;
const COMPOSITES = '[role="listbox"][tabindex], [role="tree"][tabindex], [role="grid"][tabindex]';

interface Tracked {
  el: HTMLElement;
  /** Lista o árbol donde estaba (sobrevive a sus filas). */
  containers: Array<HTMLElement | null>;
  /** Llegó a apagarse o a salir del documento: el foco no lo dejó la persona. */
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

/** Vuelve al mismo control cuando se enciende, mientras el foco siga en el respaldo. */
function revive(el: HTMLElement, fallback: HTMLElement): () => void {
  const until = performance.now() + REVIVE_MS;
  const timer = window.setInterval(() => {
    const active = document.activeElement;
    if (!el.isConnected || performance.now() > until || (active !== fallback && active !== document.body)) window.clearInterval(timer);
    else if (isUsable(el)) {
      window.clearInterval(timer);
      focusWithRing(el, { preventScroll: true });
    }
  }, 100);
  return () => window.clearInterval(timer);
}

export function useFocusGuard(): void {
  useEffect(() => {
    let tracked: Tracked | null = null;
    let pending = 0;
    /** Hubo un clic y el foco no entró en nada: el navegador sigue el Tab desde ese punto. */
    let clickedEmpty = false;
    let stopReviving = () => {};

    const rescue = () => {
      pending = 0;
      const lost = tracked;
      if (!lost) return;
      const active = document.activeElement;
      if (active && active !== document.body && active !== lost.el) return;
      if (isUsable(lost.el as Element)) {
        // Se apagó un instante (cálculo corto) y el navegador soltó el foco: vuelve al mismo control.
        if (lost.dropped && active === document.body) focusWithRing(lost.el, { preventScroll: true });
        return;
      }
      tracked = null;
      const modal = findTopModal();
      let target: HTMLElement | null = modal;
      if (modal) {
        modal.tabIndex = -1;
        focusWithRing(modal, { preventScroll: true });
      } else target = focusLadder({ containers: lost.containers.filter((el) => el !== lost.el) });
      stopReviving();
      if (target && lost.el.isConnected) stopReviving = revive(lost.el, target);
    };

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLElement) || el === document.body) return;
      clickedEmpty = false;
      tracked = { el, containers: [el.parentElement?.closest<HTMLElement>(COMPOSITES) ?? null] };
      if (!el.closest('[role="menu"], dialog')) lastOutsideMenu = el;
    };
    // Un clic donde nada toma el foco es del usuario: no hay nada que rescatar después.
    const onPointerDown = (e: PointerEvent) => {
      if (tracked && e.target instanceof Node && tracked.el.contains(e.target)) return;
      tracked = null;
      lastOutsideMenu = null;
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
      if (!tracked.el.isConnected || tracked.el.matches(':disabled')) tracked.dropped = true;
      if (!pending) pending = window.setTimeout(rescue, SETTLE_MS);
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'class', 'style', 'inert', 'open'] });
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      observer.disconnect();
      window.clearTimeout(pending);
      stopReviving();
      lastOutsideMenu = null;
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
