/**
 * @file src/store/modules/splitZones/splitZonesSession.ts
 * @description Estado de sesión del módulo Dividir por zonas: el último resultado de `detect_zones` (objeto, huella de
 * su malla, receta, etiquetas por triángulo para colorear en el lote 2 e informe) y la detección en curso para poder
 * cancelarla. Transitorio: no se guarda en el `.kura` ni en el historial (decisión del autor del 3-dic).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';
import type { DetectZonesReport } from '../../../core/bus/splitZonesSchema';
import type { ZoneRecipe } from '../../../engine/zones';

export interface SplitZonesResultState {
  objectId: string;
  meshFingerprint: string;
  recipe: ZoneRecipe;
  /** Índice de zona (en `report.zones`) de cada triángulo de la malla del objeto. */
  labels: Int32Array;
  report: DetectZonesReport;
}

export interface SplitZonesSession {
  result: SplitZonesResultState | null;
}

export const useSplitZonesSession = create<SplitZonesSession>(() => ({ result: null }));

/** Detección en curso (una a la vez: una nueva reemplaza a la anterior). */
let running: { cancel: () => void } | null = null;

export function setRunningDetection(job: { cancel: () => void } | null): void {
  running?.cancel();
  running = job;
}

export function finishRunningDetection(job: { cancel: () => void }): boolean {
  if (running !== job) return false;
  running = null;
  return true;
}

/** Cancela lo que esté corriendo y olvida el último resultado (al apagar el módulo o en pruebas). */
export function resetSplitZonesSession(): void {
  const job = running;
  running = null;
  job?.cancel();
  useSplitZonesSession.setState({ result: null });
}
