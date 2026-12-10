/**
 * @file src/store/importOfferNotices.ts
 * @description Avisos de agrupación al importar (placas del laminador, conjuntos) y su convivencia con la advertencia
 * de malla abierta. La regla del emergente único (`uiSlice.addToast`) deja a la vista un solo aviso: si la oferta
 * «Convertir en placas» llegara después de la advertencia, la taparía. Por eso, cuando hay oferta y malla abierta, se
 * muestra un solo emergente de advertencia que nombra las dos cosas, con «Convertir en placas» como acción y la
 * reparación como segunda acción (criterio 13 del lote fix/repartir-partes-juntas).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { OpenMeshNotice } from './importResultNotices';
import type { ToastAction } from './storeTypes';

type AddToast = (
  text: string, kind?: 'info' | 'success' | 'warning' | 'error', action?: ToastAction,
  options?: { secondaryAction?: ToastAction; objectIds?: readonly string[] },
) => unknown;

/** Texto del emergente único: el aviso de placas y el de malla abierta (clave i18n `importReal.platesWithOpenMesh`). */
type CombineNotices = (plates: string, openMesh: string) => string;

/**
 * Muestra los avisos de agrupación (`notices`, con la oferta de placas de cada uno en `offers`) y la advertencia de
 * malla abierta (`openMesh`, si quedó pendiente): junto a la primera oferta, con el texto de `combine`, o sola (antes)
 * si no hay ninguna.
 */
export function showGroupingNotices(
  notices: readonly string[],
  offers: ReadonlyMap<number, ToastAction>,
  openMesh: OpenMeshNotice | null,
  addToast: AddToast,
  combine: CombineNotices,
): void {
  let pending = openMesh;
  // Sin oferta, la advertencia sale primero, como siempre (los informativos que siguen no la desplazan).
  if (pending && offers.size === 0) {
    addToast(pending.text, 'warning', pending.action, { objectIds: pending.objectIds });
    pending = null;
  }
  notices.forEach((notice, i) => {
    const offer = offers.get(i);
    if (offer && pending) {
      addToast(combine(notice, pending.text), 'warning', offer, { ...(pending.action ? { secondaryAction: pending.action } : {}), objectIds: pending.objectIds });
      pending = null;
      return;
    }
    addToast(notice, 'info', offer);
  });
  if (pending) addToast(pending.text, 'warning', pending.action, { objectIds: pending.objectIds });
}
