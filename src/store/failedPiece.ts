/**
 * @file src/store/failedPiece.ts
 * @description Qué pieza hizo fallar una operación del motor. El error solo dice que una malla está abierta; aquí se anota con qué
 * piezas se llamó al motor para que el aviso ofrezca reparar esa y no la que está seleccionada (un comando puede trabajar
 * sobre otra).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../types/kura';

/** Piezas con que se pidió la tarea que falló con ese error. */
const involved = new WeakMap<object, readonly string[]>();

const isPiece = (value: unknown): value is SceneObject =>
  typeof value === 'object' && value !== null && 'id' in value && 'mesh' in value;

/** Piezas de los argumentos de una tarea del motor: sueltas (`obj`, `target`) o en listas (`objects`, `tools`, `solids`). */
export function piecesOf(args: object): string[] {
  return Object.values(args).flatMap((value: unknown) => (Array.isArray(value) ? value : [value])).filter(isPiece).map((piece) => piece.id);
}

/** Anota las piezas de la tarea que falló con `error`. */
export function noteFailedPieces(error: unknown, pieces: readonly string[]): void {
  if (typeof error === 'object' && error !== null && pieces.length > 0) involved.set(error, pieces);
}

/**
 * Pieza que tiene la malla abierta: la única de la operación o, si hubo varias, la única que no está cerrada. Si no se
 * puede saber, la seleccionada (`sure: false`): sirve para ofrecer Reparar, no para afirmar algo de ella.
 */
export function failedPiece(error: unknown, objects: readonly SceneObject[], selectedId: string | undefined): { piece: SceneObject | undefined; sure: boolean } {
  const ids = typeof error === 'object' && error !== null ? involved.get(error) : undefined;
  const used = objects.filter((o) => ids?.includes(o.id));
  const candidates = used.length === 1 ? used : used.filter((o) => !o.stats.isManifold);
  if (candidates.length === 1) return { piece: candidates[0], sure: true };
  const pool = ids ? used : objects;
  return { piece: pool.find((o) => o.id === selectedId), sure: false };
}
