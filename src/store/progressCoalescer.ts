/**
 * @file src/store/progressCoalescer.ts
 * @description Agrupa por cuadro los avisos de fase del motor antes de escribirlos en `busyProgress`: el primero
 * de una ráfaga pasa al tiro, los siguientes del mismo cuadro se juntan y al cuadro siguiente se escribe solo el
 * último (agrupar no pierde el final). A lo más una escritura por cuadro. Dividir con el corte recordado emite
 * todos sus `cut:n/N` en ~30 ms; escritos uno a uno, cada cambio de `busyProgress` era un render y la ráfaga
 * pasaba el límite de actualizaciones anidadas de React.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Programa `cb` para el próximo cuadro (o ~16 ms sin `requestAnimationFrame`, p. ej. en Node). */
export type FrameScheduler = (cb: () => void) => void;

export const nextFrameScheduler: FrameScheduler = (cb) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => cb());
  else setTimeout(cb, 16);
};

export interface PhaseCoalescer {
  /** Un aviso de fase del motor. */
  push: (phase: string) => void;
  /** Escribe ya el aviso pendiente (fin del trabajo: el último aviso no se pierde). */
  flush: () => void;
  /** Descarta el pendiente y deja de escribir (otra operación puede haber tomado la barra). */
  stop: () => void;
}

/** Agrupador de una tarea del motor; `write` recibe cada fase que debe llegar al estado. */
export function coalescePhases(write: (phase: string) => void, schedule: FrameScheduler = nextFrameScheduler): PhaseCoalescer {
  let pending: string | null = null;
  let waiting = false;
  let stopped = false;
  const onFrame = () => {
    waiting = false;
    if (stopped || pending === null) return;
    const phase = pending;
    pending = null;
    write(phase);
    // Lo escrito en este cuadro abre una ventana nueva: un aviso más en él espera al siguiente.
    waiting = true;
    schedule(onFrame);
  };
  return {
    push: (phase) => {
      if (stopped) return;
      if (waiting) {
        pending = phase;
        return;
      }
      write(phase);
      waiting = true;
      schedule(onFrame);
    },
    flush: () => {
      if (stopped || pending === null) return;
      const phase = pending;
      pending = null;
      write(phase);
    },
    stop: () => {
      stopped = true;
      pending = null;
    },
  };
}
