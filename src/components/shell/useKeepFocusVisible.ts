/**
 * @file src/components/shell/useKeepFocusVisible.ts
 * @description Mantiene a la vista el control con foco de un cuerpo que se desplaza cuando cambia su disposición: llega
 * un resultado que agranda el contenido, crece el pie o se achica la ventana. El navegador solo desplaza al mover el
 * foco, y solo hasta la casilla y no hasta su texto, así que sin esto el campo quedaba bajo el pie. Si la persona
 * desplazó el cuerpo y dejó el control atrás a propósito, no se lo trae de vuelta. Lo usan los paneles de operación y
 * los de acción del inspector.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect, type RefObject } from 'react';

/** Aire entre el control y el borde del cuerpo: deja ver el contorno de foco. */
const MARGIN_PX = 8;
/** Lo que puede faltar para darlo por visible: al enfocar, el navegador lo deja al ras y con decimales fuera. */
const SLACK_PX = 1;

interface Span {
  top: number;
  bottom: number;
}

/** Cuánto desplazar `view` para que `box` se vea entero (0 si ya se ve); si no cabe, manda su borde superior. */
export function scrollToShow(view: Span, box: Span, margin = MARGIN_PX): number {
  const above = box.top - margin - view.top;
  if (above < 0) return above;
  const below = box.bottom + margin - view.bottom;
  return below > 0 ? Math.min(below, above) : 0;
}

/** Lo que debe verse: el control o, si va dentro de su etiqueta (casillas y opciones con ayuda), la etiqueta entera. */
const boxOf = (el: Element): DOMRect => (el.closest('label') ?? el).getBoundingClientRect();

/** `rootRef` contiene el cuerpo que se desplaza (`bodySelector`); `key` cambia cuando se monta otro cuerpo. */
export function useKeepFocusVisible(rootRef: RefObject<HTMLElement | null>, bodySelector: string, active = true, key?: unknown): void {
  useEffect(() => {
    const body = active ? rootRef.current?.querySelector<HTMLElement>(bodySelector) : null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    /** El control con foco estaba a la vista antes del cambio: hay que seguirlo. */
    let following = body.contains(document.activeElement);
    let layout = '';
    /** El botón del ratón (o el dedo) está apretado: mover el contenido ahora perdería el clic. */
    let pressing = false;
    const layoutNow = () => `${body.clientHeight}|${body.scrollHeight}`;
    const focused = () => (body.contains(document.activeElement) && document.activeElement !== body ? document.activeElement : null);

    const keep = () => {
      layout = layoutNow();
      const el = focused();
      if (!el || !following) return;
      const delta = scrollToShow(body.getBoundingClientRect(), boxOf(el));
      if (delta !== 0) body.scrollTop += delta;
    };
    const onFocusIn = () => {
      following = true;
      // Al llegar con el teclado, el navegador muestra la casilla y deja cortada su etiqueta.
      if (!pressing) keep();
    };
    // Con la disposición intacta quien desplaza es la persona (o el navegador al mover el foco): se anota si lo dejó atrás.
    const onScroll = () => {
      const el = focused();
      if (!el || layoutNow() !== layout) return;
      const [view, box] = [body.getBoundingClientRect(), el.getBoundingClientRect()];
      // Uno más alto que el cuerpo nunca se ve entero: basta con que su comienzo esté a la vista.
      following = scrollToShow(view, box.bottom - box.top > view.bottom - view.top ? { top: box.top, bottom: box.top } : box, -SLACK_PX) === 0;
    };

    const onPress = () => {
      pressing = true;
    };
    const onRelease = () => {
      pressing = false;
    };

    const sizes = new ResizeObserver(keep);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(body);
      for (const child of body.children) sizes.observe(child);
    };
    // El contenido crece dentro de un cuerpo de alto fijo: se miran sus hijos, y también los que se agregan.
    const children = new MutationObserver(watch);
    watch();
    children.observe(body, { childList: true });
    body.addEventListener('pointerdown', onPress, true);
    window.addEventListener('pointerup', onRelease, true);
    window.addEventListener('pointercancel', onRelease, true);
    body.addEventListener('focusin', onFocusIn);
    body.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sizes.disconnect();
      children.disconnect();
      body.removeEventListener('pointerdown', onPress, true);
      window.removeEventListener('pointerup', onRelease, true);
      window.removeEventListener('pointercancel', onRelease, true);
      body.removeEventListener('focusin', onFocusIn);
      body.removeEventListener('scroll', onScroll);
    };
  }, [active, bodySelector, key, rootRef]);
}
