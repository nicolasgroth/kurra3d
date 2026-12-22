/**
 * @file src/store/pendingCancel.ts
 * @description Cancelación pedida en un tramo sin tarea que cortar (lote J). Una operación de varias tareas del motor
 * pasa unos instantes entre una y otra sin tarea viva: si el usuario confirma ahí, la cancelación queda pendiente para
 * esa operación (identidad nombre + inicio) y se aplica en su próximo punto cancelable (la tarea siguiente no corre).
 * Si la operación termina sin pasar por otro punto, se avisa con honestidad que terminó antes de poder cancelarse
 * (nunca «Operación cancelada»). Una cancelación ya aplicada no se vuelve a dejar pendiente.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { BusyProgress } from './storeTypes';

/** Identidad de una operación en el cuadro: nombre + inicio (null sin cuadro). */
export const progressKey = (p: Pick<BusyProgress, 'name' | 'startedAt'> | null | undefined): string | null =>
  p ? `${p.name}:${p.startedAt}` : null;

export interface PendingCancel {
  /** Deja la cancelación pendiente para `key`; false si esa operación ya se canceló (no hay nada más que pedir). */
  defer: (key: string) => boolean;
  /** Anota que la operación `key` ya se cortó (un segundo pedido no queda pendiente). */
  markCancelled: (key: string | null) => void;
  /** ¿Hay una cancelación pendiente para `key`? La consume (se aplica una sola vez). */
  take: (key: string | null) => boolean;
  /** Tras cada cambio del store: si la operación pendiente ya no está en el cuadro, terminó sin poder cortarse. */
  settle: (currentKey: string | null) => void;
}

/** `onTooLate` avisa que la operación pendiente terminó antes de poder cancelarse. */
export function createPendingCancel(onTooLate: () => void): PendingCancel {
  let pending: string | null = null;
  let cancelled: string | null = null;
  return {
    defer: (key) => {
      if (cancelled === key) return false;
      pending = key;
      return true;
    },
    markCancelled: (key) => {
      cancelled = key;
      if (pending === key) pending = null;
    },
    take: (key) => {
      if (pending === null || pending !== key) return false;
      pending = null;
      cancelled = key;
      return true;
    },
    settle: (currentKey) => {
      if (pending === null || pending === currentKey) return;
      pending = null;
      onTooLate();
    },
  };
}
