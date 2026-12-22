/**
 * @file src/components/contextPanel/usePinnedProjectEscape.ts
 * @description Esc del panel «Proyecto» fijado con el botón de la barra: con el foco en el panel o en ese botón lo
 * cierra por la cadena común (`usePanelEscape`), suelta `projectPanelPin` y devuelve el foco al botón.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { RefObject } from 'react';
import { isProjectPinned } from '../../store/panelContext';
import { useKuraStore } from '../../store/useKuraStore';
import { focusWithRing } from '../shell/focusRing';
import { usePanelEscape } from '../shell/usePanelEscape';
import { focusViewer } from '../toastFocus';

function close(): void {
  useKuraStore.getState().closeProjectPanel();
  focusWithRing(document.querySelector<HTMLElement>('.kura-project-trigger'));
  // Botón fuera de la vista (barra plegada en «Más»): al visor, nunca al cuerpo.
  if (!document.activeElement?.closest('.kura-project-trigger')) focusViewer();
}

/** Devuelve si el panel «Proyecto» está fijado y a la vista. */
export function usePinnedProjectEscape(panelRef: RefObject<HTMLElement | null>): boolean {
  const pinned = useKuraStore((s) => !s.rightCollapsed && isProjectPinned(s));
  // El botón está en la barra, fuera del panel: se acepta también con el foco en él.
  usePanelEscape(panelRef, close, { level: 'panel', outside: 'projectButton', enabled: pinned });
  return pinned;
}
