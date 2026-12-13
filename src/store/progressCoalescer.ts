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

/**
 * Programa `cb` para el próximo cuadro (o ~16 ms sin `requestAnimationFrame`, p. ej. en Node) y devuelve con qué
 * cancelarlo.
 */
export type FrameScheduler = (cb: () => void) => () => void;

export const nextFrameScheduler: FrameScheduler = (cb) => {
  if (typeof requestAnimationFrame === 'function') {
    const id = requestAnimationFrame(() => cb());
    return () => cancelAnimationFrame(id);
  }
  const id = setTimeout(cb, 16);
  return () => clearTimeout(id);
};

let defaultScheduler: FrameScheduler = nextFrameScheduler;

/** Sustituye el programador de cuadros por omisión (pruebas: cuadros a mano). `null` vuelve al real. */
export function setPhaseFrameScheduler(scheduler: FrameScheduler | null): void {
  defaultScheduler = scheduler ?? nextFrameScheduler;
}

// Conviven otros limitadores de avance, cada uno en su origen: `saveProgress.ts` (Guardar escribe `busyProgress`
// sin pasar por el motor: a lo más uno cada 100 ms por fase) y `simplifyCandidates.ts` (en el motor, antes de cruzar
// al hilo principal: no manda mensajes de más). Este agrupa lo que sí cruza por `runEngine` y `startEngineJob`
// (`storeContext.ts`), sin perder el último aviso. Pendiente: el avance por piezas de la importación
// (`ioSlice.ts`, `onBuildProgress`) escribe directo, una vez por pieza.

export interface PhaseCoalescer {
  /** Un aviso de fase del motor. */
  push: (phase: string) => void;
  /** Escribe ya el aviso pendiente (fin del trabajo: el último aviso no se pierde). */
  flush: () => void;
  /** Descarta el pendiente, cancela el cuadro programado y deja de escribir. */
  stop: () => void;
}

/** Agrupador de una tarea del motor; `write` recibe cada fase que debe llegar al estado. */
export function coalescePhases(write: (phase: string) => void, schedule: FrameScheduler = defaultScheduler): PhaseCoalescer {
  let pending: string | null = null;
  let cancelFrame: (() => void) | null = null;
  let stopped = false;
  const onFrame = () => {
    cancelFrame = null;
    if (stopped || pending === null) return;
    const phase = pending;
    pending = null;
    write(phase);
    // Lo escrito en este cuadro abre una ventana nueva: un aviso más en él espera al siguiente.
    cancelFrame = schedule(onFrame);
  };
  return {
    push: (phase) => {
      if (stopped) return;
      if (cancelFrame) {
        pending = phase;
        return;
      }
      write(phase);
      cancelFrame = schedule(onFrame);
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
      cancelFrame?.();
      cancelFrame = null;
    },
  };
}
