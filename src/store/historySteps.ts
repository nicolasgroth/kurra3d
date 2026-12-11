/**
 * @file src/store/historySteps.ts
 * @description Pasos del historial de deshacer: instantánea completa de la escena o delta de colores
 * por cara de un objeto (un trazo de pintura). El delta se aplica sobre el estado vecino (deshacer:
 * hacia atrás desde el estado siguiente; rehacer: hacia adelante desde el anterior), así un trazo no
 * retiene una copia de todos los colores. Para el archivo `.kura` los deltas se convierten en
 * instantáneas, de una vez o en trozos que ceden el hilo (`materializeHistoryAsync`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { applyFaceColorDelta, type DeltaDirection, type FaceColorDelta } from '../engine/paint/colorDelta';
import type { SceneGroup, SceneObject } from '../types/kura';
import type { SceneLayout, ScenePlate } from '../types/plates';
import type { ProjectSceneSnapshot } from '../project/projectSchema';

export interface PaintDeltaStep {
  kind: 'paintDelta';
  objectId: string;
  /** Índices de la malla pintada: el delta solo aplica a esa misma topología. */
  indices: Uint32Array;
  delta: FaceColorDelta;
}

export type HistoryStep = ProjectSceneSnapshot | PaintDeltaStep;

export function isPaintDeltaStep(step: HistoryStep): step is PaintDeltaStep {
  return (step as PaintDeltaStep).kind === 'paintDelta';
}

/**
 * Objetos tras aplicar el delta en `direction`. `null` si el objeto ya no existe o su topología no
 * calza (no debería ocurrir: cada paso se aplica sobre su estado vecino exacto).
 */
export function applyPaintDeltaStep(objects: SceneObject[], step: PaintDeltaStep, direction: DeltaDirection): SceneObject[] | null {
  const i = objects.findIndex((o) => o.id === step.objectId);
  if (i < 0 || objects[i].mesh.indices !== step.indices) return null;
  const obj = objects[i];
  const next = objects.slice();
  next[i] = { ...obj, mesh: applyFaceColorDelta(obj.mesh, step.delta, direction, obj.color) };
  return next;
}

const materializedFrom = new WeakMap<ProjectSceneSnapshot, PaintDeltaStep>();

/** Paso de origen de una instantánea creada desde un delta (para comparar historiales sin recalcular). */
export function deltaSourceOf(snapshot: ProjectSceneSnapshot): PaintDeltaStep | undefined {
  return materializedFrom.get(snapshot);
}

/** Una copia de una instantánea materializada conserva su paso de origen. */
export function keepDeltaSource<T extends ProjectSceneSnapshot>(from: ProjectSceneSnapshot, to: T): T {
  const source = materializedFrom.get(from);
  if (source && from !== to) materializedFrom.set(to, source);
  return to;
}

type Materialized = { past: ProjectSceneSnapshot[]; future: ProjectSceneSnapshot[] };

/**
 * Recorrido de `materializeHistory`: se detiene (`yield`) tras cada trazo convertido, para que la versión asíncrona
 * pueda ceder el hilo entre trozos. Las dos versiones comparten este código: el resultado es el mismo.
 */
function* materializeWalk(
  objects: SceneObject[], selectedIds: string[], past: readonly HistoryStep[], future: readonly HistoryStep[],
  groups: SceneGroup[], plates: ScenePlate[], layout: SceneLayout,
): Generator<void, Materialized> {
  function* walk(steps: readonly HistoryStep[], direction: DeltaDirection): Generator<void, ProjectSceneSnapshot[]> {
    const out: ProjectSceneSnapshot[] = [];
    let state = objects;
    let selection = selectedIds;
    let groupState = groups;
    let plateState = plates;
    let layoutState = layout;
    for (const step of steps) {
      if (!isPaintDeltaStep(step)) {
        out.push(step);
        state = step.objects;
        selection = step.selectedIds;
        groupState = step.groups ?? [];
        plateState = step.plates ?? [];
        layoutState = step.layout ?? 'print';
        continue;
      }
      const next = applyPaintDeltaStep(state, step, direction);
      if (!next) break;
      // Un trazo no cambia grupos, placas ni modo: la instantánea lleva los del estado vecino.
      const snapshot: ProjectSceneSnapshot = {
        objects: next, selectedIds: selection,
        ...(groupState.length ? { groups: groupState } : {}),
        ...(plateState.length ? { plates: plateState } : {}),
        ...(layoutState === 'assembly' ? { layout: layoutState } : {}),
      };
      materializedFrom.set(snapshot, step);
      out.push(snapshot);
      state = next;
      yield;
    }
    return out;
  }
  const pastOut = (yield* walk([...past].reverse(), 'undo')).reverse();
  return { past: pastOut, future: yield* walk(future, 'redo') };
}

/**
 * Convierte el historial en instantáneas completas recorriendo desde el estado actual: el pasado
 * hacia atrás y el futuro hacia adelante. Un delta que no calza se descarta junto con los pasos más
 * lejanos que dependen de él (el historial que queda sigue siendo coherente).
 */
export function materializeHistory(
  objects: SceneObject[],
  selectedIds: string[],
  past: readonly HistoryStep[],
  future: readonly HistoryStep[],
  groups: SceneGroup[] = [],
  plates: ScenePlate[] = [],
  layout: SceneLayout = 'print',
): Materialized {
  const walk = materializeWalk(objects, selectedIds, past, future, groups, plates, layout);
  let step = walk.next();
  while (!step.done) step = walk.next();
  return step.value;
}

/** Tiempo máximo de trabajo seguido antes de ceder el hilo en `materializeHistoryAsync`. */
export const MATERIALIZE_SLICE_MS = 30;

/**
 * `materializeHistory` en trozos: tras cada trazo convertido, si pasaron más de `sliceMs` desde la última pausa, espera
 * `pause()` (p. ej. un cuadro) para que la página no se congele con un modelo grande muy pintado.
 */
export async function materializeHistoryAsync(
  objects: SceneObject[],
  selectedIds: string[],
  past: readonly HistoryStep[],
  future: readonly HistoryStep[],
  options: { pause: () => Promise<void>; sliceMs?: number; groups?: SceneGroup[]; plates?: ScenePlate[]; layout?: SceneLayout },
): Promise<Materialized> {
  const { pause, sliceMs = MATERIALIZE_SLICE_MS, groups = [], plates = [], layout = 'print' } = options;
  const walk = materializeWalk(objects, selectedIds, past, future, groups, plates, layout);
  let since = Date.now();
  let step = walk.next();
  while (!step.done) {
    if (Date.now() - since >= sliceMs) {
      await pause();
      since = Date.now();
    }
    step = walk.next();
  }
  return step.value;
}
