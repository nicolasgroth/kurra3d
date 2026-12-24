/**
 * @file src/test/stubEngineClient.ts
 * @description Cliente del motor para pruebas de componentes: responde cada tarea con una función, sin Worker ni WASM (que
 * jsdom no puede cargar). Cancelar rechaza la tarea como el cliente real; su respuesta tardía se descarta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { OperationContext } from '../core/operations/operationTypes';
import { EngineCancelledError, type EngineClient, type EngineJob } from '../core/operations/engineClient';

/** Se instala con `setStoreEngineClient(stubEngineClient(...))`; `null` vuelve al cliente real. */
export function stubEngineClient(respond: (task: string, args: unknown, ctx: OperationContext) => Promise<unknown>): EngineClient {
  let nextId = 1;
  const run = (ctx: OperationContext, task: string, args: unknown): EngineJob<unknown> => {
    let reject: (err: unknown) => void = () => undefined;
    const promise = new Promise<unknown>((resolve, fail) => {
      reject = fail;
      respond(task, args, ctx).then(resolve, fail);
    });
    return { id: nextId++, inWorker: false, promise, cancel: () => reject(new EngineCancelledError()) };
  };
  return { run: run as EngineClient['run'], dispose: () => undefined };
}
