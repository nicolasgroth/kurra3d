/**
 * @file src/utils/waitForPaint.ts
 * @description Cede el hilo hasta que el navegador pinta un cuadro, con tope por si la pestaña está oculta y no pinta.
 * Sirve para que un cierre de diálogo o un cuadro de avance se vean antes de un cálculo que bloquea el hilo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    setTimeout(finish, 60);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(finish, 0));
  });
}
