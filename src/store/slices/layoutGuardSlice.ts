/**
 * @file src/store/slices/layoutGuardSlice.ts
 * @description Acciones que solo tienen sentido sobre la cama de una placa (apoyar, centrar y distribuir en cama,
 * ajustar a la impresora, mover a placa): fuera de la vista Imprimir (Armado y Libre) se rechazan en el punto de
 * ejecución con un aviso que dice por qué, sin cambiar nada. Así teclado (L), menús, paleta, inspector y MCP se
 * comportan igual, además de los controles que ya salen deshabilitados con el motivo (`plateToolBlockReason`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { plateToolBlockReason } from '../../core/scene/viewMode';
import type { StoreContext } from '../storeContext';
import type { KuraStoreState } from '../storeTypes';

export function createLayoutGuardSlice(ctx: StoreContext, inner: Partial<KuraStoreState>): Partial<KuraStoreState> {
  const { get, refuse } = ctx;
  /** true (y avisa) si la vista actual no admite acciones de cama. */
  const blocked = (): boolean => {
    const reason = plateToolBlockReason(get().layout);
    if (!reason) return false;
    refuse(reason);
    return true;
  };
  return {
    dropObjectToBed: (id, recordHistory) => {
      if (blocked()) return;
      inner.dropObjectToBed!(id, recordHistory);
    },
    dropObjectsToBed: (ids) => (blocked() ? [] : inner.dropObjectsToBed!(ids)),
    centerObjectOnBed: (id, recordHistory) => {
      if (blocked()) return;
      inner.centerObjectOnBed!(id, recordHistory);
    },
    centerSelectionOnBed: (ids) => (blocked() ? false : inner.centerSelectionOnBed!(ids)),
    openFitToBed: (ids) => (blocked() ? false : inner.openFitToBed!(ids)),
    alignSelectedObjects: (mode) => (mode === 'arrange_grid' && blocked() ? null : inner.alignSelectedObjects!(mode)),
    moveToPlate: (plateId, ids) => (blocked() ? 0 : inner.moveToPlate!(plateId, ids)),
    // «Disponer grupo» escribe la pose viva: fuera de Imprimir se cambia de vista con el selector, no con este control.
    arrangeSplitGroup: (id, mode) => (blocked() ? false : inner.arrangeSplitGroup!(id, mode)),
  };
}
