/**
 * @file src/store/projectOpenProgress.ts
 * @description Nombre de la operación «Abrir proyecto» en la barra (`progress.op.project_open`) y cómo reconocer una
 * cancelación pedida por el usuario al guardar o abrir (códec del proyecto o tarea del motor), para decir «Operación
 * cancelada» en vez de un error.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isEngineCancelled } from '../core/operations/engineClient';
import { ProjectCodecCancelled } from '../project/projectCodecClient';

export const OPEN_OPERATION = 'project_open';
/** Fases de abrir (paso 1 y 2 de 2 en `progressPhase.ts`): leer el archivo en el Worker del códec y armar la escena. */
export const OPEN_PHASE_DECODE = 'open:decode';
export const OPEN_PHASE_SCENE = 'open:scene';

/** true si el error es una cancelación pedida por el usuario. */
export function isUserCancel(error: unknown): boolean {
  return error instanceof ProjectCodecCancelled || isEngineCancelled(error);
}

/** Corta la operación si el usuario la canceló entre dos pasos. */
export function throwIfCancelled(signal: AbortSignal): void {
  if (signal.aborted) throw new ProjectCodecCancelled();
}
