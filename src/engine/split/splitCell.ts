/**
 * @file src/engine/split/splitCell.ts
 * @description Tipos comunes de "dividir para imprimir": la celda de la rejilla de cortes, su clave y la pieza en
 * construcción (`SplitBody`). Los comparten la separación en cuerpos (`splitBodies.ts`), los solapes
 * (`splitOverlaps.ts`) y el descarte de astillas (`splitSlivers.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';

/** Índices (x, y, z) de una celda de la rejilla. */
export type Cell = [number, number, number];
export const cellKey = (c: Cell) => c.join(',');

/** Pieza en construcción: cuerpo, su celda, sólidos a sumar/restar y etiquetas. */
export interface SplitBody {
  id: number;
  cell: Cell;
  /** Celdas de los fragmentos que absorbió (`splitBodies.ts`): la pieza también ocupa esas celdas. */
  extraCells?: Cell[];
  code: string;
  m: Manifold;
  adds: Manifold[];
  subs: Manifold[];
  labels: string[];
}

/** Quita `b` del índice por celda (borra la entrada si la celda queda vacía). */
export function dropFromCell(byCell: Map<string, number[]>, b: SplitBody): void {
  const list = byCell.get(cellKey(b.cell));
  if (!list) return;
  const i = list.indexOf(b.id);
  if (i >= 0) list.splice(i, 1);
  if (list.length === 0) byCell.delete(cellKey(b.cell));
}
