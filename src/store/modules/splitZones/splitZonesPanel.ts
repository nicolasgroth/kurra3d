/**
 * @file src/store/modules/splitZones/splitZonesPanel.ts
 * @description Estado y acciones del panel básico de «Por zonas» (lote 4). El panel guarda su propio resultado
 * (`result`): lo que detectó con su propia petición (objeto, método, sensibilidad, ediciones, cama, huella, etiquetas e
 * informe), y es lo único que muestra, edita, colorea y corta; el último `detect_zones` de la sesión compartida (que
 * puede ser de un cliente MCP) solo se usa para recoger las etiquetas de su propia respuesta, y el panel nunca la
 * reinicia. Las ediciones y el corte mandan siempre la receta con la que se detectó lo mostrado; cambiar método o
 * sensibilidad olvida lo detectado (hay que detectar de nuevo) y cambiar la cama lo vuelve a calcular. Las acciones
 * llaman a `detect_zones` y `split_by_zones` por el bus (`run` es el `executeCommand` del store) y confirman una edición
 * solo si el comando respondió bien. Cerrar el panel incrementa una época: una respuesta que llega después se ignora, sin
 * dejar error ni resultado. Si el corte responde con la pregunta por piezas abiertas (`onOpenPieces: 'ask'`), el panel la
 * guarda (`openPieces`) sin tocar la escena: `cutByZones(…, 'cut')` repite el corte con esa respuesta y
 * `dismissOpenPieces` la descarta («No cortar»), sin llamar al motor. Si el corte además quita los parámetros de la pieza,
 * se calcula sin aplicarlo y se pregunta una sola vez: por las piezas abiertas (con la frase de los parámetros) o, si no
 * hay ninguna, solo por los parámetros. Detectar, editar u olvidar lo detectado también
 * la descarta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';
import { panelJointParams, type SplitJointPanelOptions } from '../../../core/bus/splitJointPanelParams';
import type { DetectZonesReport, SplitByZonesQuestion, SplitByZonesResponse } from '../../../core/bus/splitZonesSchema';
import { OPERATION_DEFAULTS } from '../../../engine/operationLimits';
import type { SplitConnectorOptions } from '../../../engine/split/splitTypes';
import type { KuraCommandResponse } from '../../../types/kura';
import type { BusCommandRequest } from '../moduleBehaviorTypes';
import { expectRequestLabels, prepareCut, takeCut, takeRequestLabels } from './splitZonesSession';

/** Edición de la receta como la pide `detect_zones` (ejes del usuario). */
export type ZoneApiEdit =
  | { type: 'merge'; zones: string[] }
  | { type: 'redivide'; zone: string }
  | { type: 'cut'; zone: string; axis: 'x' | 'y' | 'z'; positionMm: number; tiltDeg: [number, number] }
  | { type: 'rename'; zone: string; name: string };

/** `asking`: el corte está calculado y espera la respuesta de la persona. */
export type ZonesPhase = 'idle' | 'detecting' | 'cutting' | 'asking';
export type ZonesMethodChoice = 'branches' | 'seams';

/** Lo que detectó el panel con su propia petición. */
export interface ZonesDetected {
  objectId: string;
  method: ZonesMethodChoice;
  sensitivity: number;
  edits: ZoneApiEdit[];
  /** Cama (y margen) con que se calculó «Cabe» / «No cabe». */
  bedKey: string;
  meshFingerprint: string;
  /** Índice de zona (en `report.zones`) de cada triángulo de la malla del objeto. */
  labels: Int32Array;
  report: DetectZonesReport;
}

export interface SplitZonesPanelState {
  method: ZonesMethodChoice;
  sensitivity: number;
  /** Resultado del propio panel (nunca el de otro cliente). */
  result: ZonesDetected | null;
  /** Ids de las zonas marcadas con su casilla. */
  marked: string[];
  phase: ZonesPhase;
  /** Mensaje del último fallo (ya localizado por el bus) y su código. */
  error: { message: string; code?: string } | null;
  /** El editor del panel está montado: la capa del visor se dibuja solo entonces. */
  active: boolean;
  /** Zona con el formulario de corte propio abierto. */
  cutOwnZone: string | null;
  /** Cama (`bedKeyOf`) para la que falló el último recálculo de «Cabe»: no se reintenta solo, hay que pulsar «Reintentar». */
  recalcFailedBed: string | null;
  /** Pregunta pendiente del último corte: piezas que siguen abiertas tras reparar (el panel espera «Cortar igual» o «No cortar»). */
  openPieces: SplitByZonesQuestion | null;
  /** Cortar igual además quita los parámetros de la pieza: la misma pregunta lo dice. */
  openPiecesLoseParams: boolean;
}

const INITIAL: SplitZonesPanelState = {
  method: OPERATION_DEFAULTS.zones.method,
  sensitivity: OPERATION_DEFAULTS.zones.sensitivity,
  result: null,
  marked: [],
  phase: 'idle',
  error: null,
  active: false,
  cutOwnZone: null,
  recalcFailedBed: null,
  openPieces: null,
  openPiecesLoseParams: false,
};

