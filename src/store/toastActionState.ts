/**
 * @file src/store/toastActionState.ts
 * @description Validez de la acción de un aviso: un aviso con acción no caduca solo mientras la acción siga
 * siendo aplicable, y en el historial su botón queda operable o deshabilitado con el motivo (ya aplicada,
 * el objeto ya no existe, la escena cambió). También construye la acción «Deshacer» que solo vale mientras
 * no haya otro cambio después del aviso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../types/kura';
import { repairLeftOpen } from './repairLeftOpen';
import type { ToastAction } from './storeTypes';

/** Motivo por el que una acción ya no se puede ejecutar; `null` = aplicable. */
export type ToastActionBlock = 'applied' | 'gone' | 'stale' | 'repairFailed' | null;

type ObjectIndex = ReadonlyMap<string, Pick<SceneObject, 'mesh' | 'scale' | 'rotation'>>;

/** Índice id → objeto para evaluar las acciones. */
export function indexObjects(objects: readonly SceneObject[]): ObjectIndex {
  return new Map(objects.map((o) => [o.id, o]));
}

/** Guarda el valor vigilado (malla, escala o giro) de cada objeto al emitir el aviso; uno que vuelve conserva el suyo. */
export function snapshotWatch(action: ToastAction, objects: ObjectIndex): ToastAction {
  if (!action.watch || !action.targetIds || action.watched) return action;
  const key = action.watch;
  const watched = new Map<string, unknown>();
  for (const id of action.targetIds) {
    const o = objects.get(id);
    if (o) watched.set(id, o[key]);
  }
  return { ...action, watched };
}

/** Es una reparación y ninguna de las mallas que siguen como al salir el aviso se puede cerrar: ya se probó con todas. */
export function repairAlreadyFailed(action: ToastAction, objects: ObjectIndex): boolean {
  if (!action.repairs) return false;
  const pending = (action.targetIds ?? []).filter((id) => objects.has(id) && (!action.watched || objects.get(id)!.mesh === action.watched.get(id)));
  return pending.length > 0 && pending.every((id) => repairLeftOpen(objects.get(id)!.mesh));
}

/** Mismo valor vigilado: la misma malla, o la misma escala o giro (se comparan por números: deshacer copia los vectores). */
const sameWatched = (a: unknown, b: unknown): boolean =>
  a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));

export function toastActionBlock(action: ToastAction, applied: boolean, objects: ObjectIndex): ToastActionBlock {
  // Antes que «ya se aplicó»: la reparación pulsada en este aviso también pudo fallar.
  if (repairAlreadyFailed(action, objects)) return 'repairFailed';
  if (applied) return 'applied';
  const alive = action.targetIds?.filter((id) => objects.has(id)) ?? null;
  if (alive && action.targetIds!.length > 0 && alive.length === 0) return 'gone';
  // La malla, la escala o el giro ya cambió en todos (se reparó, se escaló o giró a mano…): ya no hace falta.
  if (alive && action.watch && action.watched && alive.every((id) => !sameWatched(objects.get(id)![action.watch!], action.watched!.get(id)))) return 'stale';
  if (action.applicable && !action.applicable()) return 'stale';
  return null;
}

/** El aviso queda a la vista hasta que el usuario lo cierre: tiene una acción no transitoria aún aplicable. */
export function toastIsSticky(actions: readonly ToastAction[], objects: ObjectIndex): boolean {
  return actions.some((a) => !a.transient && toastActionBlock(a, false, objects) === null);
}

/** Clave i18n del motivo mostrado junto al botón deshabilitado. */
export const TOAST_BLOCK_KEY: Record<Exclude<ToastActionBlock, null>, string> = {
  applied: 'ux7.toast.applied',
  gone: 'ux7.toast.gone',
  stale: 'ux7.toast.stale',
  repairFailed: 'ux7.toast.repairFailed',
};

/**
 * «Deshacer» de un aviso: vale mientras el último paso del historial siga siendo el de este aviso. Con `persistent`
 * el aviso no caduca solo mientras siga valiendo (operaciones largas: el usuario puede volver minutos después).
 */
export function undoToastAction(label: string, getPast: () => readonly unknown[], undo: () => void, persistent = false, closeOnUndo = false): ToastAction {
  const past = getPast();
  const step = past[past.length - 1];
  const depth = past.length;
  return {
    label,
    run: undo,
    transient: !persistent,
    ...(closeOnUndo ? { closeOnUndo } : {}),
    applicable: () => {
      const now = getPast();
      return now.length === depth && now[now.length - 1] === step;
    },
  };
}
