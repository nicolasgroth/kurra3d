/**
 * @file src/store/modules/splitZones/splitZonesSession.ts
 * @description Estado de sesión del módulo Dividir por zonas: el último resultado de `detect_zones` (objeto, huella de
 * su malla, receta, etiquetas por triángulo para colorear en el lote 2 e informe) y las detecciones en curso, para
 * cancelarlas sin terminar el Worker al apagar el módulo, y el corte del panel que espera una respuesta antes de aplicarse. Transitorio: no se guarda en el `.kura` ni en el historial (decisión del autor del 3-dic).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';
import type { DetectZonesReport } from '../../../core/bus/splitZonesSchema';
import type { EngineCancelMode } from '../../../core/operations/engineClient';
import type { EngineTaskResult } from '../../../core/operations/engineTasks';
import type { ZoneRecipe } from '../../../engine/zones';
import type { SceneObject } from '../../../types/kura';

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

/** Peticiones `detect_zones` que emitió el panel y aún no recogió: solo de esas se guardan las etiquetas. */
const expectedRequests = new Set<string>();
const labelsByRequest = new Map<string, Int32Array>();

/** El panel va a emitir la petición `requestId` y recogerá sus etiquetas con `takeRequestLabels`. */
export function expectRequestLabels(requestId: string): void {
  expectedRequests.add(requestId);
}

/** Guarda las etiquetas de la respuesta a `requestId` solo si es una petición del panel (las de otros clientes no). */
export function rememberRequestLabels(requestId: string, labels: Int32Array): void {
  if (expectedRequests.has(requestId)) labelsByRequest.set(requestId, labels);
}

/** Recoge las etiquetas de esa petición (una sola vez) y la deja de esperar; `undefined` si no hay. */
export function takeRequestLabels(requestId: string): Int32Array | undefined {
  const labels = labelsByRequest.get(requestId);
  labelsByRequest.delete(requestId);
  expectedRequests.delete(requestId);
  return labels;
}

/** Corte por zonas ya calculado para `obj` y todavía sin aplicar. */
export interface HeldCut {
  obj: SceneObject;
  result: EngineTaskResult<'splitByZones'>;
}

/**
 * Cortes del panel que esperan una respuesta de la persona, por el id de su petición: `'hold'` pide calcular sin aplicar;
 * un `HeldCut` es lo calculado, y la petición que lo lleva lo aplica sin repetir el cálculo. Los demás clientes no lo usan.
 */
const cuts = new Map<string, 'hold' | HeldCut>();

/** Prepara la petición `requestId` del panel: calcular sin aplicar (`'hold'`) o aplicar lo ya calculado. */
export function prepareCut(requestId: string, cut: 'hold' | HeldCut): void {
  cuts.set(requestId, cut);
}

/** Lo preparado para esa petición (o lo que dejó calculado): se entrega una sola vez. */
export function takeCut(requestId: string | undefined): 'hold' | HeldCut | undefined {
  if (requestId === undefined) return undefined;
  const cut = cuts.get(requestId);
  cuts.delete(requestId);
  return cut;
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
  expectedRequests.clear();
  cuts.clear();
  useSplitZonesSession.setState({ result: null });
}
