/**
 * @file src/store/sharedSliceState.ts
 * @description Estado interno de un slice que no vive en el store (cachés, contadores, trabajos en curso), uno por store.
 * Un slice puede crearse más de una vez sobre el mismo store (`unattendedView.ts`): lo que recuerde entre llamadas va
 * aquí y no en una variable de su función, para que todas sus versiones vean lo mismo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { StoreRuntime } from './storeContext';

const byStore = new WeakMap<StoreRuntime, Map<string, unknown>>();

/** El estado `key` de este store; `init` lo crea la primera vez. */
export function sharedSliceState<T>(runtime: StoreRuntime, key: string, init: () => T): T {
  let states = byStore.get(runtime);
  if (!states) byStore.set(runtime, (states = new Map()));
  if (!states.has(key)) states.set(key, init());
  return states.get(key) as T;
}
