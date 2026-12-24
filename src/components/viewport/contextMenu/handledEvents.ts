/**
 * @file src/components/viewport/contextMenu/handledEvents.ts
 * @description Registro de los eventos `contextmenu` que ya atendió un objeto de la escena. El menú del fondo
 * no puede usar `defaultPrevented`: los controles de órbita llaman a `preventDefault` en todo clic derecho
 * sobre el lienzo, así que el menú del fondo nunca se abría. También marca los que llegan al soltar un arrastre con el
 * botón derecho (que desplaza la vista): esos no abren ningún menú, ni el de la pieza ni el del fondo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

const handled = new WeakSet<Event>();

/** Marca el evento como atendido por un objeto (el menú del fondo no debe abrirse). */
export function markContextMenuHandled(event: Event): void {
  handled.add(event);
}

/** Indica si un objeto ya atendió este evento. */
export function isContextMenuHandled(event: Event): boolean {
  return handled.has(event);
}

const afterDrag = new WeakSet<Event>();

/** Marca el evento como el final de un arrastre con el botón derecho. */
export function markContextMenuAfterDrag(event: Event): void {
  afterDrag.add(event);
}

/** Indica si el evento llegó al soltar un arrastre: nadie debe abrir un menú por él. */
export function isContextMenuAfterDrag(event: Event): boolean {
  return afterDrag.has(event);
}

/** Atiende el clic derecho sobre una pieza y dice si debe abrir su menú: no lo abre el que llega al soltar un arrastre. */
export function takeMeshContextMenu(e: { stopPropagation(): void; nativeEvent: Event }): boolean {
  e.stopPropagation();
  e.nativeEvent.preventDefault();
  markContextMenuHandled(e.nativeEvent);
  return !isContextMenuAfterDrag(e.nativeEvent);
}
