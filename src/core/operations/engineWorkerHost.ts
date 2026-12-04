/**
 * @file src/core/operations/engineWorkerHost.ts
 * @description Lado Worker del motor, independiente de `self`: inicializa Manifold una vez,
 * ejecuta la tarea pedida con nombres diferidos y responde transfiriendo los buffers de malla.
 * Si la memoria del WASM no puede crecer, avisa en el acto (`fatal`, dentro del mismo `grow`) a cada
 * tarea en curso: el cliente termina el Worker sin esperar a que el cálculo vuelva, así tampoco
 * queda colgado si el módulo dañado entra en un bucle. `engine.worker.ts` lo conecta a `self`; las
 * pruebas lo usan con un Worker simulado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { EngineError, isEngineError } from '../../engine/engineErrors';
import { initManifoldEngine, isWasmFatalError } from '../../engine/manifoldKernel';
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

/** Tareas en curso en este Worker (todas corren sobre el mismo módulo). */
const running = new Map<number, PostResponse>();
/** Tareas ya rechazadas como fatales: su respuesta final no se manda. */
const reported = new Set<number>();

/** El error deja inservible el módulo del Worker: el cliente lo termina y reencola lo pendiente. */
function isFatal(err: unknown): boolean {
  return (isEngineError(err) && err.code === 'ENGINE_OUT_OF_MEMORY') || isWasmFatalError(err);
}

/** Falló un crecimiento de la memoria de Manifold: cada tarea en curso corría sobre el módulo dañado. */
function reportMemoryFailure(): void {
  for (const [id, post] of running) {
    if (reported.has(id)) continue;
    reported.add(id);
    post({ type: 'error', id, error: serializeError(new EngineError('ENGINE_OUT_OF_MEMORY')), fatal: true }, []);
  }
}

/** Atiende una petición del hilo principal. Nunca lanza: los errores viajan serializados. */
export async function handleEngineRequest(req: EngineTaskRequest, post: PostResponse): Promise<void> {
  onWatchedGrowFailure(reportMemoryFailure);
  running.set(req.id, post);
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
    };
    const result = await runEngineTaskInProcess(ctx, req.task as EngineTaskName, req.args as never);
    if (!reported.has(req.id)) post({ type: 'done', id: req.id, result, names: calls }, collectTransferables(result));
  } catch (err) {
    if (!reported.has(req.id)) post({ type: 'error', id: req.id, error: serializeError(err), ...(isFatal(err) ? { fatal: true as const } : {}) }, []);
  } finally {
    running.delete(req.id);
    reported.delete(req.id);
  }
}
