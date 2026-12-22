/**
 * @file src/store/backgroundProgress.ts
 * @description Avance de los análisis que no bloquean la escena (Comprobar encaje, Orientar, Ajustar a la impresora,
 * Exportar, Abrir) en `backgroundProgress`, para que el cuadro común los muestre con su nombre, fase, tiempo y Cancelar
 * sin tomar `busyOperation` ni bloquear el historial. Hay a lo más uno a la vista: uno nuevo reemplaza al anterior, y
 * cada rastreador solo escribe y retira su propio avance. Cancelar llama a la cancelación del dueño (la misma de su
 * panel), que termina el Worker o descarta el resultado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { progressPatchForPhase } from './progressPhase';
import type { BusyProgress, KuraStoreState } from './storeTypes';

type Get = () => Pick<KuraStoreState, 'backgroundProgress'>;
type Set = (patch: Pick<KuraStoreState, 'backgroundProgress'>) => void;

export interface BackgroundTrack {
  /** Fase nueva (con su avance; ver `progressPatchForPhase`). */
  phase: (phase: string | null) => void;
  /** Apaga Cancelar con el motivo (clave i18n) mientras dura el tramo; `null` lo vuelve a encender. */
  block: (reason: string | null) => void;
  /** Retira el avance (éxito, error o cancelación). Idempotente. */
  end: () => void;
}

export interface BackgroundProgress {
  /** Empieza a mostrar un análisis. `cancel` es la cancelación de su dueño. */
  track: (name: string, cancel: () => void, options?: { showImmediately?: boolean }) => BackgroundTrack;
  /** Cancela el análisis a la vista; false si no hay ninguno o su tramo no se puede interrumpir. */
  cancel: () => boolean;
}

export function createBackgroundProgress(get: Get, set: Set, now: () => number = Date.now): BackgroundProgress {
  let active: { progress: BusyProgress; cancel: () => void; end: () => void } | null = null;

  const track = (name: string, cancel: () => void, options: { showImmediately?: boolean } = {}): BackgroundTrack => {
    const entry = { progress: { name, phase: null, startedAt: now(), cancellable: true, ...(options.showImmediately ? { showImmediately: true } : {}) } as BusyProgress, cancel, end: () => {} };
    const write = (patch: Partial<BusyProgress>) => {
      if (active !== entry || get().backgroundProgress !== entry.progress) return;
      entry.progress = { ...entry.progress, ...patch };
      set({ backgroundProgress: entry.progress });
    };
    entry.end = () => {
      if (active !== entry) return;
      active = null;
      if (get().backgroundProgress === entry.progress) set({ backgroundProgress: null });
    };
    active = entry;
    set({ backgroundProgress: entry.progress });
    return {
      phase: (phase) => {
        if (active === entry && entry.progress.phase !== phase) write(progressPatchForPhase(entry.progress, phase));
      },
      block: (reason) => write(reason ? { cancellable: false, cancelBlocked: reason } : { cancellable: true, cancelBlocked: undefined }),
      end: () => entry.end(),
    };
  };

  return {
    track,
    cancel: () => {
      const entry = active;
      if (!entry || !entry.progress.cancellable) return false;
      entry.end();
      entry.cancel();
      return true;
    },
  };
}
