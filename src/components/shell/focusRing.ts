/**
 * @file src/components/shell/focusRing.ts
 * @description Foco movido por la aplicación (foco inicial, retorno, guarda): marca el control con
 * `data-kura-focus` para que el anillo se vea aunque el navegador no lo considere foco de teclado, y quita la
 * marca al salir de él.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Enfoca `el` marcándolo con `data-kura-focus` hasta que pierda el foco. */
export function focusWithRing(el: HTMLElement | null, options?: FocusOptions): void {
  if (!el) return;
  el.setAttribute('data-kura-focus', '');
  el.addEventListener('blur', () => el.removeAttribute('data-kura-focus'), { once: true });
  el.focus(options);
  if (el.ownerDocument.activeElement !== el) el.removeAttribute('data-kura-focus');
}
