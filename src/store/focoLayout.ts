/**
 * @file src/store/focoLayout.ts
 * @description Preferencias de diseño, paneles y plano de arrastre de Foco.
 * Preferencias de presentación. No se serializan en el proyecto ni generan pasos de deshacer.
 * Los paneles completos siguen montados para no perder su estado al alternar diseños.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { create } from 'zustand';
import { readStorage, writeStorage } from './preferencesStorage';
import type { TransformMode } from '../types/kura';
import type { DragPlane } from '../core/scene/dragPlaneChoice';

export type FocoPlane = 'auto' | 'XY' | 'XZ' | 'YZ';
const INTERNAL: Record<Exclude<FocoPlane, 'auto'>, DragPlane> = { XY: 'XZ', XZ: 'XY', YZ: 'ZY' };
const KEY = 'kurra-studio-layout';

function initialLayout(): boolean {
  try {
    const preview = new URLSearchParams(window.location.search).get('foco');
    if (preview === '1' || preview === '0') return preview === '1';
    return readStorage(KEY) === 'foco';
  } catch { return false; }
}

export type FocoMultiPanel = 'group' | 'boolean' | 'align' | 'joints';

interface FocoLayout {
  multiPanel: FocoMultiPanel | null;
  groupMode: TransformMode;
  enabled: boolean;
  labels: boolean;
  toggleLabels: () => void;
  scene: boolean;
  inspector: boolean;
  /** Origen de la apertura actual para devolver el foco incluso si Proyecto cubre la ficha. */
  sceneFromDock: boolean;
  inspectorFromDock: boolean;
  plane: FocoPlane;
  switchLayout: () => void;
}

export const useFocoLayout = create<FocoLayout>((set, get) => ({
  enabled: initialLayout(), multiPanel: null, groupMode: 'translate', scene: false, inspector: false, plane: 'auto',
  sceneFromDock: false, inspectorFromDock: false,
  labels: readStorage('kurra-foco-labels') === 'on',
  toggleLabels() {
    const labels = !get().labels;
    writeStorage('kurra-foco-labels', labels ? 'on' : 'off');
    set({ labels });
  },
  switchLayout() {
    const enabled = !get().enabled;
    set({ enabled, scene: false, inspector: false, sceneFromDock: false, inspectorFromDock: false,
      multiPanel: null, groupMode: 'translate' });
    try {
      writeStorage(KEY, enabled ? 'foco' : 'classic');
      const url = new URL(window.location.href);
      if (url.searchParams.has('foco')) {
        url.searchParams.set('foco', enabled ? '1' : '0');
        window.history.replaceState(window.history.state, '', url);
      }
    } catch { /* Sesión privada o URL nativa. La preferencia sigue en memoria. */ }
  },
}));

/** En pantallas angostas manda el sistema común de hojas. Alt mantiene el gesto vertical clásico. */
export function fixedDragPlane(alt: boolean): DragPlane | undefined {
  const { enabled, plane } = useFocoLayout.getState();
  if (alt || !enabled || plane === 'auto' || window.matchMedia?.('(max-width: 900px)').matches) return undefined;
  return INTERNAL[plane];
}
