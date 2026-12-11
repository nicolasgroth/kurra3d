/**
 * @file src/store/projectDocument.ts
 * @description Documento del proyecto a partir del estado del store: revisiones de escena para
 * detectar cambios sin comparar mallas, captura del documento `.kura`, marca de cambios sin
 * guardar e instantáneas Undo/Redo. El historial que viaja en el archivo es el recorte habitual (40 pasos / 64 MB) y,
 * si con él la escena no cabe, los pasos más recientes que sí caben (`fitHistoryForFile`): guardar nunca se niega por
 * el historial. `captureProjectAsync` arma el mismo documento cediendo el hilo entre trozos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { trimHistoryForFile } from '../project/historyBudget';
import { fitHistoryForFile, type FileHistoryFit } from '../project/historyFileFit';
import type { ProjectFileExcess } from '../project/projectFileFit';
import type { ProjectDocument } from '../project/projectSchema';
import { compactInfo, sameInfoContent } from '../project/projectInfo';
import { makeId } from '../core/scene/sceneObjects';
import type { SceneGroup, SceneObject, Vec3 } from '../types/kura';
import type { SceneLayout, ScenePlate } from '../types/plates';
import { DEFAULT_LAYOUT } from '../core/scene/layoutPoses';
import { deltaSourceOf, isPaintDeltaStep, keepDeltaSource, materializeHistory, materializeHistoryAsync, type HistoryStep } from './historySteps';
import type { KuraStoreState, SceneSnapshot } from './storeTypes';

const sceneRevisions = new WeakMap<SceneObject[], symbol>();

export function sceneRevision(objects: SceneObject[]): symbol {
  const current = sceneRevisions.get(objects);
  if (current) return current;
  const revision = Symbol();
  sceneRevisions.set(objects, revision);
  return revision;
}

/** Historial guardado (instantáneas) frente al vigente (instantáneas o deltas de pintura). */
function sameHistory(a: SceneSnapshot[], b: HistoryStep[]): boolean {
  return (a as HistoryStep[]) === b || (a.length === b.length && a.every((snapshot, i) => {
    const step = b[i];
    if (isPaintDeltaStep(step)) return deltaSourceOf(snapshot) === step;
    return sceneRevision(snapshot.objects) === sceneRevision(step.objects);
  }));
}

/** Selección sin ids huérfanos ni duplicados: guardar no debe fallar por una selección vieja. */
function liveSelection(objects: SceneObject[], selectedIds: string[]): string[] {
  const ids = new Set(objects.map((o) => o.id));
  const clean = [...new Set(selectedIds)].filter((id) => ids.has(id));
  return clean.length === selectedIds.length ? selectedIds : clean;
}

function cleanSnapshotSelection<T extends { objects: SceneObject[]; selectedIds: string[] }>(snapshot: T): T {
  const selectedIds = liveSelection(snapshot.objects, snapshot.selectedIds);
  return selectedIds === snapshot.selectedIds ? snapshot : keepDeltaSource(snapshot, { ...snapshot, selectedIds });
}

interface FileHistoryEntry {
  future: HistoryStep[];
  /** Recorte habitual (40 pasos / 64 MB): solo depende del historial. */
  base: { past: HistoryStep[]; future: HistoryStep[] };
  objects: readonly SceneObject[];
  value: FileHistoryFit;
}
const fileHistoryCache = new WeakMap<HistoryStep[], FileHistoryEntry>();

/**
 * Historial que viaja en el `.kura` (los pasos más recientes que caben en su presupuesto y en el archivo), memoizado
 * por historial y escena. Al mover una pieza cambia solo la escena: se reutiliza el recorte habitual y, si cabe, cuesta
 * un recorrido de `projectFileExcess` (como antes); si no, unos pocos más (búsqueda binaria).
 */
function fileHistory(objects: readonly SceneObject[], past: HistoryStep[], future: HistoryStep[]): FileHistoryFit {
  const cached = fileHistoryCache.get(past);
  const sameSteps = cached?.future === future;
  if (cached && sameSteps && cached.objects === objects) return cached.value;
  const base = cached && sameSteps ? cached.base : trimHistoryForFile(past, future);
  const value = fitHistoryForFile(objects, past, future, base);
  fileHistoryCache.set(past, { future, base, objects, value });
  return value;
}

type FitState = Pick<KuraStoreState, 'objects' | 'past' | 'future'>;

/** Historial que viajaría en el archivo y cuántos pasos se descartaron porque no cabían (no los del recorte habitual). */
export function fileHistoryFitOf(state: FitState): FileHistoryFit {
  return fileHistory(state.objects, state.past, state.future);
}

/**
 * Primer límite del `.kura` que supera la escena con el historial que viajaría en el archivo, o `null` si cabe. Como el
 * historial se recorta hasta caber, solo hay exceso cuando la escena sola no cabe.
 */
export function projectFileExcessOf(state: FitState): ProjectFileExcess | null {
  return fileHistoryFitOf(state).excess;
}

export function captureProject(state: KuraStoreState): ProjectDocument {
  const trimmed = fileHistory(state.objects, state.past, state.future);
  // Los deltas de pintura viajan al archivo como instantáneas completas.
  return projectDocumentOf(state, materializeHistory(state.objects, state.selectedIds, trimmed.past, trimmed.future, state.groups, state.plates, state.layout));
}

