/**
 * @file src/utils/pointerRelease.ts
 * @description Espera a que se suelte el botón del puntero antes de abrir un diálogo modal desde un `pointerdown` (pintar,
 * tallar): abierto con el botón apretado, el diálogo recibiría el `pointerup` sobre su fondo y se cerraría solo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Se cumple al soltar el puntero, con un tope por si ya estaba suelto. Sin ventana (pruebas) se cumple al instante. */
export function afterPointerRelease(timeoutMs = 1500): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener('pointerup', done, true);
      window.removeEventListener('pointercancel', done, true);
      clearTimeout(timer);
      setTimeout(resolve, 60);
    };
    const timer = setTimeout(done, timeoutMs);
    window.addEventListener('pointerup', done, true);
    window.addEventListener('pointercancel', done, true);
  });
}
