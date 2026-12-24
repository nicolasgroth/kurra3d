/**
 * @file src/core/operations/engineWorkerHost.ts
 * @description Lado Worker del motor, independiente de `self`: inicializa Manifold una vez,
 * ejecuta la tarea pedida con nombres diferidos y responde transfiriendo los buffers de malla.
 * Atiende de a una petición, en orden de llegada: así un fallo de memoria del WASM se atribuye solo a
 * la tarea que estaba calculando. A esa le avisa en el acto (`fatal`, dentro del mismo `grow`): el
 * cliente termina el Worker sin esperar a que el cálculo vuelva (tampoco queda colgado si el módulo
 * dañado entra en un bucle) y reencola en uno nuevo las que esperaban, sin rechazarlas.
 * `engine.worker.ts` lo conecta a `self`; las pruebas lo usan con un Worker simulado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { EngineError } from '../../engine/engineErrors';
import { initManifoldEngine, isEngineModuleBroken } from '../../engine/manifoldKernel';
import { onWatchedGrowFailure } from '../../engine/wasmGrowWatch';
import { makeId } from '../scene/sceneObjects';
import { ENGINE_TASKS, runEngineTaskInProcess, type EngineTaskName } from './engineTasks';
import {
  collectTransferables,
  createRecordingNaming,
  serializeError,
  type EngineTaskRequest,
  type EngineTaskResponse,
} from './engineWire';

export type PostResponse = (response: EngineTaskResponse, transfer: Transferable[]) => void;

/** Petición que está corriendo sobre el módulo (la única que pudo pedir el crecimiento que falló). */
interface CurrentRequest {
  id: number;
  post: PostResponse;
  /** Ya recibió el aviso `fatal`: su respuesta final no se manda. */
  reported: boolean;
}

let current: CurrentRequest | null = null;
/** Cola del Worker: cada petición empieza cuando terminó la anterior. */
let queue: Promise<void> = Promise.resolve();
let listening = false;

/** Falló un crecimiento de la memoria de Manifold: la tarea en curso corría sobre el módulo dañado. */
function reportMemoryFailure(): void {
  if (!current || current.reported) return;
  current.reported = true;
  current.post({ type: 'error', id: current.id, error: serializeError(new EngineError('ENGINE_OUT_OF_MEMORY')), fatal: true }, []);
}

/**
 * Atiende una petición del hilo principal cuando le toca (después de las anteriores). Los errores de la tarea viajan
 * serializados; la promesa se cumple cuando la petición terminó y solo se rechaza si `post` mismo lanza.
 */
export function handleEngineRequest(req: EngineTaskRequest, post: PostResponse): Promise<void> {
  if (!listening) {
    onWatchedGrowFailure(reportMemoryFailure);
    listening = true;
  }
  const turn = queue.then(() => runRequest(req, post));
  // Si enviar una respuesta lanza (p. ej. DataCloneError), esa petición falla pero la cola sigue con la siguiente.
  queue = turn.catch(() => undefined);
  return turn;
}

async function runRequest(req: EngineTaskRequest, post: PostResponse): Promise<void> {
  const running: CurrentRequest = { id: req.id, post, reported: false };
  current = running;
  try {
    if (typeof req.task !== 'string' || !Object.hasOwn(ENGINE_TASKS, req.task)) throw new Error(`Unknown engine task: ${req.task}`);
    post({ type: 'progress', id: req.id, phase: 'init' }, []);
    await initManifoldEngine();
    post({ type: 'progress', id: req.id, phase: 'compute' }, []);
    const { naming, calls } = createRecordingNaming();
    const ctx = {
      policy: req.policy,
      newId: () => makeId('mesh'),
      naming,
      onProgress: (phase: string) => post({ type: 'progress', id: req.id, phase }, []),
      onPartial: (value: unknown) => post({ type: 'partial', id: req.id, value }, []),
    };
    const result = await runEngineTaskInProcess(ctx, req.task as EngineTaskName, req.args as never);
    if (!running.reported) post({ type: 'done', id: req.id, result, names: calls }, collectTransferables(result));
  } catch (err) {
    if (!running.reported) post({ type: 'error', id: req.id, error: serializeError(err), ...(isEngineModuleBroken(err) ? { fatal: true as const } : {}) }, []);
  } finally {
    current = null;
  }
}
