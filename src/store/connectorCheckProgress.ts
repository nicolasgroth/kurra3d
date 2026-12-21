/**
 * @file src/store/connectorCheckProgress.ts
 * @description Cuadro de avance para la comprobación de conectores del corte por plano (`suggestCutConnectors`,
 * `checkCutConnectorFit`, `cutConnectorCenters`): cálculos de Manifold que corren de golpe en el hilo de la interfaz y
 * lo bloquean varios segundos con piezas grandes. Antes de empezar cede un cuadro para que el aviso se pinte y lo
 * marca para verse de inmediato (`showImmediately`) cuando el cálculo va a ser largo: durante el bloqueo no corre ningún
 * reloj ni se repinta nada, así que esperar a los 400 ms de siempre equivaldría a no mostrarlo nunca. «Va a ser largo»
 * se decide con lo medido en la comprobación anterior (o, la primera vez, con el tamaño de la malla), no con un tiempo
 * inventado. No se puede interrumpir a medias: Cancelar queda apagado con su motivo. Varias comprobaciones seguidas
 * comparten un solo cuadro (un reloj, una fase) en vez de parpadear una por cada una.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { BackgroundTrack } from './backgroundProgress';

export const CONNECTOR_CHECK_OPERATION = 'connector_check';
export const CONNECTOR_CHECK_PHASE = 'connectors:check';
export const CONNECTOR_CHECK_BLOCKED = 'progress.blocked.connectors';

/** Comprobación anterior que ya tardó esto o más: la siguiente se anuncia al instante. */
export const LONG_CHECK_MS = 400;
/** Sin medida previa, una malla de este tamaño o más se da por larga. */
export const LONG_CHECK_TRIANGLES = 50_000;

type Track = (name: string, cancel: () => void, options?: { showImmediately?: boolean }) => BackgroundTrack;

/** Cede el hilo hasta que el navegador pinta un cuadro (con tope, por si la pestaña está oculta y no pinta). */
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

export function createConnectorCheckRunner(track: Track, now: () => number = Date.now, paint: () => Promise<void> = waitForPaint) {
  let shown: BackgroundTrack | null = null;
  let running = 0;
  let lastMs: number | null = null;

  return async function run<T>(triangles: number, fn: () => Promise<T>): Promise<T> {
    const long = lastMs !== null ? lastMs >= LONG_CHECK_MS : triangles >= LONG_CHECK_TRIANGLES;
    if (running === 0) {
      shown = track(CONNECTOR_CHECK_OPERATION, () => undefined, { showImmediately: long });
      shown.phase(CONNECTOR_CHECK_PHASE);
      shown.block(CONNECTOR_CHECK_BLOCKED);
    }
    running += 1;
    try {
      if (long) await paint();
      const startedAt = now();
      try {
        return await fn();
      } finally {
        lastMs = now() - startedAt;
      }
    } finally {
      running -= 1;
      if (running === 0) {
        shown?.end();
        shown = null;
      }
    }
  };
}
