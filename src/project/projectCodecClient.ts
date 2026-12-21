/**
 * @file src/project/projectCodecClient.ts
 * @description Cliente del Worker del códec de proyectos: un único Worker compartido (se crea la primera vez o al
 * precalentarlo y se reutiliza, así guardar no paga el arranque del módulo cada vez), peticiones con id y, al
 * guardar, el avance que informa el Worker (preparar y comprimir, en porcentaje). Un vigía corta lo pendiente cuando
 * el Worker pasa `STALL_MS` sin dar noticias (se cayó sin avisar o quedó sin memoria): guardar y abrir siempre terminan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { EncodeProgress } from './projectCodec';
import { MAX_PROJECT_BYTES, ProjectCodecError, type ProjectDocument } from './projectSchema';

export type ProjectCodecRequest = { id: number } & (
  | { operation: 'encode'; document: ProjectDocument }
  | { operation: 'decode'; bytes: Uint8Array }
);

export type ProjectCodecResponse<T = Uint8Array | ProjectDocument> = { id: number } & (
  | { ok: true; value: T }
  | { ok: false; message: string; code?: ProjectCodecError['code'] }
  | { progress: { percent: number; phase: Parameters<EncodeProgress>[1] } }
);

interface Pending {
  resolve: (value: never) => void;
  reject: (error: Error) => void;
  onProgress?: EncodeProgress;
  /** Vigía: se rearma con cada aviso de avance. */
  watchdog?: ReturnType<typeof setTimeout>;
}

/**
 * Silencio máximo del Worker en una petición antes de darla por perdida. Abrir no avisa avance y guardar no lo avisa
 * mientras arma la imagen: los 512 MiB del tope toman del orden de 20 s; 3 minutos dejan holgura a un equipo lento.
 */
export const STALL_MS = 180_000;
interface SharedWorker { worker: Worker; pending: Map<number, Pending> }

let shared: SharedWorker | null = null;
let nextId = 1;

function discard(target: SharedWorker, error: Error) {
  if (shared === target) shared = null;
  target.worker.terminate();
  for (const pending of target.pending.values()) {
    clearTimeout(pending.watchdog);
    pending.reject(error);
  }
  target.pending.clear();
}

function codecWorker(): SharedWorker {
  if (shared) return shared;
  const worker = new Worker(new URL('./projectCodec.worker.ts', import.meta.url), { type: 'module', name: 'kura-project-codec' });
  const target: SharedWorker = { worker, pending: new Map() };
  worker.onmessage = ({ data }: MessageEvent<ProjectCodecResponse>) => {
    if (data.id === 0 && 'ok' in data && !data.ok) {
      discard(target, new Error(data.message));
      return;
    }
    // El Worker atiende de a una petición: cualquier noticia suya prueba que sigue vivo, así que rearma el vigía de
    // todas (la que espera en cola no acumula el tiempo de la que se está atendiendo).
    for (const [id, waiting] of target.pending) arm(target, id, waiting);
    const pending = target.pending.get(data.id);
    if (!pending) return; // Respuesta de un Worker ya descartado o de una petición ya rechazada.
    if ('progress' in data) {
      pending.onProgress?.(data.progress.percent, data.progress.phase);
      return;
    }
    clearTimeout(pending.watchdog);
    target.pending.delete(data.id);
    if (data.ok) pending.resolve(data.value as never);
    else pending.reject(data.code ? new ProjectCodecError(data.code) : new Error(data.message));
  };
  worker.onerror = (event) => {
    event.preventDefault();
    discard(target, new Error(event.message || 'The project worker failed.'));
  };
  worker.onmessageerror = () => discard(target, new Error('Unable to read the project worker response.'));
  shared = target;
  return target;
}

/** (Re)arma el vigía de una petición: sin noticias en `STALL_MS`, el Worker se descarta y lo pendiente se rechaza. */
function arm(target: SharedWorker, id: number, pending: Pending) {
  clearTimeout(pending.watchdog);
  pending.watchdog = setTimeout(() => {
    if (target.pending.get(id) === pending) discard(target, new ProjectCodecError('stalled'));
  }, STALL_MS);
}

/** Rechazo de una codificación o lectura cortada por el usuario (`signal`): el Worker se termina. */
export class ProjectCodecCancelled extends Error {
  constructor() {
    super('Project codec cancelled');
    this.name = 'ProjectCodecCancelled';
  }
}

function runWorker<T>(request: ProjectCodecRequest, transfer: Transferable[] = [], onProgress?: EncodeProgress, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) return Promise.reject(new ProjectCodecCancelled());
  const target = codecWorker();
  // Cancelar termina el Worker (una petición a la vez): no queda trabajo vivo y el próximo pedido arma uno nuevo.
  signal?.addEventListener('abort', () => {
    if (target.pending.has(request.id)) discard(target, new ProjectCodecCancelled());
  }, { once: true });
  return new Promise<T>((resolve, reject) => {
    const pending: Pending = { resolve: resolve as (value: never) => void, reject, onProgress };
    target.pending.set(request.id, pending);
    try {
      target.worker.postMessage(request, transfer);
      arm(target, request.id, pending);
    } catch (error) {
      target.pending.delete(request.id);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

/** Crea el Worker del códec por adelantado (sin efecto donde no hay Workers). */
export function prewarmProjectCodec(): void {
  if (typeof Worker !== 'undefined') codecWorker();
}

/** Cierra el Worker compartido (pruebas); lo pendiente se rechaza. */
export function resetProjectCodecWorker(): void {
  if (shared) discard(shared, new Error('The project worker was closed.'));
}

export async function encodeProjectAsync(document: ProjectDocument, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Uint8Array> {
  if (typeof Worker === 'undefined') {
    const bytes = await (await import('./projectCodec')).encodeProjectCompressed(document, onProgress);
    if (signal?.aborted) throw new ProjectCodecCancelled();
    return bytes;
  }
  // Structured clone snapshots the scene and history. Their geometry remains owned by the editor.
  return runWorker<Uint8Array>({ id: nextId++, operation: 'encode', document }, [], onProgress, signal);
}

/** Consumes the supplied file buffer, including any sibling views on it. */
export async function decodeProjectAsync(bytes: Uint8Array, signal?: AbortSignal): Promise<ProjectDocument> {
  if (bytes.byteLength > MAX_PROJECT_BYTES) throw new ProjectCodecError('too-large');
  if (typeof Worker === 'undefined') {
    const document = await (await import('./projectCodec')).decodeProject(bytes);
    if (signal?.aborted) throw new ProjectCodecCancelled();
    return document;
  }
  const owned = bytes.buffer instanceof ArrayBuffer ? bytes : new Uint8Array(bytes);
  return runWorker<ProjectDocument>({ id: nextId++, operation: 'decode', bytes: owned }, [owned.buffer as ArrayBuffer], undefined, signal);
}
