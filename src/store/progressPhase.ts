/**
 * @file src/store/progressPhase.ts
 * @description Avance honesto del cuadro de operación a partir de la fase que informa el motor: conteo real
 * (`done/total`: cortes, pasadas, porcentaje del guardado, pares revisados) o «paso n de m» (`step`) cuando la
 * operación tiene fases conocidas pero no un conteo que avance parejo. Las fases de un solo cálculo (`init`,
 * `compute`) no dan avance: el cuadro muestra la fase y el tiempo transcurrido. El porcentaje nunca retrocede.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { BusyProgress } from './storeTypes';

export interface PhaseProgress {
  done?: number;
  total?: number;
  step?: { index: number; count: number };
}

/** Fases con nombre y orden fijo: paso n de m. */
const NAMED_STEPS: Record<string, readonly string[]> = {
  repair: ['weld', 'shells', 'verify'],
  open: ['decode', 'scene'],
  export: ['build', 'write'],
};

const counted = (done: number, total: number): PhaseProgress =>
  total > 0 && done >= 0 && done <= total ? { done, total } : {};

/** Avance que se desprende de una fase (vacío si la fase no trae avance). */
export function phaseProgress(phase: string | null | undefined): PhaseProgress {
  if (!phase) return {};
  let m = /^(cut|smooth):(\d{1,6})\/(\d{1,6})$/.exec(phase);
  if (m) return counted(Number(m[2]), Number(m[3]));
  m = /^save:(encode|compress):(\d{1,3})$/.exec(phase);
  if (m) return counted(Math.min(100, Number(m[2])), 100);
  if (phase === 'save:write') return { done: 100, total: 100 };
  // Simplificar: los intentos de ajuste pueden terminar antes del último, así que no son porcentaje.
  m = /^simplify:(?:safe:)?(\d{1,4})\/(\d{1,4})$/.exec(phase);
  if (m && Number(m[2]) > 1) return { step: { index: Math.min(Number(m[1]), Number(m[2])), count: Number(m[2]) } };
  // Comprobar encaje: preparar y revisar pares reinician su conteo, así que van como paso 1 y 2 de 2.
  m = /^(prepare|pair):(\d{1,6})\/(\d{1,6})$/.exec(phase);
  if (m) return m[1] === 'prepare' ? { step: { index: 1, count: 2 } } : { step: { index: 2, count: 2 }, ...counted(Number(m[2]), Number(m[3])) };
  const sep = phase.indexOf(':');
  const steps = sep > 0 ? NAMED_STEPS[phase.slice(0, sep)] : undefined;
  const index = steps ? steps.indexOf(phase.slice(sep + 1)) : -1;
  return index >= 0 ? { step: { index: index + 1, count: steps!.length } } : {};
}

const ratio = (p: Pick<BusyProgress, 'done' | 'total'>) => (p.total && p.done !== undefined ? p.done / p.total : null);

/**
 * Cambios de `busyProgress` para una fase nueva: la fase, su paso y su conteo (los de la fase anterior se borran).
 * Si el conteo nuevo daría un porcentaje menor que el visible, queda sin porcentaje (no retrocede).
 */
export function progressPatchForPhase(current: BusyProgress, phase: string | null): Partial<BusyProgress> {
  const next = phaseProgress(phase);
  const before = ratio(current);
  const after = ratio(next);
  const regresses = before !== null && after !== null && after < before;
  return {
    phase,
    step: next.step,
    done: regresses ? undefined : next.done,
    total: regresses ? undefined : next.total,
  };
}
