/**
 * @file src/store/actionOutcome.ts
 * @description Cómo una acción del store dice que no hizo lo pedido: muestra el aviso y registra el motivo con su
 * código, para que el Command Bus responda con lo que dijo esa acción y no con el último aviso de la pantalla. Cada
 * comando corre con un registro propio (`unattendedView.ts`): lo que rechace el usuario mientras tanto no se mezcla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { StoreApi } from 'zustand';
import { isEngineCancelled } from '../core/operations/engineClient';
import { isEngineError, isRepairableMeshError, type EngineWarning } from '../engine/engineErrors';
import type { TranslationKey } from '../i18n';
import { refusalCode, type RefusalCode } from './commandRefusal';
import { createExclusiveRunner, type RunExclusive } from './exclusiveOperation';
import { failedPiece } from './failedPiece';
import { createOperationErrorTracker, localizeWarnings, type OperationErrorTracker } from './operationErrors';
import { repairLeftOpen } from './repairLeftOpen';
import type { KuraStoreState } from './storeTypes';

/** Diálogos y paneles que muestran el fallo de su operación dentro de sí (`OperationFailureAlert`). */
const DIALOG_SHOWS_FAILURE: ReadonlySet<string> = new Set(['svg', 'image', 'thread', 'mold', 'project', 'cut', 'splitForBed']);

type RefusalKind = 'info' | 'error';

export interface ActionOutcome {
  /** Último fallo o rechazo de una acción: lo lee quien la llamó sin interfaz (Command Bus). */
  operationErrors: OperationErrorTracker;
  /** La acción no hace nada: muestra por qué y lo registra. */
  refuse: (key: TranslationKey, options?: { params?: Record<string, string | number>; kind?: RefusalKind }) => void;
  /** La acción no hace nada y el motivo son los avisos del motor. */
  refuseWithWarnings: (warnings: readonly EngineWarning[]) => void;
  /** «Operación cancelada»: respuesta directa al usuario, siempre a la vista (no la tapa otro aviso). */
  noticeCancelled: () => void;
  /** Registra que se canceló, sin aviso: ya lo dio quien canceló (`cancelBusyOperation`). */
  noteCancelled: () => void;
  reportOperationError: (err: unknown) => void;
  /** true (y avisa) si hay una operación en curso o un arrastre sin confirmar. */
  rejectWhileLocked: () => boolean;
  runExclusive: RunExclusive;
}

export interface ActionOutcomeDeps {
  get: () => KuraStoreState;
  set: StoreApi<KuraStoreState>['setState'];
  tr: (key: TranslationKey, params?: Record<string, string | number>) => string;
  isLocked: () => boolean;
  waitForRelease: () => Promise<boolean>;
  setBusy: (name: string | null) => void;
  reportEngineWarnings: (warnings: readonly EngineWarning[]) => void;
}

export function createActionOutcome({ get, set, tr, isLocked, waitForRelease, setBusy, reportEngineWarnings }: ActionOutcomeDeps): ActionOutcome {
  const operationErrors = createOperationErrorTracker();
  const note = (key: TranslationKey, message: string, kind: RefusalKind = 'info') =>
    operationErrors.refuse({ message, code: refusalCode(key, kind) });

  const refuse: ActionOutcome['refuse'] = (key, { params, kind = 'info' } = {}) => {
    const message = tr(key, params);
    note(key, message, kind);
    get().addToast(message, kind);
  };
  const refuseWithWarnings = (warnings: readonly EngineWarning[]) => {
    reportEngineWarnings(warnings);
    const last = warnings.at(-1);
    if (last) operationErrors.refuse({ message: localizeWarnings(get().language, [last], get().unitSystem)[0], code: last.code });
  };

  const noteCancelled = () => note('store.operationCancelled', tr('store.operationCancelled'));
  const noticeCancelled = () => {
    noteCancelled();
    get().addToast(tr('store.operationCancelled'), 'info', undefined, { direct: true });
  };

  const reportOperationError = (err: unknown) => {
    // Cancelar no es un error: se dice como tal, también al bus.
    if (isEngineCancelled(err)) return noticeCancelled();
    // Malla abierta: el aviso ofrece reparar la pieza que falló; si ya se probó y no cerró, lo dice (también al bus).
    const piece = isRepairableMeshError(err) ? failedPiece(err, get().objects, get().selectedIds[0]) : undefined;
    const cannotRepair = repairLeftOpen(piece?.mesh);
    const message = operationErrors.record(err, get().language, cannotRepair ? tr('repair.leftOpen') : undefined);
    set({ lastOperationError: message, lastOperationEngineError: isEngineError(err) ? err : null });
    // Si el error pertenece a un diálogo abierto se muestra solo dentro de él (sin toast); queda en el historial.
    const inDialog = DIALOG_SHOWS_FAILURE.has(get().activeDialog ?? '');
    get().addToast(
      tr('toast.errorPrefix', { message }),
      'error',
      piece && !cannotRepair ? { label: tr('repair.action'), run: () => void get().repairObjectMesh(piece.id), targetIds: [piece.id], watch: 'mesh', repairs: true } : undefined,
      inDialog ? { historyOnly: true } : undefined,
    );
  };

  const rejectWhileLocked = () => {
    if (!isLocked()) return false;
    refuse('store.error.busy');
    return true;
  };

  const runExclusive = createExclusiveRunner({
    isLocked,
    waitForRelease,
    setBusy,
    onRejected: () => refuse('store.error.busy'),
    onError: reportOperationError,
  });

  return { operationErrors, refuse, refuseWithWarnings, noticeCancelled, noteCancelled, reportOperationError, rejectWhileLocked, runExclusive };
}
