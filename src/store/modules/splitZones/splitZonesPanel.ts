/**
 * @file src/store/modules/splitZones/splitZonesPanel.ts
 * @description Estado y acciones del panel básico de «Por zonas» (lote 4). El estado guarda lo que la persona decidió
 * en el panel: método y sensibilidad, las ediciones de la receta (unir, volver a dividir, corte propio, nombres, en la
 * forma de `detect_zones`, ejes del usuario), las zonas marcadas y si el panel está dibujando (la capa del visor solo
 * se monta entonces). Las acciones llaman a `detect_zones` y `split_by_zones` por el bus (la misma receta que el MCP;
 * `run` es el `executeCommand` del store) y confirman una edición solo si el comando respondió bien: un fallo deja la
 * receta como estaba. Cortar, o una respuesta `ZONES_STALE` (la malla cambió), olvidan lo detectado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';
import type { DetectZonesReport, SplitByZonesResponse } from '../../../core/bus/splitZonesSchema';
import { OPERATION_DEFAULTS } from '../../../engine/operationLimits';
import type { KuraCommandRequest, KuraCommandResponse } from '../../../types/kura';
import { zonesJointParams, type SplitJointPanelOptions } from './splitZonesJointParams';
import { resetSplitZonesSession, useSplitZonesSession } from './splitZonesSession';
import type { SplitConnectorOptions } from '../../../engine/split/splitTypes';

/** Edición de la receta como la pide `detect_zones` (ejes del usuario). */
export type ZoneApiEdit =
  | { type: 'merge'; zones: string[] }
  | { type: 'redivide'; zone: string }
  | { type: 'cut'; zone: string; axis: 'x' | 'y' | 'z'; positionMm: number; tiltDeg: [number, number] }
  | { type: 'rename'; zone: string; name: string };

export type ZonesPhase = 'idle' | 'detecting' | 'cutting';

export interface SplitZonesPanelState {
  method: 'branches' | 'seams';
  sensitivity: number;
  edits: ZoneApiEdit[];
  /** Ids de las zonas marcadas con su casilla. */
  marked: string[];
  phase: ZonesPhase;
  /** Mensaje del último fallo (ya localizado por el bus) y su código. */
  error: { message: string; code?: string } | null;
  /** El editor del panel está montado: la capa del visor se dibuja solo entonces. */
  active: boolean;
  /** Zona con el formulario de corte propio abierto. */
  cutOwnZone: string | null;
  /** Avisos de la última detección que la interfaz explica (p. ej. «sin estrechamiento»). */
  warnings: DetectZonesReport['warnings'];
}

const INITIAL: SplitZonesPanelState = {
  method: OPERATION_DEFAULTS.zones.method,
  sensitivity: OPERATION_DEFAULTS.zones.sensitivity,
  edits: [],
  marked: [],
  phase: 'idle',
  error: null,
  active: false,
  cutOwnZone: null,
  warnings: [],
};

export const useSplitZonesPanel = create<SplitZonesPanelState>(() => ({ ...INITIAL }));

export type RunCommand = (req: KuraCommandRequest, source?: 'ui') => Promise<KuraCommandResponse & { errorCode?: string }>;

/** Cama del panel (ejes del usuario) y margen por lado. */
export interface ZonesBedArgs {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  marginMm: number;
}

const set = (patch: Partial<SplitZonesPanelState>) => useSplitZonesPanel.setState(patch);
let seq = 0;
/** Los comandos de módulos no están en la unión de `KuraCommandRequest` (el bus los resuelve por el registro). */
const moduleCommand = (name: 'detect_zones' | 'split_by_zones') => name as KuraCommandRequest['command'];
const requestId = (name: string) => `ui_zones_${name}_${Date.now()}_${seq++}`;

/** Olvida lo detectado (receta, marcas, resultado de la sesión) sin tocar método ni sensibilidad. */
export function forgetDetectedZones(): void {
  set({ edits: [], marked: [], cutOwnZone: null, warnings: [] });
  resetSplitZonesSession();
}

