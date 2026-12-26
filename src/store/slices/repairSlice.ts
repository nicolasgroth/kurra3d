/**
 * @file src/store/slices/repairSlice.ts
 * @description Slice de "Reparar malla": diagnosticar (solo lectura, resalta bordes abiertos) y
 * reparar en el Worker del motor con progreso, cancelación y un paso de deshacer (también para quitar las partes
 * diminutas con `removeTinyShells`). El aviso final resume lo hecho; los avisos del motor dicen lo que no se pudo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type * as engine from '../../engine';
import type { SceneChange } from '../../core/operations/operationTypes';
import { formatNumber } from '../../utils/plural';
import { focusById } from '../../utils/focusById';
import { isRepairFailure, noteRepairFailure, repairLeftOpen } from '../repairLeftOpen';

/** Id de la tarjeta de estadísticas de geometría del inspector (destino de «Ver detalle»). */
export const GEOMETRY_STATS_ID = 'kura-geometry-stats';
import type { SceneObject } from '../../types/kura';
import type { StoreContext } from '../storeContext';
import type { KuraStoreState } from '../storeTypes';

/**
 * Un solo aviso de agujeros por código al reparar varias mallas: la suma y el mayor. A la vista queda una advertencia, y
 * la de la última malla escondía un agujero más grande de otra.
 */
export function mergeHoleWarnings(warnings: readonly engine.EngineWarning[]): engine.EngineWarning[] {
  const merged = new Map<string, engine.EngineWarning>();
  const rest: engine.EngineWarning[] = [];
  for (const w of warnings) {
    if (typeof w.params.count !== 'number' || typeof w.params.sizeMm !== 'number') {
      rest.push(w);
      continue;
    }
    const seen = merged.get(w.code)?.params;
    merged.set(w.code, seen
      ? { ...w, params: { ...w.params, count: Number(seen.count) + w.params.count, sizeMm: Math.max(Number(seen.sizeMm), w.params.sizeMm) } }
      : w);
  }
  return [...rest, ...merged.values()];
}

/**
 * Texto corto de lo que hizo la reparación (claves `repair.part.*`). Las partes quitadas se nombran por separado: los
 * restos como astillas y las diminutas cerradas que se quitaron por `removeTinyShells` como cuerpos sueltos diminutos.
 */
export function repairSummaryText(tr: StoreContext['tr'], lang: KuraStoreState['language'], r: engine.MeshRepairReport): string {
  const n = (x: number) => formatNumber(lang, x);
  const parts: string[] = [];
  if (r.filledHoles > 0) parts.push(tr('repair.part.holes', { count: n(r.filledHoles) }));
  if (r.removedDuplicate + r.removedDegenerate > 0) parts.push(tr('repair.part.faces', { count: n(r.removedDuplicate + r.removedDegenerate) }));
  if (r.removedLoose > 0) parts.push(tr('repair.part.looseFaces', { count: n(r.removedLoose) }));
  if (r.flippedFaces > 0) parts.push(tr('repair.part.flipped', { count: n(r.flippedFaces) }));
  if (r.reorientedShells > 0) parts.push(tr('repair.part.shellsFlipped', { count: n(r.reorientedShells) }));
  if (r.splitVertices + r.droppedFaces > 0 && r.before.nonManifoldEdges > 0) parts.push(tr('repair.part.nonManifold', { count: n(r.before.nonManifoldEdges) }));
  // Sin aristas de más de dos caras en la original (partes que solo se tocaban en un punto, o que se juntaron al soldar).
  else {
    if (r.splitVertices > 0) parts.push(tr('repair.part.splitVertices', { count: n(r.splitVertices) }));
    if (r.droppedFaces > 0) parts.push(tr('repair.part.droppedFaces', { count: n(r.droppedFaces) }));
  }
  const tiny = r.removedTinyShells;
  if (r.removedShells - tiny > 0) parts.push(tr('repair.part.shells', { count: n(r.removedShells - tiny) }));
  if (tiny > 0) parts.push(tr('repair.part.tinyRemoved', { count: n(tiny) }));
  if (r.unverifiedShells > 0) parts.push(tr('repair.part.unverified', { count: n(r.unverifiedShells) }));
  if (parts.length === 0) parts.push(tr('repair.part.welded'));
  return parts.join(' · ');
}

