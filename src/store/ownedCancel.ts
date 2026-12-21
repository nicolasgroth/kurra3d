/**
 * @file src/store/ownedCancel.ts
 * @description Cancelar para una operación de la barra que no corre en el Worker del motor (guardar y abrir proyecto):
 * se registra como la tarea cancelable del store (`runtime.activeJob`), así el botón y Esc de `cancelBusyOperation`
 * la cortan igual que a una operación del motor. Cancelar aborta su `signal`; `block()` deja de aceptar la cancelación
 * en el tramo que no se puede interrumpir (escribir el archivo) y `release()` la retira al terminar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { StoreRuntime } from './storeContext';

/** Tarea que el cuadro puede cancelar (`runtime.activeJob`): una del motor o una propia (guardar, abrir, importar). */
export interface CancellableTask {
  cancel: (mode?: 'soft' | 'hard') => void;
}

export interface OwnedCancel {
  signal: AbortSignal;
  /** Quedó registrada como la tarea cancelable: solo entonces el cuadro puede ofrecer Cancelar. */
  registered: boolean;
  /** Deja de aceptar la cancelación (tramo que no se puede interrumpir). */
  block: () => void;
  /** Retira la tarea cancelable (fin de la operación). Idempotente. */
  release: () => void;
}

/** Registra la cancelación propia, salvo que ya haya otra tarea cancelable (no se le quita el botón). */
export function claimCancel(runtime: Pick<StoreRuntime, 'activeJob'>): OwnedCancel {
  const controller = new AbortController();
  let open = true;
  const job: CancellableTask = {
    cancel: () => {
      if (open) controller.abort();
    },
  };
  const registered = runtime.activeJob === null;
  if (registered) runtime.activeJob = job;
  const release = () => {
    open = false;
    if (runtime.activeJob === job) runtime.activeJob = null;
  };
  return { signal: controller.signal, registered, block: release, release };
}