/**
 * El mismo documento que `captureProject`, cediendo el hilo con `pause` entre trozos de la materialización (copiar los
 * colores de cada trazo de un modelo grande). Lee solo `state`, una instantánea inmutable del store tomada al pedir
 * guardar: lo que se edite mientras tanto no entra a medias.
 */
export async function captureProjectAsync(state: KuraStoreState, pause: () => Promise<void>): Promise<ProjectDocument> {
  const trimmed = fileHistory(state.objects, state.past, state.future);
  const history = await materializeHistoryAsync(state.objects, state.selectedIds, trimmed.past, trimmed.future, {
    pause, groups: state.groups, plates: state.plates, layout: state.layout,
  });
  return projectDocumentOf(state, history);
}

/** Documento a partir del historial ya materializado (los trazos de pintura como instantáneas completas). */
function projectDocumentOf(state: KuraStoreState, history: ReturnType<typeof materializeHistory>): ProjectDocument {
  const info = compactInfo({ ...state.projectInfo, workSeconds: state.projectWorkSeconds });
  return {
    objects: state.objects,
    selectedIds: liveSelection(state.objects, state.selectedIds),
    ...(state.groups.length ? { groups: state.groups } : {}),
    ...(state.plates.length ? { plates: state.plates } : {}),
    ...(state.layout === 'assembly' ? { layout: state.layout } : {}),
    past: history.past.map(cleanSnapshotSelection),
    future: history.future.map(cleanSnapshotSelection),
    unitSystem: state.unitSystem,
    printerProfile: state.printerProfile,
    customBedDimensions: state.customBedDimensions,
    sectionPlane: state.sectionPlane,
    snapGridMm: state.snapGridMm,
    ...(info ? { info } : {}),
  };
}

export function hasProjectChanged(saved: ProjectDocument, state: KuraStoreState): boolean {
  // Selection is written with a save, but moving focus around the scene does not require one.
  const history = fileHistory(state.objects, state.past, state.future);
  return sceneRevision(saved.objects) !== sceneRevision(state.objects) ||
    !sameHistory(saved.past, history.past) || !sameHistory(saved.future, history.future) ||
    saved.unitSystem !== state.unitSystem || saved.printerProfile !== state.printerProfile ||
    saved.customBedDimensions !== state.customBedDimensions || saved.sectionPlane !== state.sectionPlane ||
    saved.snapGridMm !== state.snapGridMm || !sameGroups(saved.groups, state.groups) ||
    !sameList(saved.plates, state.plates) || (saved.layout ?? DEFAULT_LAYOUT) !== state.layout ||
    // Datos del proyecto: cuentan lo que escribe la persona y la fecha de creación; ni el reloj de trabajo ni la fecha de guardado.
    !sameInfoContent(saved.info, state.projectInfo);
}

/** Sin grupos (o placas) en ambos lados cuenta como igual (un proyecto sin ellos no los guarda). */
function sameList<T>(a: readonly T[] | undefined, b: readonly T[] | undefined): boolean {
  return a === b || ((a?.length ?? 0) === 0 && (b?.length ?? 0) === 0);
}
const sameGroups = (a: SceneGroup[] | undefined, b: SceneGroup[] | undefined) => sameList(a, b);

export function isProjectDirty(state: KuraStoreState): boolean {
  if (state.projectRecovered || state.projectRenamed) return true;
  return state.savedProject ? hasProjectChanged(state.savedProject, state) : state.objects.length > 0;
}

export function makeProjectDraftId(): string {
  return globalThis.crypto?.randomUUID?.() ?? makeId('draft');
}

/** Clona un arreglo de objetos para instantáneas Undo/Redo compartiendo referencias inmutables de MeshData. */
export function cloneSnapshot(
  objects: SceneObject[], selectedIds: string[], groups: SceneGroup[] = [], plates: ScenePlate[] = [], layout: SceneLayout = DEFAULT_LAYOUT,
): SceneSnapshot {
  const copies = objects.map((obj) => ({
    ...obj,
    position: [...obj.position] as Vec3,
    rotation: [...obj.rotation] as Vec3,
    scale: [...obj.scale] as Vec3,
    ...(obj.restPose ? { restPose: { position: [...obj.restPose.position] as Vec3, rotation: [...obj.restPose.rotation] as Vec3 } } : {}),
    hollow: obj.hollow ? { ...obj.hollow } : undefined,
    texture: obj.texture ? { ...obj.texture } : undefined,
    stats: {
      ...obj.stats,
      dimensionsMm: [...obj.stats.dimensionsMm] as Vec3,
    },
  }));
  // Undo and redo copy the immutable scene layout without creating a new revision.
  sceneRevisions.set(copies, sceneRevision(objects));
  // Grupos y placas son inmutables (cada cambio crea objetos nuevos): basta con la referencia.
  return {
    objects: copies, selectedIds: [...selectedIds],
    ...(groups.length ? { groups } : {}),
    ...(plates.length ? { plates } : {}),
    // Cada paso recuerda su modo de vista: deshacer vuelve a la escena en el modo en que se hizo.
    ...(layout === 'assembly' ? { layout } : {}),
  };
}
