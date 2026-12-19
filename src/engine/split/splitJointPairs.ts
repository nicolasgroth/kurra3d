/**
 * @file src/engine/split/splitJointPairs.ts
 * @description Parejas candidatas a unión de "dividir para imprimir": cada pieza con cada vecina del lado positivo de
 * un plano de la rejilla. Una pieza que absorbió fragmentos (`splitBodies.ts`) ocupa también las celdas de esos
 * fragmentos (`SplitBody.extraCells`), y sus contactos desde ahí también son uniones: antes solo se miraba la celda
 * propia y esas caras quedaban sin unión (piezas en conjuntos sueltos). La comparten la ejecución (`splitExecute.ts`)
 * y el conteo del plan (`splitOccupancy.ts`), para que ambos cuenten lo mismo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cellKey, type Cell, type SplitBody } from './splitCell';

/** Pareja candidata: `low` bajo el plano `a` de índice `highCell[a]`, `high` sobre él. */
export interface JointPair {
  low: SplitBody;
  high: SplitBody;
  /** Eje (0, 1, 2) del plano. */
  a: number;
  /** Primera celda de `high` (en orden de búsqueda) donde se tocan: da el índice del plano. */
  highCell: Cell;
  /** Celdas de `high` sobre el plano donde la pareja se encuentra (para recortar la cara de unión). */
  highCells: Cell[];
}

/** Celdas que ocupa una pieza: la propia primero y luego las de los fragmentos absorbidos. */
export const cellsOf = (b: SplitBody): Cell[] => [b.cell, ...(b.extraCells ?? [])];

/**
 * Parejas en el orden de siempre (pieza baja según `order`, eje X → Y → Z, vecinas de la celda propia en el orden de
 * `byCell`); las que solo aparecen por celdas absorbidas van después de las de la celda propia de cada pieza y eje.
 * Una pareja por pieza baja, pieza alta y plano.
 */
export function jointPairs(order: SplitBody[], bodies: Map<number, SplitBody>, byCell: Map<string, number[]>): JointPair[] {
  // Ocupantes de cada celda: los de `byCell` (celda propia) y después los que llegaron al absorber un fragmento
  const extra = new Map<string, number[]>();
  for (const b of order) {
    for (const c of b.extraCells ?? []) {
      const k = cellKey(c);
      const list = extra.get(k);
      if (list) list.push(b.id);
      else extra.set(k, [b.id]);
    }
  }
  const occupants = (c: Cell) => [...(byCell.get(cellKey(c)) ?? []), ...(extra.get(cellKey(c)) ?? [])];
  const out: JointPair[] = [];
  for (const low of order) {
    for (let a = 0; a < 3; a++) {
      const seen = new Map<string, JointPair>();
      for (const lc of cellsOf(low)) {
        const hc = [...lc] as Cell;
        hc[a]++;
        for (const hid of occupants(hc)) {
          if (hid === low.id) continue;
          const k = `${hid}|${hc[a]}`;
          const known = seen.get(k);
          if (known) {
            if (!known.highCells.some((c) => cellKey(c) === cellKey(hc))) known.highCells.push(hc);
            continue;
          }
          const pair: JointPair = { low, high: bodies.get(hid)!, a, highCell: hc, highCells: [hc] };
          seen.set(k, pair);
          out.push(pair);
        }
      }
    }
  }
  return out;
}
