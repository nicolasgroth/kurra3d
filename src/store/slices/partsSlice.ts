/**
 * @file src/store/slices/partsSlice.ts
 * @description Slice de operaciones que producen piezas: corte por plano, islas, separación por
 * color, dividir para imprimir (`split_for_bed`), moldes y detección/coloreado/extracción/división de
 * estructuras. Adaptador delgado sobre
 * `src/core/operations/partOperations`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { collapseFragmentWarnings } from '../splitFragmentSummary';
import { collapseGlueWarnings, SPLIT_JOINTS_ID } from '../splitGlueSummary';
import { focusById } from '../../utils/focusById';
import * as engine from '../../engine';
import type { BedSplitPlan } from '../../engine/split/splitTypes';
import * as ops from '../../core/operations';
import { keepClearOfOthers, MOLD_GAP_MM, placePartsInFreeSpot, separateCutHalves } from '../../core/scene/freeSpot';
import type { SceneChange } from '../../core/operations/operationTypes';
import { resolveKeptHalf } from '../../core/scene/keptHalf';
import { userAxisLabel, userAxisOfInternal } from '../../core/scene/displayAxes';
import { resolveStructureTarget } from '../../core/scene/sceneRules';
import { isReference } from '../../core/scene/objectRole';
import { hasPaintedFaces } from '../../core/scene/parametric';
import { hasLiveParameters } from '../../core/scene/parametersLost';
import { attachNotesToParts, buildGroupNotes } from '../../core/scene/splitGroupNotes';
import { countMeshShells } from '../../engine/io/meshBodies';
import { segmentationMatchesMesh } from '../../engine/segmentationGuards';
import { tCount } from '../../utils/plural';
import type { StructuralSegmentationResult, Vec3 } from '../../types/kura';
import { placementBedSize } from '../bedSize';
import { computeAskApply } from '../computeAskApply';
import { localizeWarnings } from '../operationErrors';
import type { SplitForBedOutcome } from '../splitCommandSchemas';
import type { StoreContext } from '../storeContext';
import type { KuraStoreState } from '../storeTypes';
import { colorName } from '../../utils/colorNames';

/** Un corte dejó zonas sin conector. */
const FLAT_ZONE_WARNINGS = ['CUT_CONNECTOR_ISLAND_UNFILLED', 'CUT_CONNECTOR_ISLAND_SKIPPED'] as const;

/** Límites con que se pidió cada detección: con otros, el resultado guardado no sirve. */
const limitsOf = new WeakMap<StructuralSegmentationResult, string>();
const NO_LIMITS = JSON.stringify([undefined, undefined]);

