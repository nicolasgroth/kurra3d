/**
 * @file src/store/focoSelection.ts
 * @description Navegación compartida por teclado, rueda y controles de pieza.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { objectAncestors } from '../core/scene/groups';
import { useKuraStore } from './useKuraStore';
import type { SceneObject } from '../types/kura';

type Piece = Pick<SceneObject, 'id' | 'visible'>;
export function adjacentPiece(objects: readonly Piece[], current: string | undefined, step: -1 | 1) {
  const visible = objects.filter((o) => o.visible);
  if (!visible.length) return null;
  const last = visible.findIndex((o) => o.id === current);
  if (last < 0) return visible[step === 1 ? 0 : visible.length - 1].id;
  return visible[(last + step + visible.length) % visible.length].id;
}

export function cyclePiece(step: -1 | 1) {
  const state = useKuraStore.getState();
  if (state.projectBusy || state.busyOperation || state.activeDialog || state.commandPaletteOpen) return;
  const current = state.selectedIds.find((id) => id === state.lastPickedId) ?? state.selectedIds[0];
  const id = adjacentPiece(state.objects, current, step);
  if (!id || current === id) return;
  const part = state.objects.find(o => o.id === id)!;
  // El recorrido es pieza a pieza, incluso en grupos. La selección por clic sigue
  // teniendo su semántica de conjunto y Escape sale del grupo de la pieza.
  const parent = objectAncestors(state.groups, part)[0];
  useKuraStore.setState({ lastPickedId: id, groupContextId: parent?.id ?? null });
  state.setUserSelection([id]);
  state.requestCameraPreset('ensure', [id]);
}
