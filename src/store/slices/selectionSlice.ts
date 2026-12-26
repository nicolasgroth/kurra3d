/**
 * @file src/store/slices/selectionSlice.ts
 * @description Slice de selección y transformación: seleccionar, mover, apoyar en cama, centrar,
 * restablecer, desplazar, clonar con Alt, duplicar, borrar, metadatos, material, vaciar escena y
 * alinear/distribuir. Respeta bloqueos de objeto y de historial.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as ops from '../../core/operations';
import { copyNamer } from '../../core/scene/copyNames';
import { computeBedPositionY, copySceneObject, makeId } from '../../core/scene/sceneObjects';
import { PIECE_ID_PREFIX, relinkCopies, withoutPieceRef } from '../../core/scene/pieceLinks';
import { dependentAddonIds, remapAddonHosts } from '../../core/addons/addonFollow';
import { resolveAlignTargets } from '../../core/scene/sceneRules';
import { keepClearOfOthers } from '../../core/scene/freeSpot';
import { placementBedSize } from '../bedSize';
import { plateFrameFor } from '../../core/scene/plateFrame';
import { alignPerPlate, groupTargetsByPlate } from '../../core/scene/plateAlign';
import { duplicateGroupStructure, pickSelection } from '../../core/scene/groups';
import type { SceneObject, Vec3 } from '../../types/kura';
import { tCount } from '../../utils/plural';
import { useMeasureStore } from '../measureStore';
import { cloneSnapshot } from '../projectDocument';
import type { StoreContext } from '../storeContext';
import { sanitizeTransformPatch, type TransformPatch } from '../transformLimits';
import type { KuraStoreState } from '../storeTypes';
import { undoToastAction } from '../toastActionState';

// El editor trabaja con magnitudes. Para una pieza ya reflejada se valida la magnitud
// con los límites comunes y se repone su orientación original, sin crear reflejos nuevos.
function sizeEdit(raw: TransformPatch, original: Vec3) {
  if (!Array.isArray(raw.scale) || !original.some(v => v < 0)) return sanitizeTransformPatch(raw);
  const scale = raw.scale.map((v, i) => original[i] < 0 && typeof v === 'number' ? Math.abs(v) : v) as Vec3;
  const patch = sanitizeTransformPatch({ ...raw, scale });
  if (patch?.scale) patch.scale = patch.scale.map((v, i) => original[i] < 0 ? -v : v) as Vec3;
  return patch;
}

export function createSelectionSlice(ctx: StoreContext): Partial<KuraStoreState> {
  const { set, get, tr, pushHistory, rejectWhileLocked, runtime } = ctx;

  /** Nombres de copia en el idioma activo, distintos de los de `items` y entre sí. */
  const nameCopies = (items: ReadonlyArray<{ name: string }>) =>
    copyNamer(items.map((o) => o.name), { first: tr('store.copySuffix'), numbered: (n) => tr('store.copySuffixN', { n }) });

  /** Reemplaza posición/rotación/escala de un objeto desbloqueado con un paso de historial (o dentro del ya abierto). */
  const placeObject = (id: string, place: (obj: SceneObject) => Partial<SceneObject>, recordHistory = true) => {
    const obj = get().objects.find((o) => o.id === id);
    if (!obj || obj.locked) return;
    if (recordHistory) pushHistory();
    const patch = place(obj);
    set((state) => ({ objects: state.objects.map((item) => (item.id === id ? { ...item, ...patch } : item)) }));
  };

  /** Como `placeObject` para varios objetos: un solo paso de historial para todo el lote. Devuelve los ids movidos. */
  const placeObjects = (ids: string[], place: (obj: SceneObject) => Partial<SceneObject>): string[] => {
    const wanted = new Set(ids);
    const targets = get().objects.filter((o) => wanted.has(o.id) && !o.locked);
    if (targets.length === 0) return [];
    pushHistory();
    const patches = new Map(targets.map((o) => [o.id, place(o)]));
    set((state) => ({ objects: state.objects.map((item) => (patches.has(item.id) ? { ...item, ...patches.get(item.id) } : item)) }));
    return targets.map((o) => o.id);
  };

  /** IDs pedidos sin repetir y que existen en la escena. */
  const knownIds = (state: KuraStoreState, ids: readonly string[]) => {
    const known = new Set(state.objects.map((o) => o.id));
    return [...new Set(ids)].filter((id) => known.has(id));
  };

  return {
    selectionByUser: false,

    setSelection: (ids) => set((state) => ({ selectedIds: knownIds(state, ids), selectionByUser: false })),
    setUserSelection: (ids) => set((state) => ({ selectedIds: knownIds(state, ids), selectionByUser: true })),

    // Un objeto agrupado elige su grupo de nivel superior (o el hijo del grupo en el que se entró).
    selectObject: (id, additive = false) =>
      set((state) => {
        const picked = state.groups.length
          ? pickSelection(state.objects, state.groups, id, state.groupContextId)
          : { ids: [id], context: state.groupContextId };
        const ids = picked.ids.length ? picked.ids : [id];
        const base = { groupContextId: picked.context, lastPickedId: id };
        if (!additive) return { ...base, selectedIds: ids, selectionByUser: true };
        const exists = ids.every((x) => state.selectedIds.includes(x));
        const next = exists ? state.selectedIds.filter((item) => !ids.includes(item)) : [...new Set([...state.selectedIds, ...ids])];
        return { ...base, selectedIds: next, selectionByUser: true };
      }),

    selectAll: () => set((state) => ({ selectedIds: state.objects.map((o) => o.id), selectionByUser: true })),
    clearSelection: () => set({ selectedIds: [], selectionByUser: false }),

    clearScene: () => {
      const count = get().objects.length;
      if (count === 0) return;
      pushHistory();
      set({ objects: [], selectedIds: [], selectionByUser: false, activePrintReport: null, showOverhangs: false, activeSegmentation: null });
      // Vaciar la cama deja sin objetos que medir: las mediciones y la capacidad se descartan.
      useMeasureStore.getState().reset();
      get().addToast(tCount(get().language, { one: 'toast.sceneCleared.one', other: 'toast.sceneCleared.other' }, count), 'info', undoToastAction(tr('toast.undo'), () => get().past, () => get().undo()));
    },

    updateObjectMeta: (id, patch) => {
      pushHistory();
      set((state) => ({ objects: state.objects.map((obj) => (obj.id === id ? { ...obj, ...patch } : obj)) }));
    },

    updateObjectsMeta: (ids, patch, recordHistory = true) => {
      // Como `setObjectTransform`: durante una operación del motor no se edita (su resultado se validará contra la
      // escena de partida). Una pieza bloqueada solo acepta lo que la saca o la deja ver de ese estado: bloquear o
      // desbloquear y mostrar u ocultar (como el menú); el color, el nombre y el rol no se le cambian.
      if (ids.length === 0 || get().busyOperation) return false;
      const lockSafe = { ...patch };
      for (const field of ['color', 'name', 'role'] as const) delete lockSafe[field];
      const wanted = new Set(ids);
      const patchFor = (obj: SceneObject) => (obj.locked ? lockSafe : patch);
      const changes = (obj: SceneObject) => Object.entries(patchFor(obj)).some(([k, v]) => obj[k as keyof SceneObject] !== v);
      if (!get().objects.some((obj) => wanted.has(obj.id) && changes(obj))) return false;
      if (recordHistory) pushHistory();
      set((state) => ({ objects: state.objects.map((obj) => (wanted.has(obj.id) && changes(obj) ? { ...obj, ...patchFor(obj) } : obj)) }));
      return true;
    },

    toggleSelectionVisibility: () => {
      const { objects, selectedIds } = get();
      const selected = objects.filter((o) => selectedIds.includes(o.id));
      const targets = selected.length > 0 ? selected : objects.filter((o) => !o.visible);
      if (targets.length === 0) return [];
      const visible = selected.length > 0 ? selected.every((o) => !o.visible) : true;
      const ids = new Set(targets.map((o) => o.id));
      pushHistory();
      set((state) => ({ objects: state.objects.map((o) => (ids.has(o.id) ? { ...o, visible } : o)) }));
      return [...ids];
    },

    setObjectMaterial: (id, materialPreset) => {
      pushHistory();
      set((state) => ({ objects: state.objects.map((obj) => (obj.id === id ? { ...obj, materialPreset } : obj)) }));
    },

    setObjectTransform: (id, rawPatch, recordHistory = false) => {
      // Ni NaN ni vectores mal formados llegan a la escena; durante una operación no se edita.
      const target = get().objects.find((o) => o.id === id);
      if (!target || target.locked || get().busyOperation) return;
      const patch = sizeEdit(rawPatch, target.scale);
      if (!patch) return;
      if (recordHistory) {
        pushHistory();
      } else if (!runtime.transformSnapshotBeforeDrag) {
        const s = get();
        runtime.transformSnapshotBeforeDrag = cloneSnapshot(s.objects, s.selectedIds, s.groups, s.plates, s.layout);
      }
      set((state) => ({
        objects: state.objects.map((obj) => {
          if (obj.id !== id || obj.locked) return obj;
          return {
            ...obj,
            position: patch.position ?? obj.position,
            rotation: patch.rotation ?? obj.rotation,
            scale: patch.scale ?? obj.scale,
          };
        }),
      }));
    },

    // Las claves son las referencias originales. Si una pieza se sustituyó,
    // incluso por otra del mismo id, el lote entero deja de ser válido.
    setObjectTransforms: (changes) => {
      const state = get();
      if (!changes.size || state.busyOperation || state.projectBusy || runtime.transformSnapshotBeforeDrag) return false;
      const live = new Set(state.objects);
      const patches = new Map<string, Partial<Pick<SceneObject, 'position' | 'rotation' | 'scale'>>>();
      for (const [part, raw] of changes) {
        const patch = sizeEdit(raw, part.scale);
        if (!live.has(part) || part.locked || !patch || !Object.keys(patch).length) return false;
        patches.set(part.id, patch);
      }
      placeObjects([...patches.keys()], part => patches.get(part.id)!);
      return true;
    },

    dropObjectToBed: (id, recordHistory) =>
      placeObject(id, (o) => ({ position: [o.position[0], computeBedPositionY(o.mesh, o.rotation, o.scale), o.position[2]] }), recordHistory),

    dropObjectsToBed: (ids) =>
      placeObjects(ids, (o) => ({ position: [o.position[0], computeBedPositionY(o.mesh, o.rotation, o.scale), o.position[2]] })),

    centerObjectOnBed: (id, recordHistory) =>
      placeObject(id, (o) => {
        // Con placas, el centro es el de la placa de la pieza (sin placas: el origen, como siempre).
        const [ox, oz] = plateFrameFor(get(), [o]).origin;
        return { position: [ox, computeBedPositionY(o.mesh, o.rotation, o.scale), oz] };
      }, recordHistory),

    resetObjectOrientation: (id) =>
      placeObject(id, (o) => {
        const rotation: Vec3 = [0, 0, 0];
        const scale: Vec3 = [1, 1, 1];
        return { rotation, scale, position: [o.position[0], computeBedPositionY(o.mesh, rotation, scale), o.position[2]] };
      }),

    duplicateObjects: (ids) => {
      const targetIds = new Set(ids && ids.length > 0 ? ids : get().selectedIds);
      // Los imanes de una pieza duplicada se copian con ella (aunque no estén en la selección), una sola vez.
      for (const id of dependentAddonIds(get().objects, targetIds, { includeLocked: true })) targetIds.add(id);
      const sourceObjs = get().objects.filter((o) => targetIds.has(o.id));
      if (sourceObjs.length === 0 || rejectWhileLocked()) return [];
      pushHistory();
      const copyName = nameCopies(get().objects);
      const pairs = sourceObjs.map((src) => ({
        sourceId: src.id,
        copy: {
          ...copySceneObject(src, {
            id: makeId('mesh'),
            name: copyName(src.name),
            position: [src.position[0] + 15, src.position[1], src.position[2] + 15],
          }),
          ...(src.groupRef ? { groupRef: src.groupRef } : {}),
        },
      }));
      // Las copias quedan corridas 15 mm; si así pisan al original o a otro objeto, van juntas al primer hueco libre.
      const spot = keepClearOfOthers(get().objects, pairs.map((p) => p.copy), placementBedSize(get(), sourceObjs[0]?.plateRef));
      pairs.forEach((p, i) => {
        p.copy.position = spot.parts[i].position;
      });
      // Las copias juntas de dos o más partes de una pieza quedan vinculadas entre sí (nunca a las originales).
      const linked = relinkCopies(pairs.map((p, i) => ({ source: sourceObjs[i], copy: p.copy })), () => makeId(PIECE_ID_PREFIX));
      // Un imán copiado junto con su pieza queda en la copia de la pieza.
      const created = remapAddonHosts(linked, new Map(pairs.map((p) => [p.sourceId, p.copy.id])));
      pairs.forEach((p, i) => {
        p.copy = created[i];
      });
      // Duplicar un grupo duplica su estructura (las copias cuelgan de un grupo gemelo).
      const next = duplicateGroupStructure(
        { objects: [...get().objects, ...created], groups: get().groups },
        pairs,
        () => makeId('grp'),
        nameCopies(get().groups),
      );
      set({ objects: next.objects, groups: next.groups, selectedIds: created.map((c) => c.id), selectionByUser: false });
      get().addResultToast(tr('toast.duplicated'), 'info');
      if (!spot.fits) get().addToast(tr('toast.placedOutsideBed'), 'warning');
      if (spot.moved) get().requestCameraPreset('ensure', created.map((c) => c.id));
      return created;
    },

    deleteObjects: (ids) => {
      const targetIds = ids && ids.length > 0 ? ids : get().selectedIds;
      if (targetIds.length === 0 || rejectWhileLocked()) return;
      const removableIds = new Set(get().objects.filter((o) => targetIds.includes(o.id) && !o.locked).map((o) => o.id));
      if (removableIds.size === 0) return;
      // Los imanes de una pieza borrada se van con ella (mismo paso de deshacer): no quedan negativos huérfanos.
      for (const id of dependentAddonIds(get().objects, removableIds)) removableIds.add(id);
      pushHistory();
      set((state) => ({
        objects: state.objects.filter((o) => !removableIds.has(o.id)),
        // Lo que queda elegido conserva su origen: si la selección era del usuario, el resto lo sigue siendo.
        selectedIds: state.selectedIds.filter((sid) => !removableIds.has(sid)),
        selectionByUser: state.selectionByUser,
        activePrintReport:
          state.activePrintReport && removableIds.has(state.activePrintReport.objectId) ? null : state.activePrintReport,
        activeSegmentation:
          state.activeSegmentation && removableIds.has(state.activeSegmentation.objectId) ? null : state.activeSegmentation,
      }));
      get().addToast(
        tCount(get().language, { one: 'toast.deleted.one', other: 'toast.deleted.other' }, removableIds.size),
        'info',
        undoToastAction(tr('toast.undo'), () => get().past, () => get().undo()),
      );
    },

    nudgeSelectedObjects: (deltaMm) => {
      const { objects, selectedIds } = get();
      const targets = new Set(objects.filter((o) => selectedIds.includes(o.id) && !o.locked).map((o) => o.id));
      if (targets.size === 0) return;
      pushHistory();
      set((state) => ({
        objects: state.objects.map((item) =>
          targets.has(item.id)
            ? { ...item, position: [item.position[0] + deltaMm[0], item.position[1] + deltaMm[1], item.position[2] + deltaMm[2]] }
            : item,
        ),
      }));
    },

    altCloneForDrag: (id) => {
      const s = get();
      const src = s.objects.find((o) => o.id === id);
      if (!src || src.locked) return null;
      // Estado previo al Alt-arrastre: Ctrl+Z deshace clonación y movimiento en un paso.
      if (!runtime.transformSnapshotBeforeDrag) {
        runtime.transformSnapshotBeforeDrag = cloneSnapshot(s.objects, s.selectedIds, s.groups, s.plates, s.layout);
      }
      // Copia estacionaria en la posición original; la malla arrastrada pasa a ser la copia, así
      // TransformControls mantiene el puntero enganchado. La estacionaria ocupa el lugar del original y conserva
      // su vínculo de partes; la arrastrada es la copia y sale del vínculo.
      const stationaryOriginal = copySceneObject(src, { id: makeId('mesh'), ...(src.pieceRef !== undefined ? { pieceRef: src.pieceRef } : {}) });
      const copyName = nameCopies(s.objects)(src.name);
      const now = Date.now();
      // Los imanes de la pieza quedan donde estaban: pasan a la copia estacionaria.
      const keptHost = new Map([[id, stationaryOriginal.id]]);
      set((state) => ({
        objects: [
          ...remapAddonHosts(state.objects.map((o) => (o.id === id ? withoutPieceRef({ ...o, name: copyName }) : o)), keptHost),
          stationaryOriginal,
        ],
        spawnedAtById: { ...state.spawnedAtById, [stationaryOriginal.id]: now },
      }));
      return get().objects.find((o) => o.id === id) ?? null;
    },

    alignSelectedObjects: (mode) => {
      const { objects, selectedIds, printerProfile } = get();
      if (rejectWhileLocked()) return null;
      const targetObjs = resolveAlignTargets(objects, selectedIds, mode);
      if (targetObjs.length === 0) return null;

      // Con placas, cada pieza se alinea o acomoda en la cama de SU placa (agrupadas por placa, un solo paso).
      const { change, moved, fitsBed, overflow } = alignPerPlate(objects, targetObjs, mode, printerProfile, get());
      if (moved === 0) {
        // Sin movimiento no hay paso de historial, pero tampoco silencio: con placas, los sólidos sin placa no se acomodan.
        if ((get().plates?.length ?? 0) > 0 && groupTargetsByPlate(get(), targetObjs).length === 0) get().addToast(tr('plates.align.noPlate'), 'info');
        if (!fitsBed) get().addToast(tr('store.align.overflow', { width: overflow?.bed.widthMm ?? printerProfile.bedWidthMm, depth: overflow?.bed.depthMm ?? printerProfile.bedDepthMm }), 'error');
        return { moved, fitsBed };
      }
      pushHistory();
      set((state) => ({ objects: ops.applySceneChange(state.objects, change) }));
      // Un solo aviso coherente: si la distribución no cabe, no se anuncia como lograda.
      if (fitsBed) {
        get().addResultToast(tr(`toast.alignedDone.${mode}`));
      } else {
        get().addToast(
          tr('store.align.overflow', { width: overflow?.bed.widthMm ?? printerProfile.bedWidthMm, depth: overflow?.bed.depthMm ?? printerProfile.bedDepthMm }),
          'error',
        );
      }
      get().requestCameraPreset('ensure', targetObjs.map((o) => o.id));
      return { moved, fitsBed };
    },
  };
}
