/** Enlaza únicamente el estado de presentación con el editor, sin reconstruir su Canvas. */
import { useEffect } from 'react';
import { useKuraStore } from '../../store/useKuraStore';
import type { KuraStoreState } from '../../store/storeTypes';
import { useFocoLayout } from '../../store/focoLayout';
import { cyclePiece } from '../../store/focoSelection';
import { useNarrowViewport } from '../measure/useNarrowViewport';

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

// Las operaciones y la selección múltiple necesitan el inspector de Clásico.
export function requiresInspector(s: KuraStoreState) {
  return Boolean(s.activeAction) || s.activeTool !== 'select' || s.selectedIds.length > 1 || s.activeDialog === 'cut';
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
  const narrow = useNarrowViewport();
  const enabled = useFocoLayout(s => s.enabled);
  const scene = useFocoLayout(s => s.scene);
  const labels = useFocoLayout(s => s.labels);
  const inspector = useFocoLayout(s => s.inspector);
  const zen = useKuraStore(s => s.uiDensity === 'zen');
  const left = useKuraStore(s => s.leftSidebarMode === 'full');
  const right = useKuraStore(s => !s.rightCollapsed);
  const needsPanel = useKuraStore(requiresInspector);
  const desktop = enabled && !narrow && !zen;
  useEffect(() => {
    if (!desktop) return;
    // Acciones que piden los paneles completos desde otros lugares (F2, F3, Proyecto, etc.).
    return useKuraStore.subscribe((s, prev) => {
      if (s.renameRequest !== prev.renameRequest || s.searchFocusRequest !== prev.searchFocusRequest) {
        useFocoLayout.setState({ scene: true });
      }
      if (s.projectPanelPin && s.projectPanelPin !== prev.projectPanelPin) {
        useFocoLayout.setState({ inspector: true });
      } else if (s.transformFocus && s.transformFocus !== prev.transformFocus) {
        useFocoLayout.setState({ inspector: false });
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
