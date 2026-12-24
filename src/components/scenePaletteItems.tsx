/**
 * @file src/components/scenePaletteItems.tsx
 * @description Entradas de la paleta de comandos del grupo «Disposición y piezas»: cambiar entre Foco y
 * Clásico (F8), pieza siguiente/anterior (N / Mayús+N), mostrar u ocultar piezas (O) y buscar pieza (F3). Son acciones
 * que ya existían: aquí solo se exponen, reutilizando el store y el puente con `App`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { ArrowLeft, ArrowRight, LayoutPanelLeft, ListTree, Search } from 'lucide-react';
import { t } from '../i18n';
import { LAYOUT_SHORTCUT } from '../store/keyboardShortcuts';
import { useFocoLayout } from '../store/focoLayout';
import { cyclePiece } from '../store/focoSelection';
import { useKuraStore } from '../store/useKuraStore';
import type { LanguageCode } from '../types/kura';
import { revealFocoScene, toggleScenePanel } from './foco/useFocoWorkspace';
import { sceneUi } from './shell/sceneUiBridge';
import { runSceneSearch } from './useFunctionKeys';
import type { ActionPaletteItem } from './actionPaletteItems';

/** Mismo ítem local que las demás entradas de la paleta (`actionPaletteItems`). */
export type ScenePaletteItem = ActionPaletteItem;

/** Cierra la paleta antes de mover la selección: `cyclePiece` no actúa con la paleta abierta. */
const afterClosingPalette = (fn: () => void) => () => {
  useKuraStore.getState().setCommandPaletteOpen(false);
  fn();
};

export function scenePaletteItems(language: LanguageCode, objectCount: number): ScenePaletteItem[] {
  const category = t(language, 'layoutPalette.group');
  const base = { category, kind: 'local' as const };
  const noParts = objectCount === 0 ? { unavailable: t(language, 'layoutPalette.noParts') } : {};
  return [
    {
      ...base, id: 'layout-toggle', shortcut: LAYOUT_SHORTCUT, icon: <LayoutPanelLeft size={15} />,
      label: t(language, 'layoutPalette.layout.toggle'),
      keywords: `layout-toggle ${t(language, 'layoutPalette.layout.keywords')}`,
      run: () => useFocoLayout.getState().switchLayout(),
    },
    {
      ...base, id: 'scene-next-piece', shortcut: 'N', icon: <ArrowRight size={15} />, ...noParts,
      label: t(language, 'foco.nextHelp'), keywords: `scene-next-piece ${t(language, 'layoutPalette.next.keywords')}`,
      run: afterClosingPalette(() => cyclePiece(1)),
    },
    {
      ...base, id: 'scene-previous-piece', shortcut: 'Shift+N', icon: <ArrowLeft size={15} />, ...noParts,
      label: t(language, 'foco.previousHelp'), keywords: `scene-previous-piece ${t(language, 'layoutPalette.previous.keywords')}`,
      run: afterClosingPalette(() => cyclePiece(-1)),
    },
    {
      ...base, id: 'scene-toggle-list', shortcut: 'O', icon: <ListTree size={15} />,
      label: t(language, 'foco.listHelp'), keywords: `scene-toggle-list ${t(language, 'layoutPalette.list.keywords')}`,
      run: afterClosingPalette(() => (sceneUi()?.showScene ?? toggleScenePanel)()),
    },
    {
      ...base, id: 'scene-search', shortcut: 'F3', icon: <Search size={15} />,
      label: t(language, 'dialog.shortcuts.find'), keywords: `scene-search ${t(language, 'layoutPalette.search.keywords')}`,
      run: afterClosingPalette(() => runSceneSearch({ revealLeftPanel: sceneUi()?.revealLeftPanel ?? revealFocoScene })),
    },
  ];
}
