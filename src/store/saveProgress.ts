/**
 * @file src/store/saveProgress.ts
 * @description Avance del guardado de proyecto en `busyProgress` (la barra de operación del visor): fase
 * `save:prepare` (sin porcentaje) mientras se arma el documento, `save:encode:N` / `save:compress:N` con el porcentaje
 * que informa el Worker del códec (a lo más uno cada 100 ms dentro de una fase, sin ráfagas) y `save:write` mientras se
 * escribe el archivo. No toma `busyOperation` (guardar no bloquea más que hoy) y solo retira su propio avance. Con
 * `cancellable`, Cancelar vale al preparar, codificar y comprimir; al escribir queda apagado con su motivo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { WRITE_BLOCKED_REASON } from './exportTracking';
import type { BusyProgress, KuraStoreState } from './storeTypes';

/** Nombre de la operación en la barra (`progress.op.project_save`). */
export const SAVE_OPERATION = 'project_save';
/** Mínimo entre dos avances de una misma fase en la barra (ms). */
export const SAVE_PROGRESS_MIN_MS = 100;

type Get = () => Pick<KuraStoreState, 'busyProgress'>;
type Set = (patch: Pick<KuraStoreState, 'busyProgress'>) => void;

export interface SaveProgressTracker {
  /** Se está armando el documento (antes del Worker): «Preparando el proyecto», sin porcentaje. */
  preparing: () => void;
  /** Avance del Worker: porcentaje total (0–100) y fase. */
  update: (percent: number, phase: 'encode' | 'compress') => void;
  /** El archivo ya está codificado y se está escribiendo. */
  writing: () => void;
  /** Retira el avance (éxito, error o cancelación). */
  end: () => void;
}

/** Rastreador de un guardado. El avance empieza al preparar el documento, ya elegido el archivo (no al abrir el diálogo). */
export function trackSaveProgress(get: Get, set: Set, now: () => number = Date.now, cancellable = false): SaveProgressTracker {
  let own: BusyProgress | null = null;
  let shownAt = 0;
  const show = (phase: string, percent: number) => {
    const current = get().busyProgress;
    // Si otra operación tomó la barra, no se le pisa.
    if (current !== own) return;
    // Sin ráfagas: con el hilo ocupado (un modelo grande, sin GPU) los avisos del Worker llegan en tropel, y una ráfaga
    // de cambios de `busyProgress` hizo saltar «Maximum update depth» en Simplificar. Dentro de una misma fase se pinta
    // a lo más uno cada SAVE_PROGRESS_MIN_MS; el cambio de fase (preparar, codificar, comprimir, escribir) pasa siempre.
    const step = phase.replace(/:\d+$/, '');
    const at = now();
    if (own && (own.phase === phase || (own.phase?.replace(/:\d+$/, '') === step && at - shownAt < SAVE_PROGRESS_MIN_MS))) return;
    shownAt = at;
    const writing = phase === 'save:write';
    own = {
      name: SAVE_OPERATION, phase, startedAt: own?.startedAt ?? now(), cancellable: cancellable && !writing, done: percent, total: 100,
      ...(writing ? { cancelBlocked: WRITE_BLOCKED_REASON } : {}),
    };
    set({ busyProgress: own });
  };
  return {
    preparing: () => show('save:prepare', 0),
    update: (percent, phase) => show(`save:${phase}:${Math.round(percent)}`, percent),
    writing: () => { if (own) show('save:write', 100); },
    end: () => {
      if (own && get().busyProgress === own) set({ busyProgress: null });
      own = null;
    },
  };
}

/** Cede el hilo hasta el próximo cuadro (y una tarea después), para que la interfaz pinte entre pasos. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(resolve, 0));
    else setTimeout(resolve, 0);
  });
}

/**
 * Fase de guardado (`save:compress:64` → compress, 64; `save:prepare` → prepare, sin porcentaje: la barra queda
 * indeterminada), o null si la fase no es de guardado.
 */
export function parseSavePhase(
  phase: string | null | undefined,
): { step: 'prepare'; percent: null } | { step: 'encode' | 'compress' | 'write'; percent: number } | null {
  if (phase === 'save:prepare') return { step: 'prepare', percent: null };
  if (phase === 'save:write') return { step: 'write', percent: 100 };
  const match = /^save:(encode|compress):(\d{1,3})$/.exec(phase ?? '');
  if (!match) return null;
  return { step: match[1] as 'encode' | 'compress', percent: Math.min(100, Number(match[2])) };
}
