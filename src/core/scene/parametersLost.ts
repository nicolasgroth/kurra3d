/**
 * @file src/core/scene/parametersLost.ts
 * @description Qué piezas dejan de editarse por parámetros con un cambio de escena, y el aviso `PARAMETERS_LOST` que lo
 * dice. Regla única para la app (`commitChange`) y el motor sin interfaz: pierde los parámetros la pieza que los tenía
 * vigentes y recibe otra malla, y la que sale de la escena reemplazada por piezas sin parámetros (unir, cortar,
 * separar). No cuentan las herramientas que una resta consume (`SceneChange.toolIds`): lo que se modifica es la base.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { engineWarning, type EngineWarning } from '../../engine/engineErrors';
import type { SceneObject } from '../../types/kura';
import type { SceneChange } from '../operations/operationTypes';
import { parametricStateOf } from './parametric';

/** true si la pieza todavía se edita por parámetros (primitiva, texto o rosca con su malla original). */
export function hasLiveParameters(obj: SceneObject): boolean {
  const { status } = parametricStateOf(obj);
  return status === 'primitive' || status === 'thread';
}

/** Piezas de `objects` que tenían parámetros vigentes y los pierden al aplicar `change`. */
export function piecesLosingParameters(objects: Iterable<SceneObject>, change: SceneChange): SceneObject[] {
  const patches = new Map<string, Partial<SceneObject>>();
  for (const { id, patch } of change.patches) patches.set(id, { ...patches.get(id), ...patch });
  const removed = new Set(change.removedIds);
  const tools = new Set(change.toolIds ?? []);
  const added = new Map(change.added.map((o) => [o.id, o]));
  // Un reemplazo que entrega piezas con parámetros (volver a generar una receta) no los quita.
  const replacedByMeshes = change.added.length > 0 && !change.added.some(hasLiveParameters);
  const lost: SceneObject[] = [];
  for (const obj of objects) {
    const patch = patches.get(obj.id);
    const gone = removed.has(obj.id);
    if ((!patch && !gone) || tools.has(obj.id) || !hasLiveParameters(obj)) continue;
    const successor = gone ? added.get(obj.id) : { ...obj, ...patch };
    if (successor ? !hasLiveParameters(successor) : replacedByMeshes) lost.push(obj);
  }
  return lost;
}

/** Aviso `PARAMETERS_LOST` con cuántas piezas, sus nombres y sus ids; `null` si ninguna los perdió. */
export function parametersLostWarning(pieces: readonly SceneObject[]): EngineWarning | null {
  if (pieces.length === 0) return null;
  return engineWarning('PARAMETERS_LOST', {
    count: pieces.length,
    names: pieces.map((o) => o.name).join(', '),
    ids: pieces.map((o) => o.id).join(', '),
  });
}
