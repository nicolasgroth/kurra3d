/**
 * @file src/store/openPanels.ts
 * @description Qué cuadros de parámetros están abiertos en este momento, sea cual sea el store que los lleva: los
 * diálogos y las acciones del panel derecho (store principal) y los paneles propios de Texto 3D, Asistentes, Patrón,
 * Repartir en placas y los agregados que se colocan sobre una cara.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { EXCLUSIVE_PANELS } from './insertCatalog';
import { usePatternPanel } from './patternPanel';
import { usePlateArrangePanel } from './plateArrangePanel';
import { useKuraStore } from './useKuraStore';

const OWN_PANELS: ReadonlyArray<{ id: string; store: { getState: () => { open: boolean } } }> = [
  ...EXCLUSIVE_PANELS,
  { id: 'pattern', store: usePatternPanel },
  { id: 'plateArrange', store: usePlateArrangePanel },
];

/** Identificadores de los cuadros abiertos ahora. */
export function openPanels(): Set<string> {
  const { activeDialog, activeAction, commandPaletteOpen } = useKuraStore.getState();
  const open = new Set(OWN_PANELS.filter(({ store }) => store.getState().open).map(({ id }) => id));
  if (activeDialog) open.add(`dialog:${activeDialog}`);
  if (activeAction) open.add(`action:${activeAction}`);
  if (commandPaletteOpen) open.add('palette');
  return open;
}
