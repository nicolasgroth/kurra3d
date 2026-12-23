/**
 * @file src/components/foco/useFocoPanelKeys.ts
 * @description Devuelve el foco al cerrar las superficies opcionales de Foco con Esc.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useEffect, useRef } from 'react';
import { escapeBlockedBy, readEscapeContext } from '../../store/escapeChain';
import { useFocoLayout } from '../../store/focoLayout';
import { focusWithRing } from '../shell/focusRing';

export const SCENE_BUTTON = 'button[aria-keyshortcuts="O"]';
const COUNTER = '.foco-counter';
const DETAILS_BUTTON = '[data-foco-details]';
const TREE = '#kura-shapes-panel [role="tree"]';

// Buscar puede recibir el foco antes del efecto. Recordar el origen sin retener nodos del visor.
const fromDock = { scene: false, inspector: false };
export function rememberPanelOpener(panel: keyof typeof fromDock, button?: HTMLButtonElement) {
  fromDock[panel] = Boolean(button?.closest('.foco-dock'));
}

function returnFocus(button: string, dockButton?: string) {
  const dock = dockButton && document.querySelector<HTMLElement>(dockButton);
  const target = dock && dock.getClientRects().length ? dock : document.querySelector<HTMLElement>(button);
  focusWithRing(target, { preventScroll: true });
}

function takesEscape(e: KeyboardEvent, scope: string): boolean {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.repeat ||
      e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
  const el = e.target;
  if (!(el instanceof HTMLElement) || !el.closest(scope)) return false;
  if (escapeBlockedBy(readEscapeContext(), 'panel')) return false;
  e.preventDefault();
  e.stopPropagation();
  return true;
}

export function useFocoPanelKeys(scene: boolean, inspector: boolean, project: boolean) {
  const inspectorUnderProject = useRef(false);
  useEffect(() => {
    if (!scene) return;
    const closeScene = (e: KeyboardEvent) => {
      if (!takesEscape(e, `#kura-shapes-panel, ${SCENE_BUTTON}, ${COUNTER}`)) return;
      const origin = fromDock.scene ? COUNTER : undefined;
      useFocoLayout.setState({ scene: false });
      returnFocus(SCENE_BUTTON, origin);
    };
    // Solo el árbol necesita captura: su Esc quita la selección. F2 conserva su propio Esc.
    const protectSelection = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !(e.target instanceof HTMLElement) || !e.target.closest(TREE)) return;
      if (!e.target.isContentEditable && !e.target.closest('input, textarea, select')) closeScene(e);
    };
    // Recibir solo el Esc que el buscador compartido deje pasar tras tratar su filtro.
    document.addEventListener('keydown', protectSelection, true);
    document.addEventListener('keydown', closeScene);
    return () => {
      fromDock.scene = false;
      document.removeEventListener('keydown', protectSelection, true);
      document.removeEventListener('keydown', closeScene);
    };
  }, [scene]);

  useEffect(() => {
    const resuming = inspectorUnderProject.current;
    inspectorUnderProject.current = inspector && project;
    if (!inspector || project) return;
    // Al soltar Proyecto, el cierre compartido enfoca su botón y reaparece el inspector.
    // Solo ese retorno admite otro Esc. Pasar por el botón con Tab no cierra la ficha.
    const projectButton = resuming ? document.activeElement?.closest('.kura-project-trigger') : null;
    let atProject = Boolean(projectButton);
    const leaveProject = () => { atProject = false; };
    projectButton?.addEventListener('blur', leaveProject, { once: true });
    const closeInspector = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !(e.target instanceof HTMLElement)) return;
      if (e.target.isContentEditable || e.target.closest('input, textarea, select')) return;
      // Proyecto, las operaciones y las herramientas resuelven su propio cierre en el código común.
      const scope = atProject ? '.kura-project-trigger' : `#kura-inspector-panel[data-context="object"], ${DETAILS_BUTTON}`;
      if (!takesEscape(e, scope)) return;
      const origin = fromDock.inspector;
      useFocoLayout.setState({ inspector: false });
      // La ficha de la pieza estaba oculta mientras se veía el inspector completo.
      if (origin) requestAnimationFrame(() => returnFocus(DETAILS_BUTTON, '.foco-dock .foco-more'));
      else returnFocus(DETAILS_BUTTON);
    };
    document.addEventListener('keydown', closeInspector);
    return () => {
      projectButton?.removeEventListener('blur', leaveProject);
      // Proyecto suspende el manejo de Esc sin cerrar el inspector que tiene debajo.
      if (!useFocoLayout.getState().inspector) fromDock.inspector = false;
      document.removeEventListener('keydown', closeInspector);
    };
  }, [inspector, project]);
}
