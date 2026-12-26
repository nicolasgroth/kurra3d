/**
 * @file src/store/slices/geometrySlice.ts
 * @description Slice de operaciones geométricas sobre objetos existentes: booleanas, aplicar
 * huecos, ahuecar, simplificar, refinar, envolvente, reflejar, textura, goma, proyección e
 * imprimibilidad (la pintura vive en `paintSlice`). Cada acción valida bloqueos, delega en `src/core/operations` y
 * aplica el `SceneChange` con historial y aviso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { noteHollowDrain } from '../hollowDrainNotes';
import { focusById } from '../../utils/focusById';
import { boxesOverlap } from '../../core/scene/overlap';
import { subtractContact } from '../../core/scene/subtractContact';
import { isReference } from '../../core/scene/objectRole';
import * as ops from '../../core/operations';
import { resolveBooleanInputs, resolveHoleScope, resolveHullTargets, touchingHoleScope } from '../../core/scene/sceneRules';
import { dissolveLoneAddonGroups } from '../../core/scene/addonGroups';
import { withAddonPosts } from '../../core/operations/addonPostMerge';
import { OPERATION_DEFAULTS } from '../../engine/operationLimits';
import { classifySimplifyResult } from '../../core/operations/simplifyOutcome';
import type { SimplifyRequest } from '../../engine/simplify';
import { simplifyPct } from '../../i18n/simplifyNumbers';
import { simplifyBlockedToast, simplifyChecksText, simplifySafeAppliedSentence, simplifyWarningText } from '../../i18n/simplifyWarnings';
import { isEngineCancelled } from '../../core/operations/engineClient';
import { sceneSimplifyReport } from './simplifyPreviewSlice';
import { formatNumber } from '../../utils/plural';
import type { StoreContext } from '../storeContext';
import type { KuraStoreState } from '../storeTypes';
import { userAxisLabel } from '../../core/scene/displayAxes';
import { formatLocaleNumber } from '../../i18n/numberLocale';
import { holeScopeLines, subtractScopeLines } from '../holeScopeLabel';
import { useOffscreenPieces } from '../offscreenPieces';
import { printabilityPlacement, printabilityTarget } from '../printabilityTarget';
import { currentPrintReport } from '../printReportSelectors';
import { printPosedObject } from '../sceneLayout';
import { undoToastAction } from '../toastActionState';
import { afterPointerRelease } from '../../utils/pointerRelease';

export function createGeometrySlice(ctx: StoreContext): Partial<KuraStoreState> {
  const { set, get, tr, pushHistory, runExclusive, rejectWhileLocked, opCtx, assertCurrent, commitChange, runtime, runEngine } = ctx;
  const { reportOperationError, reportEngineWarnings, recordEngineWarnings, paramsLoss, refuse, refuseWithWarnings } = ctx;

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
    runBooleanOnSelection: async (op, explicitTargetId, explicitToolId, options) => {
      const { objects, selectedIds } = get();
      const inputs = resolveBooleanInputs(objects, selectedIds, explicitTargetId, explicitToolId);
      if (!inputs) {
        const asked = explicitTargetId ? [explicitTargetId, ...[explicitToolId ?? []].flat()] : selectedIds;
        if (objects.some((o) => asked.includes(o.id) && isReference(o))) refuse('reference.toast.notAllowed');
        return null;
      }
      if (rejectWhileLocked()) return null;
      const all = [inputs.target, inputs.tool, ...inputs.extrasInSceneOrder];
      // Los objetos bloqueados no se consumen ni se modifican.
      if (all.some((o) => o.locked)) {
        refuse('store.error.locked', { kind: 'error' });
        return null;
      }
      // Restar o intersectar piezas que no se tocan no cambia nada: se avisa sin crear paso de historial.
      const tools = [inputs.tool, ...inputs.extras];
      // En la resta se mira la forma (`subtractContact`); la duda la resuelve la propia operación.
      const contacts = op === 'subtract' ? tools.map((tool) => subtractContact(inputs.target, tool)) : [];
      if (op === 'subtract' ? contacts.every((c) => c === 'none') : op === 'intersect' && !tools.some((tool) => boxesOverlap(inputs.target, tool))) {
        refuse('toast.booleanNoContact');
        return null;
      }
      // En la resta las herramientas se consumen: solo importa la base. Unir e intersectar funden todas.
      // En la resta, el mismo cuadro dice qué se quita de qué (unir e intersectar no lo necesitan).
      const detail = options?.detail ?? (op === 'subtract'
        ? subtractScopeLines(get().language, inputs.target, tools, useOffscreenPieces.getState().ids).join(' ')
        : undefined);
      // Si las piezas se conservan, ninguna pierde sus parámetros.
      const asked = options?.keepTools ? null : paramsLoss.confirm({ operation: `inspector.op.${op}`, pieces: op === 'subtract' ? [inputs.target] : all, detail, conditional: op === 'subtract' && !contacts.includes('cuts') });
      if (asked && !(await asked)) return null;
      return runExclusive(`boolean:${op}`, null, async () => {
        const { result, change } = await runEngine('boolean', {
          target: inputs.target,
          tools: [inputs.tool, ...inputs.extras],
          op,
          keepTools: options?.keepTools,
          name: options?.name ?? opCtx().naming.booleanResult(op, all),
        });
        assertCurrent(all);
        // Piezas que no se tocan: aviso BOOLEAN_NO_EFFECT, sin cambio de escena ni historial.
        if (!result) {
          refuseWithWarnings(change.warnings);
          return null;
        }
        commitChange(change, { select: [result.id] });
        get().addResultToast(tr(`toast.booleanDone.${op}`));
        return result;
      });
    },

    applyHolesOnSolids: async (options) => {
      const { objects, selectedIds } = get();
      // Los objetos bloqueados ni se recortan ni se consumen.
      const scope = resolveHoleScope(objects, selectedIds);
      if (scope.solids.length === 0 || scope.holes.length === 0) {
        // Los botones no se muestran en este caso; la paleta y el atajo sí llegan aquí.
        refuse('rediseno.reason.noSubtractions');
        return false;
      }
      if (rejectWhileLocked()) return false;
      // Solo se recortan los sólidos que algún negativo toca, y solo se consumen esos negativos: los
      // objetos ajenos no se reconstruyen ni quedan seleccionados (evita una segunda resta por error).
      const touching = touchingHoleScope(scope.solids, scope.holes);
      // Los postes de torreta se unen a su pieza al restar: entran juntos al alcance.
      const solids = withAddonPosts(scope.solids, touching.solids);
      const { holes } = touching;
      if (solids.length === 0) {
        refuse('toast.booleanNoContact');
        return false;
      }
      const detail = options?.detail ?? holeScopeLines(get().language, objects, selectedIds, useOffscreenPieces.getState().ids).join(' ');
      const asked = paramsLoss.confirm({ operation: 'rediseno.action.applyHoles', pieces: solids, detail, conditional: !touching.pairs.some((p) => p.sure) });
      if (asked && !(await asked)) return false;
      return runExclusive('apply_holes', false, async () => {
        const { updated, change } = await runEngine('applyHoles', { solids, holes });
        assertCurrent([...solids, ...holes]);
        // Las cajas se cruzaban pero ningún negativo quita volumen: la escena queda igual, sin paso de historial.
        if (change.removedIds.length === 0) {
          refuse('toast.booleanNoContact');
          return false;
        }
        commitChange(change, { select: updated.map((s) => s.id) });
        // El grupo que creó una torreta para sus piezas deja de tener sentido si solo queda la pieza.
        const scene = { objects: get().objects, groups: get().groups };
        const tidy = dissolveLoneAddonGroups(scene);
        if (tidy !== scene) set({ objects: tidy.objects, groups: tidy.groups });
        get().addResultToast(tr('toast.booleanDone.subtract'));
        return true;
      });
    },

    hollowObject: async (id, options) => {
      const obj = shapeable(id);
      if (!obj) return false;
      const asked = paramsLoss.confirm({ operation: 'rediseno.action.hollow', pieces: [obj] });
      if (asked && !(await asked)) return false;
      return runExclusive('hollow', false, async () => {
        const change = await runEngine('hollow', { obj, options, printRotation: printPosedObject(get(), obj).rotation });
        assertCurrent([obj]);
        commitChange(change);
        noteHollowDrain(get().objects.find((o) => o.id === id)?.mesh, change.warnings ?? []);
        // Muestra la pared con un corte de sección temporal (el aviso explica cómo volver).
        get().showInteriorSection(id);
        get().addResultToast(tr('toast.hollowDone', { thickness: options.wallThickness }));
        // Es el aviso que queda a la vista: también trae «Deshacer» (el resultado ya quedó en el histórico).
        if (!options.drainHole) get().addToast(tr('toast.hollowSealed'), 'info', undefined, { undoable: true });
        reportEngineWarnings(change.warnings);
        return true;
      });
    },

    simplifySelectedMesh: async (id, request, options = {}) => {
      const obj = editable(id);
      if (!obj) return false;
      const req: SimplifyRequest = typeof request === 'number' ? { mode: 'tolerance', toleranceMm: request } : request;
      const { inPanel = false, onFailure } = options;
      const asked = paramsLoss.confirm({ operation: 'rediseno.action.simplify', pieces: [obj], conditional: true });
      if (asked && !(await asked)) return false;
      return runExclusive('simplify', false, async () => {
        const running = get().busyProgress;
        if (running) set({ busyProgress: { ...running, simplify: { mode: req.mode, triangles: obj.stats.triangles } } });
        // La vista previa con la misma malla y parámetros ya lo calculó: se reutiliza en vez de recalcular.
        const previewed = get().consumeSimplifyPreview(obj, req);
        if (!previewed) await get().initEngine();
        const change = previewed ?? await runEngine('simplify', { obj, request: req });
        assertCurrent([obj]);
        const lang = get().language;
        const before = obj.stats.triangles;
        // Informe y avisos usan la malla real de la escena (el motor cuenta la soldada; puede diferir en unos pocos).
        const report = sceneSimplifyReport(obj, change);
        const blocked = !report.applied && (report.destructive?.length ?? 0) > 0;
        options.onReport?.(report);
        // Sin reducción, «Sin pérdida» rechazado o destructivo: no hay paso de historial y el aviso dice por qué.
        if (!report.applied) {
          // Con el panel abierto el informe ya dice por qué no se aplicó: sin aviso repetido.
          if (inPanel) return false;
          if (blocked) {
            get().addToast(simplifyBlockedToast(lang, report), 'info');
          } else if (report.warnings.includes('no_reduction')) {
            const key = req.mode === 'tolerance' ? 'toast.simplifyNoChange' : 'simplify.toast.noChange';
            get().addToast(tr(key, { tris: formatNumber(lang, before) }), 'info');
          } else {
            get().addToast(tr('simplify.toast.losslessRejected', { reasons: simplifyWarningText(lang, report, report.rejectedBy) }), 'info');
          }
          return false;
        }
        commitChange(change);
        // Los avisos de volumen y agujeros del motor repiten (y a veces contradicen) lo que dice el informe: se dicen una vez, abajo.
        // Siguen en la respuesta del bus (MCP): solo se omite su aviso en pantalla.
        const repeated = (w: { code: string }) => w.code === 'SIMPLIFY_VOLUME_CHANGED' || w.code === 'SIMPLIFY_GENUS_CHANGED';
        reportEngineWarnings(change.warnings.filter((w) => !repeated(w)));
        recordEngineWarnings(change.warnings.filter(repeated));
        const tris = change.patches[0].patch.stats?.triangles ?? report.trianglesAfter;
        const outcome = classifySimplifyResult(before, tris);
        const counts = { before: formatNumber(lang, before), tris: formatNumber(lang, tris) };
        const undo = undoToastAction(tr('toast.undo'), () => get().past, () => get().undo(), true, true);
        // Con el panel abierto: un solo aviso corto con «Deshacer»; el detalle está en el informe del panel.
        if (inPanel) {
          // Un solo mensaje por resultado: si se aplicó la versión segura, lo dice (el informe del panel trae el detalle).
          const safe = report.appliedVariant === 'safe';
          get().addToast(tr(safe ? 'simplify.toast.shortSafe' : 'simplify.toast.short', { before: counts.before, after: counts.tris }), safe ? 'info' : 'success', undo);
          return true;
        }
        // Menos de 1 % de reducción no se anuncia como éxito: ese aviso reemplaza al de resultado (uno solo, con «Deshacer»).
        if (outcome === 'marginal') {
          get().addToast(tr(req.mode === 'tolerance' ? 'toast.simplifyMarginal' : 'simplify.toast.marginal', counts), 'info', undo);
          return true;
        }
        // Siempre: triángulos antes -> después y cambio de volumen en % (el aviso de > 2 % sigue aparte).
        const pct = report.volumeChangePct;
        const delta = simplifyPct(lang, pct, true);
        // Avisos de la verificación (género, volumen, desviación, objetivo) en el mismo aviso: deja de ser «éxito».
        const checks = report.warnings.filter((w) => w !== 'no_reduction');
        const { calm, check } = simplifyChecksText(lang, report, checks);
        const plain = tr('realesMotor.simplifyResult', { before: counts.before, after: counts.tris, delta });
        // Se aplicó la versión segura en lugar de lo pedido: el aviso lo dice primero.
        const result = report.appliedVariant === 'safe' ? `${simplifySafeAppliedSentence(lang, report)} ${plain}` : plain;
        // Bajo el umbral de 0,2 mm solo la frase tranquilizadora; sobre él, «Revisa el resultado» (nunca las dos).
        const text = [result, calm, check].filter(Boolean).join(' ');
        get().addToast(
          text,
          check !== '' || report.appliedVariant === 'safe' ? 'info' : 'success',
          // Persistente: Simplificar tarda (minutos en mallas de millones) y el aviso no debe caducar antes de que se vea.
          undo,
        );
        return true;
      }, {
        onError: (err) => {
          if (isEngineCancelled(err)) ctx.noticeCancelled();
          else if (!onFailure?.(err)) reportOperationError(err);
        },
      });
    },

    refineSelectedMesh: async (id, targetEdgeLengthMm, smooth = false) => {
      const obj = editable(id);
      if (!obj) return false;
      const asked = paramsLoss.confirm({ operation: 'rediseno.action.refine', pieces: [obj] });
      if (asked && !(await asked)) return false;
      return runExclusive('refine', false, async () => {
        await get().initEngine();
        const change = await runEngine('refine', { obj, edgeMm: targetEdgeLengthMm, smooth });
        assertCurrent([obj]);
        commitChange(change);
        const tris = change.patches[0].patch.stats!.triangles;
        get().addResultToast(tr('toast.refineDone', { tris: formatNumber(get().language, tris) }));
        reportEngineWarnings(change.warnings);
        return true;
      });
    },

    runConvexHull: async (ids, name) => {
      const { objects, selectedIds } = get();
      const targetObjs = resolveHullTargets(objects, selectedIds, ids);
      if (targetObjs.length === 0) {
        const asked = ids ?? selectedIds;
        if (objects.some((o) => asked.includes(o.id) && isReference(o))) refuse('reference.toast.notAllowed');
        return null;
      }
      return runExclusive('convex_hull', null, async () => {
        await get().initEngine();
        const { result, change } = await runEngine('convexHull', { targets: targetObjs, name });
        assertCurrent(targetObjs);
        commitChange(change, { select: [result.id], spawned: [result] });
        get().addResultToast(tr('toast.hullDone'));
        return result;
      });
    },

    mirrorObject: (id, axis) => {
      const obj = editable(id);
      if (!obj) return false;
      // Síncrona cuando no hay que preguntar. Si pregunta, devuelve false (todavía no hizo nada) y se aplica al aceptar.
      const asked = paramsLoss.confirm({ operation: 'menu.mirror', pieces: [obj], ignoreLock: true });
      if (asked) {
        void asked.then((ok) => ok && ctx.runUnattended((view) => view.get().mirrorObject(id, axis)));
        return false;
      }
      try {
        const change = ops.mirrorObject(opCtx(), obj, axis);
        commitChange(change, {
          extra: { activeSegmentation: get().activeSegmentation?.objectId === id ? null : get().activeSegmentation },
        });
        get().addResultToast(tr('toast.mirrored', { axis: userAxisLabel(axis) }));
        return true;
      } catch (err) {
        reportOperationError(err);
        return false;
      }
    },

    applyTextureToObject: (id, options) => {
      const obj = shapeable(id);
      if (!obj) return false;
      // Igual que Espejar: si pregunta, devuelve false y se aplica al aceptar. Quitar la textura (`none`) no pierde nada.
      const asked = options.pattern === 'none' ? null : paramsLoss.confirm({ operation: 'inspector.op.applyTexture', pieces: [obj], ignoreLock: true });
      if (asked) {
        void asked.then((ok) => ok && ctx.runUnattended((view) => view.get().applyTextureToObject(id, options)));
        return false;
      }
      try {
        commitChange(ops.textureObject(opCtx(), obj, options));
        get().addResultToast(options.pattern === 'none'
          ? tr('toast.textureRemoved')
          : tr('toast.textureDone', { pattern: tr(`inspector.texture.${options.pattern}`) }));
        return true;
      } catch (err) {
        reportOperationError(err);
        return false;
      }
    },

    eraseSphereOnObject: async (id, worldCenter, radiusMm) => {
      const obj = shapeable(id);
      if (!obj) return;
      const asked = paramsLoss.confirm({ operation: 'topbar.tool.erase', pieces: [obj], beforeAsk: afterPointerRelease });
      if (asked && !(await asked)) return undefined;
      return runExclusive('erase', undefined, async () => {
        const change = await runEngine('erase', { obj, center: worldCenter, radiusMm: radiusMm ?? get().eraseRadiusMm });
        assertCurrent([obj]);
        commitChange(change);
        get().addResultToast(tr('toast.erased'));
      });
    },

    projectOnObjectSurface: async (id, options) => {
      const obj = shapeable(id);
      if (!obj) return null;
      const asked = paramsLoss.confirm({ operation: 'dialog.project.title', pieces: [obj] });
      if (asked && !(await asked)) return null;
      return runExclusive('project_surface', null, async () => {
        await get().initEngine();
        const change = await runEngine('projectSurface', { obj, options });
        assertCurrent([obj]);
        commitChange(change, { select: [id] });
        get().addResultToast(tr('toast.projectDone', { name: obj.name }));
        get().requestCameraPreset('ensure', [id]);
        return get().objects.find((o) => o.id === id) ?? null;
      });
    },

    runPrintabilityCheck: async (
      id,
      infillPercent: number = OPERATION_DEFAULTS.printability.infillPercent,
      overhangAngleDeg: number = OPERATION_DEFAULTS.printability.overhangAngleDeg,
      minWallMm,
      materialPreset,
    ) => {
      const obj = get().objects.find((o) => o.id === id);
      if (!obj) return null;
      if (isReference(obj)) {
        refuse('reference.toast.notAllowed');
        return null;
      }
      try {
        // Antes de esperar: si la cama cambia mientras se analiza, el informe nace desactualizado.
        const placement = printabilityPlacement(get(), obj);
        // Solo lectura: corre en el Worker sin tomar el bloqueo de operaciones.
        const report = await ctx.runEngineDetached('printability', {
          ...printabilityTarget(get(), obj),
          materialId: materialPreset ?? obj.materialPreset ?? 'pla_matte',
          infillPercent,
          overhangAngleDeg,
          minWallMm,
        });
        // Si la pieza cambió mientras se analizaba, el informe ya no corresponde y no se muestra (la misma regla que lo
        // oculta después: que la placa entera se recoloque no la cambia).
        const shown = { activePrintReport: report, printReportSource: obj, printReportPlacement: placement };
        if (!currentPrintReport({ ...get(), ...shown }, id)) return report;
        set({ ...shown, showOverhangs: report.overhangFaceCount > 0 });
        get().addToast(
          `${tr('toast.printabilityDone', { score: report.score, weight: formatLocaleNumber(get().language, report.estimatedWeightGrams, { maxFrac: 1, minFrac: 1 }) })} ${tr('toast.printabilityHelp')}`,
          report.score >= 70 ? 'success' : 'info',
          { label: tr('toastDetail.button'), detail: true, run: () => void focusById('kura-print-report'), targetIds: [id], transient: true },
        );
        return report;
      } catch (err) {
        reportOperationError(err);
        return null;
      }
    },
  };
}
