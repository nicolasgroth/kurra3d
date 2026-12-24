/**
 * @file src/store/addonPlacement.ts
 * @description Lo común a colocar un agregado con clic (imán, torreta, ojo de cerradura, paso de cable): correr la
 * colocación sin cambiar la selección que había, armar el texto del aviso y dejar un solo aviso por panel que reemplaza al anterior.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t, type TranslationKey } from '../i18n';
import { applyHolesInfo, applyHolesLabelNow } from './holeScopeLabel';
import type { ToastMessage } from './storeTypes';
import { useKuraStore } from './useKuraStore';

const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * Corre `place` (que espera al Worker) y deja la selección como estaba. Mientras el Worker trabaja el usuario puede
 * seleccionar otra cosa o borrar piezas: la selección previa se restaura solo si al terminar quedó en la pieza recién
 * creada (lo que haría la colocación) o no cambió; si la cambió otro, se respeta. Nunca deja ids de piezas que ya no
 * existen.
 */
export async function placeKeepingSelection<T>(place: () => Promise<T | null>, createdId: (result: T) => string): Promise<T | null> {
  const { selectedIds: before, selectionByUser: beforeByUser } = useKuraStore.getState();
  const result = await place();
  const { selectedIds: now, objects } = useKuraStore.getState();
  const changedByPlacement = now === before || (result !== null && sameIds(now, [createdId(result)]));
  const base = changedByPlacement ? before : now;
  const alive = new Set(objects.map((o) => o.id));
  const next = base.filter((id) => alive.has(id));
  // Al volver a la selección de antes se recupera también su origen (si la había armado el usuario, sigue siéndolo).
  if (!sameIds(next, now)) useKuraStore.setState({ selectedIds: next, selectionByUser: changedByPlacement ? beforeByUser : useKuraStore.getState().selectionByUser });
  return result;
}

/**
 * Texto del aviso de colocación: «agregado», el botón que lo resta y, si hay, la advertencia resumida. Con dos o más piezas
 * seleccionadas el botón solo resta dentro de la selección y no alcanza al recién colocado: ahí no se nombra.
 */
export function placementText(placedKey: TranslationKey, name: string, warning: string | null | undefined): string {
  const s = useKuraStore.getState();
  const { available, fromSelection } = applyHolesInfo(s.objects, s.selectedIds);
  const reaches = available && !fromSelection;
  const next = reaches ? t(s.language, 'addon.placedNext', { button: applyHolesLabelNow(s) }) : null;
  return [t(s.language, placedKey, { name }), next, warning].filter(Boolean).join(' ');
}

/** Aviso de colocación de un panel: cada uno nuevo reemplaza al anterior, también en el histórico (no se acumulan «agregado» tras «agregado»). */
export function createPlacementToast(): (text: string, kind: ToastMessage['kind']) => void {
  let lastId: string | null = null;
  return (text, kind) => {
    const previous = lastId;
    if (previous) useKuraStore.getState().removeToastHistoryEntry(previous);
    lastId = useKuraStore.getState().addToast(text, kind);
  };
}
