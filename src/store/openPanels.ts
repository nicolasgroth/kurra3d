/**
 * @file src/store/openPanels.ts
 * @description Qué cuadros de parámetros están abiertos en este momento, sea cual sea el store que los lleva: los
 * diálogos y las acciones del panel derecho (store principal) y los paneles propios de Texto 3D, Asistentes, Patrón,
 * Repartir en placas y los agregados que se colocan sobre una cara.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useAssistantsPanel } from './assistantsPanel';
import { useCablePassPanel } from './cablePassPanel';
import { useText3DPanel } from './insertCatalog';
import { useKeyholePanel } from './keyholePanel';
import { useMagnetPanel } from './magnetPanel';
import { usePatternPanel } from './patternPanel';
import { usePlateArrangePanel } from './plateArrangePanel';
import { useScrewBossPanel } from './screwBossPanel';
import { useKuraStore } from './useKuraStore';

const OWN_PANELS: Record<string, { getState: () => { open: boolean } }> = {
  text3d: useText3DPanel,
  assistants: useAssistantsPanel,
  pattern: usePatternPanel,
  plateArrange: usePlateArrangePanel,
  magnet: useMagnetPanel,
  screwBoss: useScrewBossPanel,
  keyhole: useKeyholePanel,
  cablePass: useCablePassPanel,
};

/** Identificadores de los cuadros abiertos ahora. */
export function openPanels(): Set<string> {
  const { activeDialog, activeAction } = useKuraStore.getState();
  const open = new Set(Object.keys(OWN_PANELS).filter((id) => OWN_PANELS[id].getState().open));
  if (activeDialog) open.add(`dialog:${activeDialog}`);
  if (activeAction) open.add(`action:${activeAction}`);
  return open;
}
