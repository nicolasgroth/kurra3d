/**
 * @file src/store/modules/splitZones/splitZonesSession.ts
 * @description Estado de sesión del módulo Dividir por zonas: el último resultado de `detect_zones` (objeto, huella de
 * su malla, receta, etiquetas por triángulo para colorear en el lote 2 e informe) y las detecciones en curso, para
 * cancelarlas sin terminar el Worker al apagar el módulo. Transitorio: no se guarda en el `.kura` ni en el historial (decisión del autor del 3-dic).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';
import type { DetectZonesReport } from '../../../core/bus/splitZonesSchema';
import type { EngineCancelMode } from '../../../core/operations/engineClient';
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

/** Cuántas respuestas recientes conserva `labelsByRequest` (las de un cliente que nunca las recoge no se acumulan). */
const MAX_REQUEST_LABELS = 8;
const labelsByRequest = new Map<string, Int32Array>();

/** Guarda las etiquetas de la respuesta a la petición `requestId` (las que el panel recoge con su propio id). */
export function rememberRequestLabels(requestId: string, labels: Int32Array): void {
  labelsByRequest.set(requestId, labels);
  while (labelsByRequest.size > MAX_REQUEST_LABELS) labelsByRequest.delete(labelsByRequest.keys().next().value as string);
}

/** Etiquetas de la respuesta a esa petición (una sola vez), o `undefined` si no hay. */
export function takeRequestLabels(requestId: string): Int32Array | undefined {
  const labels = labelsByRequest.get(requestId);
  labelsByRequest.delete(requestId);
  return labels;
}

/** Lo que la sesión necesita de una detección en curso: poder cancelarla. */
export interface RunningDetection {
  cancel(mode?: EngineCancelMode): void;
}

/**
 * Detecciones en curso. Ninguna cancela a otra: el Worker las atiende en orden y cada pedido recibe su respuesta (una
 * repetida sobre la misma malla reusa la detección base del caché del Worker). Solo al apagar el módulo se cancelan, y
 * en suave: la respuesta se descarta sin terminar el Worker compartido (una cancelación dura lo reinicia, vuelve a
 * empezar las tareas de otras áreas y pierde el caché de zonas).
 */
const running = new Set<RunningDetection>();

export function setRunningDetection(job: RunningDetection): void {
  running.add(job);
}

export function finishRunningDetection(job: RunningDetection): void {
  running.delete(job);
}

/** Cancela (en suave) todo lo que esté corriendo y olvida el último resultado (al apagar el módulo o en pruebas). */
export function resetSplitZonesSession(): void {
  const jobs = [...running];
  running.clear();
  for (const job of jobs) job.cancel('soft');
  labelsByRequest.clear();
  useSplitZonesSession.setState({ result: null });
}
