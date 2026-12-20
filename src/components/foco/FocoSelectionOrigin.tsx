/**
 * @file src/components/foco/FocoSelectionOrigin.tsx
 * @description Recuerda la transformación inicial mientras se mantiene la selección.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useKuraStore } from '../../store/useKuraStore';
import type { SceneObject } from '../../types/kura';

type Origin = Pick<SceneObject, 'id' | 'position' | 'rotation' | 'scale'>;
const SelectionOrigin = createContext<Origin | null>(null);

/**
 * Los dos inspectores comparten el punto de partida mientras esté seleccionada la pieza.
 * Solo guardamos nueve números en coordenadas internas, sin retener la malla ni redondear.
 */
export function FocoSelectionOrigin({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const id = useKuraStore(s => enabled && s.selectedIds.length === 1 ? s.selectedIds[0] : null);
  const project = useKuraStore(s => s.projectDraftId);
  const layout = useKuraStore(s => s.layout);
  const origin = useMemo<Origin | null>(() => {
    if (!id) return null;
    const part = useKuraStore.getState().objects.find(o => o.id === id);
    if (!part) return null;
    return {
      id, position: [...part.position], rotation: [...part.rotation], scale: [...part.scale],
    };
  }, [id, project, layout]);
  return <SelectionOrigin.Provider value={origin}>{children}</SelectionOrigin.Provider>;
}

export function useSelectionOrigin(id: string) {
  const origin = useContext(SelectionOrigin);
  return origin?.id === id ? origin : null;
}
