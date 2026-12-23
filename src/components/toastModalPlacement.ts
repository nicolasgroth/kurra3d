/**
 * @file src/components/toastModalPlacement.ts
 * @description Dónde va la pila de avisos con un diálogo modal abierto (`ToastStack`): en su lugar habitual si no pisa
 * al diálogo, justo debajo o encima de él si cabe, o, si no hay sitio, un error o una advertencia dentro del diálogo
 * sobre su pie, en el flujo (empuja el contenido), igual que uno con una acción vigente («Deshacer»); un informativo
 * sin acción espera detrás del velo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Holgura entre la pila y el diálogo (px). */
const GAP = 8;
/** Misma zona que `toastZone.css`: esquina inferior izquierda del visor, a 12 px del borde y 148 px del fondo. */
const ZONE_LEFT = 12;
const ZONE_BOTTOM = 148;
/** Debajo de este ancho de ventana los avisos van arriba (`toastNarrow.css`) y no se suben sobre el velo. */
const ZONE_MIN_WIDTH = 901;

/**
 * Dónde va la pila con un diálogo modal abierto. Se queda en su lugar habitual (esquina inferior izquierda del visor,
 * donde el usuario ya la busca y sin tapar la tira de placas ni el pie). Si ahí no pisa al diálogo, se pinta sobre el
 * velo para que un error que nace dentro del diálogo se lea y se pueda cerrar; si lo pisaría, sigue en la misma columna
 * justo debajo (o encima) del diálogo. Si tampoco cabe, un error o una advertencia se pinta dentro del diálogo sobre su
 * pie (se lee y no tapa sus botones), y lo mismo uno con una acción vigente, que si no quedaría fuera del alcance del
 * ratón; un informativo sin acción espera detrás del velo (ya está en el histórico y en los iconos de
 * la barra de estado) y reaparece al cerrar el diálogo. Los avisos largos salen resumidos, así que casi siempre caben.
 */
export interface ModalPlacement {
  above: boolean;
  left: number;
  bottom: number;
  maxWidth: number;
  /** El aviso va en el flujo del diálogo, en un bloque sobre su pie que empuja el contenido (sin solaparlo). */
  flow?: boolean;
}

export function placeWithModal(modal: HTMLElement, size: { width: number; height: number }, critical: boolean, actionable = false): ModalPlacement {
  const zone = document.querySelector('.kura-viewport-wrap');
  // Sin zona de avisos (pruebas) o en pantallas angostas, donde los avisos van arriba, se usa la esquina de la ventana.
  const z = zone && window.innerWidth >= ZONE_MIN_WIDTH ? zone.getBoundingClientRect() : null;
  const left = z ? z.left + ZONE_LEFT : ZONE_LEFT;
  const bottom = z ? window.innerHeight - z.bottom + ZONE_BOTTOM : 16;
  const maxWidth = Math.max(0, (z ? z.width : window.innerWidth) - 2 * ZONE_LEFT);
  const m = modal.getBoundingClientRect();
  const box = { left, right: left + Math.min(size.width, maxWidth, 480), bottom: window.innerHeight - bottom, top: window.innerHeight - bottom - size.height };
  const overlaps = box.left < m.right + GAP && box.right > m.left - GAP && box.top < m.bottom + GAP && box.bottom > m.top - GAP;
  if (!overlaps) return { above: true, left, bottom, maxWidth };
  // El lugar habitual cae sobre el diálogo: sigue en la misma columna pero justo debajo (o encima) de él, si cabe.
  if (m.bottom + GAP + size.height + GAP <= window.innerHeight) return { above: true, left, bottom: window.innerHeight - (m.bottom + GAP + size.height), maxWidth };
  if (m.top - GAP - size.height >= GAP) return { above: true, left, bottom: window.innerHeight - (m.top - GAP), maxWidth };
  // Sin sitio libre: un error o una advertencia va DENTRO del diálogo, en un bloque en el flujo justo sobre su pie: el contenido
  // se desplaza y ni el aviso ni sus botones tapan nada. Un informativo espera detrás del velo.
  const footer = modal.querySelector<HTMLElement>('.kura-dialog-footer');
  // Un diálogo sin pie también tiene hueco (`NativeModal`): una acción vigente entra ahí, sin pisar contenido.
  const slot = modal.querySelector<HTMLElement>('[data-toast-slot]');
  if ((critical && footer) || (actionable && !critical && slot)) {
    return { above: true, left: m.left, bottom: 0, maxWidth: Math.max(0, m.width - 32), flow: true };
  }
  // Un diálogo sin pie: el error o la advertencia baja al borde inferior, sobre el velo (uno que no se puede leer ni
  // cerrar es peor que uno que pisa una esquina del diálogo).
  return critical ? { above: true, left, bottom: GAP, maxWidth } : { above: false, left, bottom, maxWidth };
}
