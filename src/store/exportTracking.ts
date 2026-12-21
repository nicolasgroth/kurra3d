/**
 * @file src/store/exportTracking.ts
 * @description Exportar en el cuadro común (`backgroundProgress`, operación `export`): mientras el Worker del motor
 * genera los archivos se ve la fase y Cancelar termina la tarea (y las que siguieran, en un ZIP por piezas o placas);
 * al escribir el archivo Cancelar queda apagado con su motivo, porque cortar a medias dejaría un archivo roto. En
 * escritorio el selector nativo de guardar se abre antes de escribir: mientras está abierto el avance se retira (como
 * al guardar el proyecto), para no decir «escribiendo» mientras el usuario elige dónde.
 * Exportar no toma `busyOperation`: no bloquea la escena ni el historial, igual que antes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { EngineCancelledError, type EngineJob } from '../core/operations/engineClient';
import type { EngineTaskArgs, EngineTaskResult } from '../core/operations/engineTasks';
import type { BackgroundTrack } from './backgroundProgress';
import { WRITE_BLOCKED_REASON } from './cancelReasons';


type StartJob = (args: EngineTaskArgs<'export'>) => EngineJob<EngineTaskResult<'export'>>;
type Track = (name: string, cancel: () => void) => BackgroundTrack;

export interface ExportTracking {
  /** Corre una exportación completa a la vista del cuadro. */
  /** ¿Hay una exportación en curso (no cancelada)? Otra no parte hasta que termine o se cancele. */
  isRunning: () => boolean;
  run: <T>(fn: () => Promise<T>) => Promise<T>;
  /** Genera archivos en el Worker como tarea cancelable de la exportación en curso. */
  exportFiles: (args: EngineTaskArgs<'export'>) => Promise<EngineTaskResult<'export'>>;
  /**
   * Antes de entregar lo generado al guardado: si se canceló, corta aquí (nada se escribe). En la web la descarga es
   * la escritura (Cancelar se apaga con su motivo); con selector nativo (`nativeSelector`) el avance se retira.
   */
  beforeSave: () => void;
}

export function createExportTracking(startJob: StartJob, track: Track, nativeSelector: () => boolean): ExportTracking {
  let current: { shown: BackgroundTrack; jobs: Set<EngineJob<unknown>>; cancelled: boolean } | null = null;

  return {
    isRunning: () => current !== null && !current.cancelled,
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
    beforeSave: () => {
      const own = current;
      if (!own) return;
      if (own.cancelled) throw new EngineCancelledError();
      if (nativeSelector()) {
        own.shown.end();
        return;
      }
      own.shown.phase('export:write');
      own.shown.block(WRITE_BLOCKED_REASON);
    },
  };
}
