/**
 * @file src/store/exportTracking.ts
 * @description Exportar en el cuadro común (`backgroundProgress`, operación `export`): mientras el Worker del motor
 * genera los archivos se ve la fase y Cancelar termina la tarea (y las que siguieran, en un ZIP por piezas o placas);
 * al escribir el archivo Cancelar queda apagado con su motivo, porque cortar a medias dejaría un archivo roto.
 * Exportar no toma `busyOperation`: no bloquea la escena ni el historial, igual que antes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { EngineCancelledError, type EngineJob } from '../core/operations/engineClient';
import type { EngineTaskArgs, EngineTaskResult } from '../core/operations/engineTasks';
import type { BackgroundTrack } from './backgroundProgress';

/** Clave i18n del motivo de Cancelar apagado mientras se escribe un archivo. */
export const WRITE_BLOCKED_REASON = 'progress.blocked.write';

type StartJob = (args: EngineTaskArgs<'export'>) => EngineJob<EngineTaskResult<'export'>>;
type Track = (name: string, cancel: () => void) => BackgroundTrack;

export interface ExportTracking {
  /** Corre una exportación completa a la vista del cuadro. */
  run: <T>(fn: () => Promise<T>) => Promise<T>;
  /** Genera archivos en el Worker como tarea cancelable de la exportación en curso. */
  exportFiles: (args: EngineTaskArgs<'export'>) => Promise<EngineTaskResult<'export'>>;
  /** Empieza la escritura: Cancelar se apaga hasta el siguiente archivo generado. */
  writing: () => void;
}

export function createExportTracking(startJob: StartJob, track: Track): ExportTracking {
  let current: { shown: BackgroundTrack; jobs: Set<EngineJob<unknown>>; cancelled: boolean } | null = null;

  return {
    run: async (fn) => {
      const own = { shown: null as unknown as BackgroundTrack, jobs: new Set<EngineJob<unknown>>(), cancelled: false };
      own.shown = track('export', () => {
        own.cancelled = true;
        own.jobs.forEach((job) => job.cancel('hard'));
      });
      current = own;
      try {
        return await fn();
      } finally {
        own.shown.end();
        if (current === own) current = null;
      }
    },
    exportFiles: (args) => {
      const own = current;
      if (own?.cancelled) return Promise.reject(new EngineCancelledError());
      const job = startJob(args);
      if (!own) return job.promise;
      // Fases propias (generar, escribir): las del Worker (`init`, `compute`) no dicen más que «generando».
      own.shown.phase('export:build');
      own.shown.block(null);
      own.jobs.add(job as EngineJob<unknown>);
      const settle = () => void own.jobs.delete(job as EngineJob<unknown>);
      job.promise.then(settle, settle);
      return job.promise;
    },
    writing: () => {
      current?.shown.phase('export:write');
      current?.shown.block(WRITE_BLOCKED_REASON);
    },
  };
}