/** Deja el panel como nuevo (al cerrarlo o al cambiar de objeto). */
export function resetZonesPanel(): void {
  useSplitZonesPanel.setState({ ...INITIAL });
  resetSplitZonesSession();
}

const recipeParams = (objectId: string, edits: ZoneApiEdit[]) => {
  const { method, sensitivity } = useSplitZonesPanel.getState();
  return { objectId, method, sensitivity, ...(edits.length > 0 ? { edits } : {}) };
};

function fail(res: { error?: string; errorCode?: string }): void {
  const stale = res.errorCode === 'ZONES_STALE';
  if (stale) forgetDetectedZones();
  set({ phase: 'idle', error: { message: res.error ?? '', ...(res.errorCode ? { code: res.errorCode } : {}) } });
}

/**
 * Detecta (o vuelve a detectar con `edits`). Con `edits` pasa la huella del resultado anterior: si la malla cambió, el
 * motor responde `ZONES_STALE`. Devuelve si salió bien; las ediciones solo se confirman entonces.
 */
export async function detectZonesNow(run: RunCommand, objectId: string, bed: ZonesBedArgs, edits: ZoneApiEdit[] = []): Promise<boolean> {
  const previous = useSplitZonesSession.getState().result;
  const fingerprint = edits.length > 0 && previous?.objectId === objectId ? previous.meshFingerprint : undefined;
  set({ phase: 'detecting', error: null });
  const res = await run({
    id: requestId('detect'),
    command: moduleCommand('detect_zones'),
    params: { ...recipeParams(objectId, edits), bed, ...(fingerprint ? { meshFingerprint: fingerprint } : {}) },
  }, 'ui');
  if (!res.ok) {
    fail(res);
    return false;
  }
  const report = res.result as DetectZonesReport;
  set({ phase: 'idle', edits, marked: [], cutOwnZone: null, warnings: report.warnings });
  return true;
}

/** Agrega una edición a la receta y vuelve a resolver las zonas; renombrar la misma zona dos veces deja un solo paso. */
export async function editZones(run: RunCommand, objectId: string, bed: ZonesBedArgs, edit: ZoneApiEdit): Promise<boolean> {
  const current = useSplitZonesPanel.getState().edits;
  const last = current[current.length - 1];
  const base = edit.type === 'rename' && last?.type === 'rename' && last.zone === edit.zone ? current.slice(0, -1) : current;
  return detectZonesNow(run, objectId, bed, [...base, edit]);
}

/** Saca la última edición de la receta y vuelve a resolver. */
export async function undoZoneEdit(run: RunCommand, objectId: string, bed: ZonesBedArgs): Promise<boolean> {
  return detectZonesNow(run, objectId, bed, useSplitZonesPanel.getState().edits.slice(0, -1));
}

/**
 * Corta con `split_by_zones` (la receta vigente, la cama del panel y las uniones del panel). Devuelve la respuesta si
 * cortó; un fallo (`ZONES_CYCLE`, `ZONES_CUT_FAILED`, `MESH_INVALID`…) queda en `error` y la escena no cambia.
 */
export async function cutByZones(
  run: RunCommand, objectId: string, bed: ZonesBedArgs, connector: SplitConnectorOptions | null, execute: SplitJointPanelOptions,
): Promise<SplitByZonesResponse | null> {
  const result = useSplitZonesSession.getState().result;
  set({ phase: 'cutting', error: null });
  const res = await run({
    id: requestId('cut'),
    command: moduleCommand('split_by_zones'),
    params: {
      ...recipeParams(objectId, useSplitZonesPanel.getState().edits),
      bed,
      ...(result?.objectId === objectId ? { meshFingerprint: result.meshFingerprint } : {}),
      ...zonesJointParams(connector, execute),
    },
  }, 'ui');
  if (!res.ok) {
    fail(res);
    return null;
  }
  set({ phase: 'idle' });
  return res.result as SplitByZonesResponse;
}

/** Marca o desmarca una zona. */
export function toggleZoneMark(id: string): void {
  const { marked } = useSplitZonesPanel.getState();
  set({ marked: marked.includes(id) ? marked.filter((m) => m !== id) : [...marked, id] });
}
