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
import { repairLeftOpen } from './repairLeftOpen';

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
 * Pieza abierta que hizo fallar la operación, para ofrecer repararla: la única que hubo o, si fueron varias, una que no
 * esté cerrada; entre ellas, antes las que Reparar todavía no probó y, de esas, la seleccionada. Si no se sabe con qué
 * piezas se trabajó, la seleccionada, salvo que Reparar ya haya fallado con ella.
 */
export function failedPiece(error: unknown, objects: readonly SceneObject[], selectedId: string | undefined): SceneObject | undefined {
  const ids = typeof error === 'object' && error !== null ? involved.get(error) : undefined;
  const used = objects.filter((o) => ids?.includes(o.id));
  const open = used.length === 1 ? used : used.filter((o) => !o.stats.isManifold);
  const untried = (open.length > 0 ? open : ids ? used : objects.filter((o) => o.id === selectedId)).filter((o) => !repairLeftOpen(o.mesh));
  return untried.find((o) => o.id === selectedId) ?? (open.length > 0 ? untried[0] ?? open[0] : undefined);
}