export const useSplitZonesPanel = create<SplitZonesPanelState>(() => ({ ...INITIAL }));

export type RunCommand = (req: BusCommandRequest, source?: 'ui') => Promise<KuraCommandResponse & { errorCode?: string }>;

/** Cama del panel (ejes del usuario) y margen por lado. */
export interface ZonesBedArgs {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  marginMm: number;
}

export const bedKeyOf = (b: ZonesBedArgs): string => `${b.widthMm}x${b.depthMm}x${b.heightMm}+${b.marginMm}`;

const set = (patch: Partial<SplitZonesPanelState>) => useSplitZonesPanel.setState(patch);
let seq = 0;
/** Época del panel: cerrarlo la incrementa y las respuestas de una época anterior se ignoran. */
let epoch = 0;
const requestId = (name: string) => `ui_zones_${name}_${Date.now()}_${seq++}`;

/** Olvida lo detectado por el panel (hay que detectar de nuevo); no toca la sesión compartida con el MCP. */
export function forgetDetectedZones(): void {
  set({ result: null, marked: [], cutOwnZone: null, recalcFailedBed: null, openPieces: null });
}

/** Deja el panel como nuevo (al cerrarlo): lo que esté en vuelo se ignora al llegar. */
export function resetZonesPanel(): void {
  epoch += 1;
  useSplitZonesPanel.setState({ ...INITIAL });
}

/** Cambia el método: lo detectado era de otro método, así que se olvida. */
export function setZonesMethod(method: ZonesMethodChoice): void {
  if (useSplitZonesPanel.getState().method === method) return;
  set({ method, error: null });
  forgetDetectedZones();
}

/** Cambia la sensibilidad: lo detectado era de otra sensibilidad, así que se olvida. */
export function setZonesSensitivity(sensitivity: number): void {
  if (useSplitZonesPanel.getState().sensitivity === sensitivity) return;
  set({ sensitivity, error: null });
  forgetDetectedZones();
}

function fail(res: { error?: string; errorCode?: string }): void {
  if (res.errorCode === 'ZONES_STALE') forgetDetectedZones();
  set({ phase: 'idle', error: { message: res.error ?? '', ...(res.errorCode ? { code: res.errorCode } : {}) } });
}

interface Recipe {
  method: ZonesMethodChoice;
  sensitivity: number;
}

async function runDetect(
  run: RunCommand, objectId: string, bed: ZonesBedArgs, recipe: Recipe, edits: ZoneApiEdit[], fingerprint: string | undefined,
): Promise<boolean> {
  // Una sola operación a la vez: si ya hay una en curso, esta no parte.
  if (useSplitZonesPanel.getState().phase !== 'idle') return false;
  const mine = epoch;
  set({ phase: 'detecting', error: null, openPieces: null });
  const id = requestId('detect');
  expectRequestLabels(id);
  const res = await run({
    id,
    command: 'detect_zones',
    params: { objectId, ...recipe, ...(edits.length > 0 ? { edits } : {}), bed, ...(fingerprint ? { meshFingerprint: fingerprint } : {}) },
  }, 'ui');
  // Las etiquetas son las de esta misma petición (el manejador las guarda por su id): nunca las de otro cliente. Se
  // recogen siempre, antes de mirar la época o el error, para que no quede ninguna entrada guardada.
  const labels = takeRequestLabels(id);
  if (mine !== epoch) return false;
  if (!res.ok) {
    fail(res);
    return false;
  }
  const report = res.result as DetectZonesReport;
  if (!labels) {
    fail({ errorCode: 'failed' });
    return false;
  }
  set({
    phase: 'idle', marked: [], cutOwnZone: null, recalcFailedBed: null, openPieces: null,
    result: { objectId, ...recipe, edits, bedKey: bedKeyOf(bed), meshFingerprint: report.meshFingerprint, labels, report },
  });
  return true;
}

const resultOf = (objectId: string): ZonesDetected | null => {
  const r = useSplitZonesPanel.getState().result;
  return r && r.objectId === objectId ? r : null;
};

/** Detecta con el método y la sensibilidad del panel; descarta las ediciones anteriores. */
export async function detectZonesNow(run: RunCommand, objectId: string, bed: ZonesBedArgs): Promise<boolean> {
  const { method, sensitivity } = useSplitZonesPanel.getState();
  return runDetect(run, objectId, bed, { method, sensitivity }, [], undefined);
}

/** Vuelve a resolver con la receta de lo detectado y estas ediciones (con la huella: si la malla cambió, `ZONES_STALE`). */
function resolveWith(run: RunCommand, objectId: string, bed: ZonesBedArgs, edits: ZoneApiEdit[]): Promise<boolean> {
  const r = resultOf(objectId);
  if (!r) return Promise.resolve(false);
  return runDetect(run, objectId, bed, { method: r.method, sensitivity: r.sensitivity }, edits, r.meshFingerprint);
}

