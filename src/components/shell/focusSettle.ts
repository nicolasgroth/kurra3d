/**
 * @file src/components/shell/focusSettle.ts
 * @description Espera de la guarda del foco (`useFocusGuard`) antes de rescatarlo: da tiempo a quien cerró o aplicó
 * para devolverlo donde corresponde. Quien cierra un aviso o un panel lo devuelve en el cuadro de dibujo siguiente
 * (`restoreFocusAfter`, `usePanelFocusReturn`), así que contar solo milisegundos fallaba con el dibujo lento: la guarda
 * llegaba antes y dejaba el foco en el título del panel. Por eso se cumplen las dos cosas, el tiempo y los cuadros.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Tiempo mínimo de espera (ms). */
export const SETTLE_MS = 80;
/** Cuadros que un panel que se cierra espera a que su botón de origen se vuelva a montar o encender (`usePanelFocus`). */
export const RETURN_TRIES = 3;
/** Cuadros mínimos de espera: uno más que esos. */
export const SETTLE_FRAMES = RETURN_TRIES + 1;

/** Llama a `run` cuando pasaron `SETTLE_MS` y `SETTLE_FRAMES` cuadros; devuelve cómo cancelarlo. */
export function afterFocusSettles(run: () => void): () => void {
  let elapsed = false;
  let framesLeft = SETTLE_FRAMES;
  const finish = () => {
    if (elapsed && framesLeft === 0) run();
  };
  const timer = window.setTimeout(() => {
    elapsed = true;
    finish();
  }, SETTLE_MS);
  const tick = () => {
    framesLeft -= 1;
    if (framesLeft > 0) frame = requestAnimationFrame(tick);
    else finish();
  };
  let frame = requestAnimationFrame(tick);
  return () => {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}
