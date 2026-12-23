/**
 * @file src/components/shell/focusRing.ts
 * @description Foco movido por la aplicación con anillo visible: si el navegador no lo considera de teclado (abrir con
 * ratón, Alt+.), `:focus-visible` no aplica; este ayudante marca el control con `data-kura-focus` hasta que pierde el
 * foco y la hoja común (`styles/focusRing.css`) dibuja el mismo anillo.
 * Úsalo siempre que la aplicación lleve el foco a otra superficie (abrir, cerrar, aplicar). Excepción: los menús
 * contextuales (`MenuKit`, `useObjectContextMenu`) y las flechas dentro de un grupo usan `focus()`; con ratón el ítem
 * ya se resalta y con teclado `:focus-visible` dibuja el anillo solo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

const MARK = 'data-kura-focus';

/** Referencia única: `addEventListener` no la repite aunque el mismo control se enfoque varias veces. */
function dropMark(e: Event): void {
  (e.currentTarget as HTMLElement).removeAttribute(MARK);
}

export function focusWithRing(el: HTMLElement | null, options?: FocusOptions): void {
  if (!el) return;
  el.setAttribute(MARK, '');
  el.addEventListener('blur', dropMark, { once: true });
  el.focus(options);
  // Un control apagado u oculto no recibe el foco: no debe quedar marcado.
  if (el.ownerDocument.activeElement !== el) el.removeAttribute(MARK);
}