/** Agrega una edición a la receta y vuelve a resolver las zonas; renombrar la misma zona dos veces deja un solo paso. */
export function editZones(run: RunCommand, objectId: string, bed: ZonesBedArgs, edit: ZoneApiEdit): Promise<boolean> {
  const current = resultOf(objectId)?.edits ?? [];
  const last = current[current.length - 1];
  const base = edit.type === 'rename' && last?.type === 'rename' && last.zone === edit.zone ? current.slice(0, -1) : current;
  return resolveWith(run, objectId, bed, [...base, edit]);
}

/** Saca la última edición de la receta y vuelve a resolver. */
export function undoZoneEdit(run: RunCommand, objectId: string, bed: ZonesBedArgs): Promise<boolean> {
  return resolveWith(run, objectId, bed, (resultOf(objectId)?.edits ?? []).slice(0, -1));
}

/** Cambió la cama: vuelve a resolver la misma receta para recalcular «Cabe» / «No cabe». */
export async function redetectForBed(run: RunCommand, objectId: string, bed: ZonesBedArgs): Promise<boolean> {
  const mine = epoch;
  const ok = await resolveWith(run, objectId, bed, resultOf(objectId)?.edits ?? []);
  // Si falló (con el panel aún abierto) queda anotado para mostrar el error y dejar reintentar con las ediciones intactas.
  if (!ok && mine === epoch && resultOf(objectId)) set({ recalcFailedBed: bedKeyOf(bed) });
  return ok;
}

/**
 * Corta con `split_by_zones`: la receta con la que se detectó lo mostrado, su huella, la cama del panel y las uniones del
 * panel. Devuelve la respuesta si cortó; un fallo (`ZONES_CYCLE`, `ZONES_CUT_FAILED`, `MESH_INVALID`…) queda en `error` y
 * la escena no cambia. Con piezas abiertas y sin `onOpenPieces` el motor pregunta: el panel guarda la pregunta y devuelve
 * `null` (la escena no cambia); `onOpenPieces: 'cut'` la responde cortando igual. Con `confirmLoss` (la pieza perdería sus
 * parámetros) el corte se calcula sin aplicarlo: si hay piezas abiertas esa pregunta lo dice todo; si no, se llama a
 * `confirmLoss` y, si acepta, se aplica lo ya calculado.
 */
export async function cutByZones(
  run: RunCommand, objectId: string, bed: ZonesBedArgs, connector: SplitConnectorOptions | null, execute: SplitJointPanelOptions,
  { onOpenPieces, confirmLoss }: { onOpenPieces?: 'cut'; confirmLoss?: () => Promise<boolean> } = {},
): Promise<SplitByZonesResponse | null> {
  const r = resultOf(objectId);
  if (!r || useSplitZonesPanel.getState().phase !== 'idle') return null;
  const mine = epoch;
  set({ phase: 'cutting', error: null, openPieces: null });
  const params = {
    objectId, method: r.method, sensitivity: r.sensitivity, ...(r.edits.length > 0 ? { edits: r.edits } : {}),
    bed, meshFingerprint: r.meshFingerprint, ...panelJointParams(connector, execute), ...(onOpenPieces ? { onOpenPieces } : {}),
  };
  /** Una petición de corte; `null` si falló (queda en `error`) o si el panel se cerró mientras tanto. */
  const send = async (id: string): Promise<SplitByZonesResponse | null> => {
    const res = await run({ id, command: 'split_by_zones', params }, 'ui');
    if (mine !== epoch) return null;
    if (res.ok) return res.result as SplitByZonesResponse;
    fail(res);
    return null;
  };

  const id = requestId('cut');
  if (confirmLoss) prepareCut(id, 'hold');
  let response = await send(id);
  // Se recoge siempre, también si falló o si el panel se cerró: no queda ningún corte guardado.
  const held = takeCut(id);
  if (!response) return null;
  if (response.applied === false && response.question) {
    set({ phase: 'idle', openPieces: response.question, openPiecesLoseParams: Boolean(confirmLoss) });
    return null;
  }
  if (confirmLoss && held && held !== 'hold') {
    set({ phase: 'asking' });
    if (!(await confirmLoss()) || mine !== epoch) {
      if (mine === epoch) set({ phase: 'idle' });
      return null;
    }
    set({ phase: 'cutting' });
    const applyId = requestId('cut');
    prepareCut(applyId, held);
    response = await send(applyId);
    takeCut(applyId);
    if (!response) return null;
  }
  set({ phase: 'idle' });
  return response;
}

/** «No cortar»: descarta la pregunta; la escena y el historial quedan como estaban y no se llama al motor. */
export function dismissOpenPieces(): void {
  set({ openPieces: null });
}

/** Marca o desmarca una zona. */
export function toggleZoneMark(id: string): void {
  const { marked } = useSplitZonesPanel.getState();
  set({ marked: marked.includes(id) ? marked.filter((m) => m !== id) : [...marked, id] });
}