/**
 * Reparar una malla cerrada no la cambia, salvo que se pida soldar más lejos o quitar partes diminutas: una primitiva,
 * un texto o una rosca salen siempre cerrados, así que por ellos solo se pregunta en esos casos.
 */
const repairMayChange = (obj: SceneObject, options?: { weldMm?: number; removeTinyShells?: boolean }): boolean =>
  !obj.stats.isManifold || options?.weldMm !== undefined || options?.removeTinyShells === true;

/** Diagnóstico ya calculado de cada versión de malla, y el que está en curso (se liberan con la malla). */
const diagnosisCache = new WeakMap<object, engine.MeshDiagnosis>();
const diagnosisPending = new WeakMap<object, Promise<engine.MeshDiagnosis>>();

export function createRepairSlice(ctx: StoreContext): Partial<KuraStoreState> {
  const { set, get, tr, runExclusive, assertCurrent, commitChange, runEngine, reportEngineWarnings, reportOperationError } = ctx;
  /** Repara en el motor; si no logra cerrar la malla, lo deja anotado para no volver a proponerlo con ella. */
  const runRepair = async (args: Parameters<typeof runEngine<'repair'>>[1]) => {
    try {
      return await runEngine('repair', args);
    } catch (err) {
      noteRepairFailure(args.obj.mesh, err, args.options);
      throw err;
    }
  };

  return {
    meshDiagnosis: null,
    clearMeshDiagnosis: () => set({ meshDiagnosis: null }),

    diagnoseObjectMesh: async (id, options) => {
      const obj = get().objects.find((o) => o.id === id);
      if (!obj) return null;
      try {
        let diagnosis = diagnosisCache.get(obj.mesh);
        if (!diagnosis) {
          let job = diagnosisPending.get(obj.mesh);
          if (!job) {
            job = ctx.runEngineDetached('diagnoseMesh', { mesh: { positions: obj.mesh.positions, indices: obj.mesh.indices } });
            diagnosisPending.set(obj.mesh, job);
          }
          try {
            diagnosis = await job;
          } finally {
            diagnosisPending.delete(obj.mesh);
          }
          diagnosisCache.set(obj.mesh, diagnosis);
        }
        const shown = !options?.background || get().selectedIds.includes(id);
        if (shown && get().objects.find((o) => o.id === id)?.mesh === obj.mesh) {
          // Un diagnóstico solo informativo no apaga un resaltado ya pedido para esa misma malla.
          const prev = get().meshDiagnosis;
          const keep = prev?.objectId === id && prev.mesh === obj.mesh && prev.highlight !== false;
          const highlight = options?.highlight === false && !keep ? false : undefined;
          set({ meshDiagnosis: { objectId: id, mesh: obj.mesh, diagnosis, ...(highlight === false ? { highlight } : {}) } });
        }
        return diagnosis;
      } catch (err) {
        reportOperationError(err);
        return null;
      }
    },

    setOpenEdgesVisible: async (id, visible) => {
      const obj = get().objects.find((o) => o.id === id);
      const prev = get().meshDiagnosis;
      if (!obj) return;
      if (prev && prev.objectId === id && prev.mesh === obj.mesh) {
        set({ meshDiagnosis: { ...prev, highlight: visible } });
        return;
      }
      if (!visible) return;
      await get().diagnoseObjectMesh(id);
    },

    repairObjectMesh: async (id, options) => {
      const obj = get().objects.find((o) => o.id === id);
      if (!obj) return null;
      if (obj.locked) {
        ctx.refuse('store.error.locked', { kind: 'error' });
        return null;
      }
      const asked = ctx.paramsLoss.confirm({ operation: 'rediseno.action.repair', pieces: [obj].filter((o) => repairMayChange(o, options)) });
      if (asked && !(await asked)) return null;
      return runExclusive('repair', null, async () => {
        await get().initEngine();
        const { report, change } = await runRepair({ obj, options });
        assertCurrent([obj]);
        if (!report.changed) {
          const unverified = report.unverifiedShells;
          get().addToast(unverified > 0 ? tr('toast.repairNothingUnverified', { count: formatNumber(get().language, unverified) }) : tr('toast.repairNothing'), 'info');
          reportEngineWarnings(change.warnings);
          return report;
        }
        commitChange(change, { extra: { meshDiagnosis: null } });
        // Antes del resumen: a la vista caben dos avisos y una advertencia se queda, un resultado no.
        reportEngineWarnings(change.warnings);
        // El aviso dice qué se reparó y cómo cambió la malla, y lleva a las estadísticas del inspector.
        const lang = get().language;
        const after = get().objects.find((o) => o.id === id)?.stats.triangles ?? obj.stats.triangles;
        const tris = tr('ux3.repair.tris', { before: formatNumber(lang, obj.stats.triangles), after: formatNumber(lang, after) });
        get().addResultToast(
          `${tr('toast.repairDone', { summary: repairSummaryText(tr, lang, report) })} · ${tris}`,
          'success',
          { label: tr('toastDetail.button'), detail: true, run: () => void focusById(GEOMETRY_STATS_ID), targetIds: [id], transient: true },
        );
        return report;
      });
    },

    repairObjectMeshes: async (groups) => {
      // Cada grupo comparte una malla: se repara una vez y el resultado se aplica a todas sus piezas.
      const targets = groups
        .map((ids) => ids.map((id) => get().objects.find((o) => o.id === id)).filter((o): o is NonNullable<typeof o> => Boolean(o) && !o!.locked))
        .filter((objs) => objs.length > 0);
      if (targets.length === 0) return null;
      const asked = ctx.paramsLoss.confirm({ operation: 'rediseno.action.repair', pieces: targets.flat().filter((o) => repairMayChange(o)) });
      if (asked && !(await asked)) return null;
      return runExclusive('repair', null, async () => {
        await get().initEngine();
        const patches: SceneChange['patches'] = [];
        const warnings: engine.EngineWarning[] = [];
        const failed: string[] = [];
        let closed = 0;
        let pieces = 0;
        for (const objs of targets) {
          const [first, ...rest] = objs;
          // Una malla que no se puede cerrar no impide reparar las demás, y no se repite si ya se sabía.
          const done = repairLeftOpen(first.mesh) ? null : await runRepair({ obj: first }).catch((err: unknown) => {
            if (isRepairFailure(err)) return null;
            throw err;
          });
          assertCurrent(objs);
          if (!done) {
            failed.push(first.name);
            continue;
          }
          const { report, change } = done;
          warnings.push(...change.warnings);
          const patch = change.patches.find((p) => p.id === first.id)?.patch;
          if (patch) {
            patches.push({ id: first.id, patch });
            // Las estadísticas son locales a la malla: las comparten todas las piezas que la usan.
            for (const o of rest) patches.push({ id: o.id, patch });
          }
          if (report.after.closed) {
            closed++;
            pieces += objs.length;
          } else failed.push(first.name);
        }
        if (patches.length > 0) {
          commitChange({ added: [], removedIds: [], patches, warnings: [] }, { extra: { meshDiagnosis: null } });
        }
        const total = targets.length;
        const text = failed.length === 0
          ? tr('realesMotor.repairAllDone', { closed, total, pieces })
          : tr('realesMotor.repairAllPartial', { closed, total, pieces, list: failed.slice(0, 3).join(', ') + (failed.length > 3 ? '…' : '') });
        reportEngineWarnings(mergeHoleWarnings(warnings));
        // «Deshacer» solo si hubo un paso: sin parches no se registró nada que deshacer.
        if (patches.length > 0) get().addResultToast(text, failed.length === 0 ? 'success' : 'info');
        else get().addToast(text, failed.length === 0 ? 'success' : 'info');
        return { closed, total, failed };
      });
    },
  };
}
