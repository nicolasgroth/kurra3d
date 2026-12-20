/**
 * @file src/components/foco/useFocoWorkspace.ts
 * @description Enlaza únicamente el estado de presentación con el editor, sin reconstruir su Canvas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useEffect } from 'react';
import { useKuraStore } from '../../store/useKuraStore';
import type { TransformMode } from '../../types/kura';
import type { KuraStoreState } from '../../store/storeTypes';
import { viewModeOf } from '../../core/scene/viewMode';
import { useFocoLayout, type FocoMultiPanel } from '../../store/focoLayout';
import { cyclePiece } from '../../store/focoSelection';
import { subscribeRecentModels } from '../../store/recentModelImports';
import { useNarrowViewport } from '../measure/useNarrowViewport';

export function focusFocoPrecision(mode: TransformMode) {
  // Esperar el cambio de herramienta. Dar foco al grupo deja disponibles N y M/R/S.
  requestAnimationFrame(() => {
    const dock = document.querySelector<HTMLElement>('.foco-dock');
    const target = dock?.getClientRects().length ? dock : document.getElementById(`kura-precision-${mode}`);
    target?.focus({ preventScroll: true });
  });
}

export function revealFocoScene() {
  const state = useKuraStore.getState();
  if (state.leftSidebarMode === 'hidden') state.setLeftSidebarMode('full');
  useFocoLayout.setState({ scene: true });
}

export function toggleScenePanel() {
  const state = useKuraStore.getState();
  const layout = useFocoLayout.getState();
  if (!layout.enabled) { state.toggleLeftSidebar(); return; }
  if (layout.scene && state.leftSidebarMode === 'full') useFocoLayout.setState({ scene: false });
  else revealFocoScene();
}

export function useFocoDesktop() {
  const enabled = useFocoLayout(s => s.enabled);
  const narrow = useNarrowViewport();
  const zen = useKuraStore(s => s.uiDensity === 'zen');
  return enabled && !narrow && !zen;
}

export function plateContext(s: KuraStoreState) {
  return !s.selectedIds.length && (s.objects.length > 0 || s.plates.length > 0)
    && viewModeOf(s.layout, s.freeView) === 'print';
}

/** La ficha inferior consulta una cama sin cancelar una herramienta o edición en curso. */
export function inspectFocoPlate() {
  const s = useKuraStore.getState();
  if (s.activeAction || s.activeDialog || s.activeTool !== 'select' || s.busyOperation) return;
  if (s.projectPanelPin) useKuraStore.setState({ projectPanelPin: null });
  if (s.rightCollapsed) s.toggleRightInspector();
  if (s.selectedIds.length) s.setSelection([]);
}

/** Abrir desde el visor solo presenta los controles. Una operación necesita otro clic. */
export function openFocoMultiPanel(panel: FocoMultiPanel) {
  const s = useKuraStore.getState();
  if (s.selectedIds.length < 2) return;
  if (s.rightCollapsed) s.toggleRightInspector();
  if (s.projectPanelPin) useKuraStore.setState({ projectPanelPin: null });
  useFocoLayout.setState({ multiPanel: panel });
  requestAnimationFrame(() => {
    const trigger = document.querySelector<HTMLButtonElement>(`[data-foco-section="${panel}"]`);
    trigger?.focus({ preventScroll: true });
    trigger?.scrollIntoView?.({ block: 'nearest' });
  });
}

// Al seleccionar varias piezas o consultar una cama se usa el inspector contextual.
export function requiresInspector(s: KuraStoreState) {
  return Boolean(s.activeAction) || s.activeTool !== 'select' || s.selectedIds.length > 1 || s.activeDialog === 'cut' || plateContext(s);
}

export function toggleFocoInspector() {
  const state = useKuraStore.getState();
  if (requiresInspector(state)) {
    state.toggleRightInspector();
    return;
  }
  const open = useFocoLayout.getState().inspector && !state.rightCollapsed;
  if (state.rightCollapsed) state.toggleRightInspector();
  if (state.projectPanelPin) useKuraStore.setState({ projectPanelPin: null });
  useFocoLayout.setState({ inspector: !open });
}

export function useFocoWorkspace() {
  // Un guardado puede terminar después de cambiar de diseño. Mantener los
  // avisos de borrado mientras viva la aplicación no abre la base de datos.
  useEffect(subscribeRecentModels, []);
  const desktop = useFocoDesktop();
  const scene = useFocoLayout(s => s.scene);
  const labels = useFocoLayout(s => s.labels);
  const inspector = useFocoLayout(s => s.inspector);
  const left = useKuraStore(s => s.leftSidebarMode === 'full');
  const right = useKuraStore(s => !s.rightCollapsed);
  const needsPanel = useKuraStore(requiresInspector);
  useEffect(() => {
    if (!desktop) return;
    // Acciones que piden los paneles completos desde otros lugares (F2, F3, Proyecto, etc.).
    return useKuraStore.subscribe((s, prev) => {
      let changed = s.activeTool !== prev.activeTool || s.activeAction !== prev.activeAction || s.projectDraftId !== prev.projectDraftId;
      if (s.selectedIds !== prev.selectedIds) {
        // Invertir base y herramienta cambia el orden, pero conserva el conjunto.
        const ids = new Set(s.selectedIds);
        if (ids.size !== prev.selectedIds.length || prev.selectedIds.some(id => !ids.has(id))) {
          changed = true;
        }
      }
      if (changed) {
        useFocoLayout.setState({ multiPanel: null, groupMode: 'translate' });
        if (s.projectPanelPin && s.projectPanelPin === prev.projectPanelPin) useKuraStore.setState({ projectPanelPin: null });
      }
      if (s.renameRequest !== prev.renameRequest || s.searchFocusRequest !== prev.searchFocusRequest) {
        useFocoLayout.setState({ scene: true });
      }
      if (s.projectPanelPin && s.projectPanelPin !== prev.projectPanelPin) {
        useFocoLayout.setState({ inspector: true });
      } else if (s.transformFocus && s.transformFocus !== prev.transformFocus) {
        useFocoLayout.setState({ inspector: false, multiPanel: s.selectedIds.length > 1 ? 'group' : null, groupMode: s.transformFocus });
      }
    });
  }, [desktop]);

  useEffect(() => {
    if (!desktop) return;
    let last = -Infinity;
    const onWheel = (event: WheelEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || !event.deltaY ||
          !(event.target instanceof HTMLCanvasElement) || !event.target.closest('.kura-viewport-canvas')) return;
      const state = useKuraStore.getState();
      if (state.objects.length < 2 || state.activeDialog || state.commandPaletteOpen ||
          document.querySelector('dialog[open], [aria-modal="true"]')) return;
      event.preventDefault();
      event.stopPropagation();
      // No desmontar un campo en edición. Un clic fuera o Intro lo confirma.
      if (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]') ||
          document.querySelector('.foco-dock:not([hidden]) .foco-transform:not([hidden]) :is([aria-invalid="true"], [role="alert"])')) return;
      if (event.timeStamp - last < 180) return;
      last = event.timeStamp;
      cyclePiece(event.deltaY < 0 ? -1 : 1);
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: false });
    return () => window.removeEventListener('wheel', onWheel, true);
  }, [desktop]);

  const fullInspector = needsPanel || (inspector && right);
  return { desktop, labels: desktop && labels, scene: desktop && scene && left, fullInspector };
}
