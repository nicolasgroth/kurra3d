/**
 * @file src/components/scenePaletteItems.tsx
 * @description Entradas de la paleta de comandos del grupo «Disposición y piezas» (lote M, F-02): cambiar entre Foco y
 * Clásico (F8), pieza siguiente/anterior (N / Mayús+N), mostrar u ocultar piezas (O) y buscar pieza (F3). Son acciones
 * que ya existían: aquí solo se exponen, reutilizando el store y el puente con `App`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { ArrowLeft, ArrowRight, LayoutPanelLeft, ListTree, Search } from 'lucide-react';
import { t } from '../i18n';
import { useFocoLayout } from '../store/focoLayout';
import { cyclePiece } from '../store/focoSelection';
import { useKuraStore } from '../store/useKuraStore';
import type { LanguageCode } from '../types/kura';
import { revealFocoScene, toggleScenePanel } from './foco/useFocoWorkspace';
import { sceneUi } from './shell/sceneUiBridge';
import { runSceneSearch } from './useFunctionKeys';

export interface ScenePaletteItem {
  id: string;
  label: string;
  category: string;
  keywords: string;
  shortcut?: string;
  kind: 'local';
  icon: React.ReactNode;
  run: () => void;
  unavailable?: string;
}

/** Cierra la paleta antes de mover la selección: `cyclePiece` no actúa con la paleta abierta. */
const afterClosingPalette = (fn: () => void) => () => {
  useKuraStore.getState().setCommandPaletteOpen(false);
  fn();
};

export function scenePaletteItems(language: LanguageCode, layoutEnabled: boolean, objectCount: number): ScenePaletteItem[] {
  const category = t(language, 'loteMPaleta.group');
  const base = { category, kind: 'local' as const };
  const noParts = objectCount === 0 ? { unavailable: t(language, 'loteMPaleta.noParts') } : {};
  return [
    {
      ...base, id: 'layout-toggle', shortcut: 'F8', icon: <LayoutPanelLeft size={15} />,
      label: t(language, layoutEnabled ? 'loteMPaleta.layout.toClassic' : 'loteMPaleta.layout.toFoco'),
      keywords: `layout-toggle ${t(language, 'loteMPaleta.layout.keywords')}`,
      run: () => useFocoLayout.getState().switchLayout(),
    },
    {
      ...base, id: 'scene-next-piece', shortcut: 'N', icon: <ArrowRight size={15} />, ...noParts,
      label: t(language, 'loteMPaleta.next'), keywords: `scene-next-piece ${t(language, 'loteMPaleta.next.keywords')}`,
      run: afterClosingPalette(() => cyclePiece(1)),
    },
    {
      ...base, id: 'scene-previous-piece', shortcut: 'Shift+N', icon: <ArrowLeft size={15} />, ...noParts,
      label: t(language, 'loteMPaleta.previous'), keywords: `scene-previous-piece ${t(language, 'loteMPaleta.previous.keywords')}`,
      run: afterClosingPalette(() => cyclePiece(-1)),
    },
    {
      ...base, id: 'scene-toggle-list', shortcut: 'O', icon: <ListTree size={15} />,
      label: t(language, 'loteMPaleta.list'), keywords: `scene-toggle-list ${t(language, 'loteMPaleta.list.keywords')}`,
      run: afterClosingPalette(() => (sceneUi()?.showScene ?? toggleScenePanel)()),
    },
    {
      ...base, id: 'scene-search', shortcut: 'F3', icon: <Search size={15} />,
      label: t(language, 'loteMPaleta.search'), keywords: `scene-search ${t(language, 'loteMPaleta.search.keywords')}`,
      run: afterClosingPalette(() => runSceneSearch({ revealLeftPanel: sceneUi()?.revealLeftPanel ?? revealFocoScene })),
    },
  ];
}