export function createPartsSlice(ctx: StoreContext): Partial<KuraStoreState> {
  const { set, get, tr, runExclusive, opCtx, assertCurrent, commitChange, currentSegmentationFor, runEngine } = ctx;
  const { reportOperationError, reportEngineWarnings, recordEngineWarnings, paramsLoss, refuse, refuseWithWarnings } = ctx;

  /**
   * Resultado de una operación que pisa a OTROS objetos (no a la pieza que reemplaza): se mueve como
   * bloque al primer hueco libre y se avisa si no cupo en la cama. Las piezas entre sí no se separan.
   */
  const clearOfOthers = (change: SceneChange): SceneChange => {
    const added = change.added ?? [];
    if (added.length === 0) return change;
    // La pieza de origen (quitada, o recortada a su remanente) no cuenta: las piezas salen de ella.
    const source = new Set([...(change.removedIds ?? []), ...(change.patches ?? []).map((p) => p.id)]);
    const others = get().objects.filter((o) => !source.has(o.id));
    const result = keepClearOfOthers(others, added, placementBedSize(get()));
    if (!result.moved) return change;
    if (!result.fits) get().addToast(tr('toast.placedOutsideBed'), 'warning');
    get().requestCameraPreset('ensure', result.parts.map((p) => p.id));
    return { ...change, added: result.parts };
  };
  /**
   * Avisos de un corte. Los de zonas lisas (no cabe un conector, o no alcanzó la cantidad) van en un solo mensaje: junto
   * al resultado solo queda a la vista una advertencia.
   */
  const reportCutWarnings = (warnings: readonly engine.EngineWarning[]) => {
    // Primero el de la cantidad: es el que se puede corregir, y un mensaje largo se recorta.
    const zones = FLAT_ZONE_WARNINGS.flatMap((code) => warnings.filter((w) => w.code === code));
    if (zones.length < 2) return reportEngineWarnings(warnings);
    reportEngineWarnings(warnings.filter((w) => !zones.includes(w)));
    recordEngineWarnings(zones);
    get().addToast(localizeWarnings(get().language, zones, get().unitSystem).join(' '), 'warning');
  };
  const byIds = (change: SceneChange, ids: readonly string[]) => change.added.filter((o) => ids.includes(o.id));

  const editable = (id: string) => {
    const obj = get().objects.find((o) => o.id === id);
    return obj && !obj.locked ? obj : null;
  };
  /** Como `editable`, pero rechaza referencias (no se dividen, ahuecan, cortan ni texturizan) con aviso. */
  const shapeable = (id: string) => {
    const obj = editable(id);
    if (obj && isReference(obj)) {
      refuse('reference.toast.notAllowed');
      return null;
    }
    return obj;
  };

  return {
    planeCutObject: async (id, options) => {
      const obj = shapeable(id);
      if (!obj) return [];
      const asked = paramsLoss.confirm({ operation: 'dialog.cut.title', pieces: [obj] });
      if (asked && !(await asked)) return [];
      return runExclusive('plane_cut', [], async () => {
        const { parts, change } = await runEngine('planeCut', { obj, options });
        // Primero se confirma que la pieza sigue vigente: un corte descartado no muestra avisos.
        assertCurrent([obj]);
        if (parts.length === 0) {
          refuseWithWarnings(change.warnings);
          return [];
        }
        // Las mitades no quedan encimadas: se separan unos milímetros o la superior va a la cama.
        const others = get().objects.filter((o) => o.id !== obj.id);
        const separated = separateCutHalves(others, parts, options.axis, placementBedSize(get()));
        // Con una sola mitad conservada que no queda en la cama, se aplica lo que eligió el usuario.
        const kept = resolveKeptHalf(others, separated.parts, options, placementBedSize(get()));
        // Si no, y aun así una mitad pisa a otro objeto, el par se mueve junto a un hueco libre.
        // Con `dropToBed` se respeta la elección (aunque se superponga: se avisa).
        const cleared = kept
          ? { ...change, added: [kept.part] }
          : clearOfOthers({ ...change, added: separated.parts });
        commitChange(cleared, { select: cleared.added.map((c) => c.id) });
        // Las mitades (o la conservada) se encuadran siempre, aunque ya estuvieran a la vista.
        get().requestCameraPreset('focus', cleared.added.map((c) => c.id));
        // El corte terminó: se vuelve a Seleccionar y se apaga la vista previa del plano.
        set((state) => ({
          activeTool: state.activeTool === 'cut' ? 'select' : state.activeTool,
          cutPreview: { ...state.cutPreview, active: false, objectId: null },
        }));
        // Justo antes del resultado: junto a él queda a la vista la última advertencia (p. ej. zonas sin conector).
        reportCutWarnings(change.warnings);
        const axis = userAxisLabel(options.axis);
        if (kept) {
          // La mitad conservada es la B (lado + del usuario) o la A (lado −), según el eje.
          const isB = (options.keepMode === 'positive') === (userAxisOfInternal(options.axis).sign > 0);
          const half = tr(isB ? 'cut.half.b' : 'cut.half.a', { axis });
          get().addResultToast(
            tr(kept.applied === 'freeSpot' ? 'toast.cutKeptFreeSpot' : 'toast.cutKeptDropped', { half }),
            'success',
          );
          if (kept.overlaps.length > 0) {
            get().addToast(tr('toast.cutKeptOverlaps', { half, names: kept.overlaps.join(', ') }), 'info');
          }
          if (!kept.fits) get().addToast(tr('toast.placedOutsideBed'), 'warning');
          return cleared.added;
        }
        get().addResultToast(
          tr('toast.cutDone', { a: tr('cut.half.a', { axis }), b: tr('cut.half.b', { axis }) }),
          'success',
        );
        if (!separated.fits) get().addToast(tr('toast.placedOutsideBed'), 'warning');
        return cleared.added;
      });
    },

    splitObjectForBed: async (id, request) => {
      const obj = shapeable(id);
      if (!obj) return null;
      const divide = async (plan: BedSplitPlan) => {
        const none = { plan, parts: [], joints: [], plateCount: 0 };
        if (request.dryRun) return none;
        if (plan.fitsWithoutCuts) {
          get().addToast(tr('toast.splitForBedFits'), 'info');
          return none;
        }
        const { result, change } = await runEngine('splitForBed', { obj, plan, options: { ...request.execute, bed: request.bed } });
        assertCurrent([obj]);
        // Lo que dijo el motor viaja con el grupo (se guarda en el .kura) y se muestra junto a cada unión.
        const notes = buildGroupNotes(change.warnings, result.assembly);
        commitChange({ ...change, added: attachNotesToParts(change.added ?? [], notes) }, { select: result.parts.map((p) => p.id) });
        // El grupo dividido se encuadra siempre (aunque haya otros objetos en escena).
        get().requestCameraPreset('focus', result.parts.map((p) => p.id));
        get().addResultToast(tr('toast.splitForBedDone', { count: result.parts.length, joints: result.joints.length }));
        // Las uniones que pasan a "para pegar" se resumen en un solo aviso con "Ver uniones".
        const glue = collapseGlueWarnings(change.warnings, result.joints.length);
        // Las partes sueltas que quedaron como pieza propia, igual: un aviso con la cuenta en vez de uno por parte.
        const fragments = collapseFragmentWarnings(glue.rest);
        reportEngineWarnings(fragments.rest);
        // El bus (MCP) sigue recibiendo el detalle por unión y por parte.
        ctx.recordEngineWarnings((change.warnings ?? []).filter((w) => !fragments.rest.includes(w)));
        if (fragments.count > 0) get().addToast(tr('realesUi.split.fragmentsKept', { count: fragments.count }), 'info');
        if (glue.count > 0) {
          get().addToast(tr('realesUi.split.glueSummary', { count: glue.count, total: glue.total }), 'info', {
            label: tr('realesUi.split.showJoints'),
            run: () => void focusById(SPLIT_JOINTS_ID),
            targetIds: result.parts.map((p) => p.id),
            transient: true,
          });
        }
        get().setSplitNotes(obj.id, notes);
        get().setSplitRequest(obj.id, { objectId: obj.id, request, historyDepth: get().past.length });
        return { plan, parts: result.parts, joints: result.joints, looseDowels: result.looseDowels, plateCount: result.plateCount, assembly: result.assembly };
      };
      // El plan solo no cambia la pieza, y si ya cabe tampoco: en ninguno de los dos casos se pregunta.
      return computeAskApply<BedSplitPlan, SplitForBedOutcome | null>(ctx, {
        name: 'split_for_bed',
        fallback: null,
        request: { operation: 'rediseno.action.splitForBed', pieces: request.dryRun ? [] : [obj] },
        compute: () => runEngine('splitPlan', { obj, bed: request.bed, options: request.plan }),
        changes: (plan) => !plan.fitsWithoutCuts,
        apply: divide,
      });
    },

    validateSplitAssembly: async (targets) => {
      try {
        // Solo lectura: corre en el Worker sin tomar el bloqueo de operaciones.
        return await ctx.runEngineDetached('validateAssembly', { objects: targets });
      } catch (err) {
        reportOperationError(err);
        return null;
      }
    },

    splitDisconnectedObject: async (id) => {
      const obj = shapeable(id);
      if (!obj) return [];
      // Una sola pieza suelta: no hay nada que separar y no se pierde nada.
      const single = hasLiveParameters(obj) && countMeshShells(obj.mesh) === 1;
      const asked = single ? null : paramsLoss.confirm({ operation: 'rediseno.action.splitParts', pieces: [obj] });
      if (asked && !(await asked)) return [];
      return runExclusive('split_parts', [], async () => {
        const { pieceCount, parts, change } = await runEngine('splitDisconnected', { obj });
        if (parts.length === 0) {
          get().addToast(tr('toast.splitPartsDone', { count: pieceCount }), 'info');
          return [obj];
        }
        assertCurrent([obj]);
        const cleared = clearOfOthers(change);
        commitChange(cleared, { select: parts.map((c) => c.id) });
        get().addResultToast(tr('toast.splitPartsDone', { count: parts.length }));
        // Partes que se cruzan (`PARTS_OVERLAP`): en un aviso y en la respuesta del comando.
        reportEngineWarnings(change.warnings);
        return byIds(cleared, parts.map((c) => c.id));
      });
    },

    splitObjectByColor: async (id, options = {}) => {
      const obj = shapeable(id);
      if (!obj) return [];
      // Sin zonas pintadas no hay nada que separar: se guía al usuario en vez de «Separado en 1 piezas».
      if (!hasPaintedFaces(obj.mesh)) {
        refuse('genUi.splitColors.none');
        return [];
      }
      const asked = paramsLoss.confirm({ operation: 'rediseno.action.splitColors', pieces: [obj] });
      if (asked && !(await asked)) return [];
      return runExclusive('split_colors', [], async () => {
        const { parts, change } = await runEngine('splitByColor', { obj, options });
        if (parts.length === 0) {
          refuse('genUi.splitColors.single');
          return [];
        }
        assertCurrent([obj]);
        const cleared = clearOfOthers(change);
        commitChange(cleared, { select: parts.map((c) => c.id) });
        // El aviso nombra los colores resultantes («Separado en 2 piezas: Blanco mate, Naranja»).
        const colors = [...new Set(parts.map((c) => colorName(get().language, c.color)))].join(', ');
        get().addResultToast(
          `${tCount(get().language, { one: 'genUi.splitColorsDone.one', other: 'genUi.splitColorsDone.other' }, parts.length)}: ${colors}`,
          'success',
        );
        reportEngineWarnings(change.warnings);
        return byIds(cleared, parts.map((c) => c.id));
      });
    },

    generateMoldForObject: async (id, options, placement) => {
      const found = get().objects.find((o) => o.id === id);
      const obj = found && isReference(found) ? shapeable(id) : found;
      if (!obj) return [];
      return runExclusive('generate_mold', [], async () => {
        await get().initEngine();
        const { parts, change } = await runEngine('mold', { obj, options });
        if (parts.length === 0) return [];
        assertCurrent([obj]);
        // Las mitades se mueven juntas, como un bloque, a un hueco libre a un lado de la pieza original, con una
        // separación que se ve en perspectiva (`MOLD_GAP_MM`).
        // Si una pieza del molde queda sobre otra (p. ej. el positivo dentro de la caja), va sola a otro hueco.
        const spot = placement === 'origin' ? { parts, fits: true } : placePartsInFreeSpot(get().objects, parts, placementBedSize(get()), MOLD_GAP_MM);
        const placed = spot.parts;
        commitChange({ ...change, added: placed }, { select: placed.map((c) => c.id), spawned: placed });
        const names = placed.map((c) => c.name).join(', ');
        get().addResultToast(tCount(get().language, { one: 'toast.moldDone.one', other: 'toast.moldDone.other' }, placed.length, { names }));
        if (!spot.fits) get().addToast(tr('toast.placedOutsideBed'), 'warning');
        // El molde queda en un hueco libre que puede estar fuera de la vista: se encuadra siempre.
        get().requestCameraPreset('focus', placed.map((c) => c.id));
        return placed;
      });
    },

    detectObjectStructures: async (id, creaseAngleDeg, limits = {}) => {
      const state = get();
      const obj = resolveStructureTarget(state.objects, state.selectedIds, id);
      if (!obj) return null;
      if (isReference(obj)) {
        refuse('reference.toast.notAllowed');
        return null;
      }
      const angle = typeof creaseAngleDeg === 'number' && Number.isFinite(creaseAngleDeg)
        ? creaseAngleDeg
        : state.segmentationCreaseDeg;
      set({ segmentationCreaseDeg: angle });
      const announce = (count: number) => void get().addToast(
        tCount(get().language, { one: 'toast.structuresDetected.one', other: 'toast.structuresDetected.other' }, count),
        'success',
      );
      // Ya detectado sobre esta malla con esta sensibilidad: el mismo resultado y su aviso, sin repetir el cálculo.
      const current = currentSegmentationFor(obj);
      const asked = JSON.stringify([limits.minRegionPercent, limits.maxRegions]);
      if (current?.creaseAngleDeg === angle && (limitsOf.get(current) ?? NO_LIMITS) === asked) {
        announce(current.regions.length);
        return current;
      }
      return runExclusive('detect_structures', null, async () => {
        await get().initEngine();
        const result = await runEngine('detectStructures', { obj, creaseAngleDeg: angle, ...limits });
        limitsOf.set(result, asked);
        set({ activeSegmentation: result });
        announce(result.regions.length);
        return result;
      });
    },

    colorizeDetectedStructures: async (id, creaseAngleDeg) => {
      const state = get();
      const obj = resolveStructureTarget(state.objects, state.selectedIds, id, state.activeSegmentation?.objectId);
      if (!obj || obj.locked) return false;
      const current = creaseAngleDeg === undefined ? currentSegmentationFor(obj) : null;
      const segmentation = current ?? (await get().detectObjectStructures(obj.id, creaseAngleDeg));
      if (!segmentation || segmentation.regions.length === 0) return false;
      try {
        commitChange(ops.colorizeStructures(opCtx(), obj, segmentation));
        get().addResultToast(tr('toast.structuresColorized', { count: segmentation.regions.length }));
        return true;
      } catch (err) {
        reportOperationError(err);
        return false;
      }
    },

    extractDetectedStructure: async (regionId, removeFromSource = false) => {
      const seg = get().activeSegmentation;
      if (!seg) return null;
      const obj = get().objects.find((o) => o.id === seg.objectId);
      if (!obj || (removeFromSource && obj.locked)) return null;
      const region = seg.regions.find((r) => r.id === regionId);
      if (!region) return null;

      const asked = removeFromSource ? paramsLoss.confirm({ operation: 'inspector.struct.detach', pieces: [obj] }) : null;
      if (asked && !(await asked)) return null;
      return runExclusive('extract_structure', null, async () => {
        // Índices calculados sobre otra malla no se aplican: se descarta la segmentación.
        if (!segmentationMatchesMesh(obj.mesh, seg)) {
          set({ activeSegmentation: null });
          throw new engine.EngineError('SEGMENTATION_STALE');
        }
        await get().initEngine();
        const { extracted, change } = await runEngine('extractStructure', { obj, segmentation: seg, region, removeFromSource });
        assertCurrent([obj]);
        // La pieza extraída no queda dentro del objeto de origen: va a un hueco libre.
        const cleared = clearOfOthers(change);
        const placed = byIds(cleared, [extracted.id])[0] ?? extracted;
        commitChange(cleared, {
          select: [placed.id],
          spawned: [placed],
          extra: removeFromSource ? { activeSegmentation: null } : {},
        });
        get().addResultToast(tr('toast.structureExtracted', { name: placed.name }));
        return placed;
      });
    },

    splitAllDetectedObjectStructures: async (id) => {
      const state = get();
      const obj = resolveStructureTarget(state.objects, state.selectedIds, id, state.activeSegmentation?.objectId);
      if (!obj || obj.locked || isReference(obj)) return [];
      const segmentation = currentSegmentationFor(obj) ?? (await get().detectObjectStructures(obj.id));
      if (!segmentation || segmentation.regions.length === 0) return [];

      const asked = paramsLoss.confirm({ operation: 'inspector.struct.splitAllBtn', pieces: [obj] });
      if (asked && !(await asked)) return [];
      return runExclusive('split_structures', [], async () => {
        await get().initEngine();
        const { parts, change } = await runEngine('splitStructures', { obj, segmentation });
        if (parts.length === 0) return [];
        assertCurrent([obj]);
        const cleared = clearOfOthers(change);
        const placed = byIds(cleared, parts.map((c) => c.id));
        commitChange(cleared, { select: placed.map((c) => c.id), spawned: placed, extra: { activeSegmentation: null } });
        get().addResultToast(tr('toast.structuresSplitAll', { count: parts.length }));
        return placed;
      });
    },
  };
}
