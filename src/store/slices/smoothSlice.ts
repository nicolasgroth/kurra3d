/**
 * @file src/store/slices/smoothSlice.ts
 * @description Estado y acciones de «Suavizar malla» en la interfaz: vista previa que calcula la tarea
 * `smooth` en el Worker (con progreso por pasada y cancelación) y la muestra como fantasma sin tocar la
 * escena ni el historial, y «Aplicar», que reutiliza el resultado ya calculado si los parámetros y la malla
 * coinciden (si no, calcula) y lo compromete en un solo paso de deshacer. El resultado pesado (el
 * `SceneChange`) vive en una variable del slice, no en el estado reactivo; el estado guarda solo el informe.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { CommandError } from '../../core/bus/commandErrors';
import { isEngineCancelled, type EngineCancelMode } from '../../core/operations/engineClient';
import { SMOOTH_BLOCK_VOLUME_PCT, smoothVolumeBlocked } from '../../core/operations/smoothOperations';
import type { SceneChange } from '../../core/operations';
import { isEngineError, type EngineWarning } from '../../engine/engineErrors';
import type { SmoothReport } from '../../engine/smooth';
import { formatLocaleNumber } from '../../i18n/numberLocale';
import type { MeshData } from '../../types/kura';
import { computeAskApply } from '../computeAskApply';
import { sharedSliceState } from '../sharedSliceState';
import type { StoreContext } from '../storeContext';
import { smoothSignature, smoothTaskOptions, type SmoothParams } from '../smoothParams';
import type { KuraStoreState } from '../storeTypes';
import { localizeEngineErrorForUser } from '../userEngineMessages';
import { ghostsFromChange, EMPTY_PREVIEW } from './previewSlice';

export const SMOOTH_PREVIEW_KEY = 'smooth';

export type SmoothSessionStatus = 'computing' | 'ready' | 'applied' | 'error';

/** Lo que el panel necesita saber de la última vista previa o aplicación. */
export interface SmoothSession {
  objectId: string;
  status: SmoothSessionStatus;
  /** Fase del Worker (`smooth:3/10`, `smooth:check`) mientras calcula. */
  phase: string | null;
  /** Firma de los parámetros con que se calculó. */
  signature: string;
  params: SmoothParams;
  report: SmoothReport | null;
  warnings: EngineWarning[];
  /** Mensaje claro (localizado) cuando `status` es `error`. */
  error: string | null;
  errorCode: string | null;
  /** «Ocultar la vista previa»: oculta el fantasma para ver solo la pieza. */
  comparing: boolean;
  /** No se aplicó porque el volumen cambiaba más que `SMOOTH_BLOCK_VOLUME_PCT` (se puede aplicar de todos modos). */
  volumeBlocked?: boolean;
  /** Largo del historial justo después de aplicar: si baja de ahí (Ctrl+Z), el resultado «aplicado» ya no es cierto. */
  appliedDepth?: number;
}

export interface SmoothSliceState {
  smoothSession: SmoothSession | null;
  /** Calcula (o reutiliza) la vista previa; no toca la escena ni el historial. */
  previewSmooth: (id: string, params: SmoothParams) => Promise<boolean>;
  /** Cancela el cálculo de la vista previa en curso. */
  cancelSmoothPreview: () => void;
  /** Descarta la vista previa y su resultado guardado. */
  clearSmoothPreview: () => void;
  setSmoothComparing: (comparing: boolean) => void;
  /** Aplica con un paso de deshacer (usa la vista previa si coincide). */
  applySmooth: (id: string, params: SmoothParams, hooks?: SmoothApplyHooks) => Promise<boolean>;
}

/** Para el Command Bus: recibe el informe (también sin cambios) y deja subir los errores del motor tipados. */
export interface SmoothApplyHooks {
  onResult?: (report: SmoothReport, warnings: readonly EngineWarning[], applied: boolean, volumeBlocked?: boolean) => void;
  /** Aplica aunque el volumen cambie más que `SMOOTH_BLOCK_VOLUME_PCT` («Aplicar de todos modos»). */
  allowVolumeChange?: boolean;
  /** true: un error del motor se relanza (lo registra el ejecutor) en vez de quedar junto a los controles. */
  rethrowEngineErrors?: boolean;
}

interface SmoothResult {
  change: SceneChange;
  report: SmoothReport;
}

interface Cached extends SmoothResult {
  objectId: string;
  signature: string;
  mesh: MeshData;
  scale: number[];
}

/** Lo que se recuerda entre llamadas: turno del cálculo, última vista previa y trabajo en curso. */
interface SmoothMemo {
  generation: number;
  cached: Cached | null;
  activeJob: { cancel: (mode?: EngineCancelMode) => void } | null;
}

export function createSmoothSlice(ctx: StoreContext): SmoothSliceState {
  const { set, get, tr, runEngine, startEngineJob, assertCurrent, commitChange, reportEngineWarnings } = ctx;
  const memo = sharedSliceState(ctx.runtime, 'smooth', (): SmoothMemo => ({ generation: 0, cached: null, activeJob: null }));

  const editable = (id: string) => {
    const obj = get().objects.find((o) => o.id === id);
    return obj && !obj.locked ? obj : null;
  };
  const patchSession = (p: Partial<SmoothSession>) => {
    const cur = get().smoothSession;
    if (cur) set({ smoothSession: { ...cur, ...p } });
  };
  const showGhost = (change: SceneChange, comparing: boolean) => {
    const ghosts = comparing ? [] : ghostsFromChange(change, get().objects);
    set({ operationPreview: { key: SMOOTH_PREVIEW_KEY, status: 'ready', ghosts, guides: [] } });
  };
  const dropPreview = () => {
    if (get().operationPreview.key === SMOOTH_PREVIEW_KEY) set({ operationPreview: EMPTY_PREVIEW });
  };
  const messageOf = (err: unknown, params: SmoothParams): { text: string; code: string | null } => {
    if (isEngineError(err)) {
      const code = err.code;
      return { text: code === 'SMOOTH_DAMAGE' ? tr(params.keepSharpEdges ? 'smooth.error.damageEdgesOn' : 'smooth.error.damage') : localizeEngineErrorForUser(get().language, err), code };
    }
    if (err instanceof CommandError) return { text: tr(err.key, err.params), code: err.code };
    return { text: err instanceof Error ? err.message : String(err), code: null };
  };
  const cacheFor = (id: string, signature: string): Cached | null => {
    const obj = get().objects.find((o) => o.id === id);
    // La escala cuenta: el informe (volumen) y el ángulo de arista viva se miden en mundo.
    const sameScale = memo.cached && obj && memo.cached.scale.every((s, k) => s === obj.scale[k]);
    return memo.cached && obj && sameScale && memo.cached.objectId === id && memo.cached.signature === signature && memo.cached.mesh === obj.mesh ? memo.cached : null;
  };

  return {
    smoothSession: null,

    previewSmooth: async (id, params) => {
      const obj = editable(id);
      if (!obj || get().busyOperation) return false;
      const signature = smoothSignature(params);
      const hit = cacheFor(id, signature);
      if (hit) {
        // Nada cambió: no se recalcula, solo se vuelve a mostrar.
        set({
          smoothSession: { objectId: id, status: 'ready', phase: null, signature, params, report: hit.report, warnings: hit.change.warnings, error: null, errorCode: null, comparing: false },
        });
        showGhost(hit.change, false);
        return true;
      }
      // Reemplazo por parámetros nuevos: suave (el Worker sigue vivo).
      memo.activeJob?.cancel('soft');
      const gen = ++memo.generation;
      memo.cached = null;
      set({
        smoothSession: { objectId: id, status: 'computing', phase: null, signature, params, report: null, warnings: [], error: null, errorCode: null, comparing: false },
        operationPreview: { ...(get().operationPreview.key === SMOOTH_PREVIEW_KEY ? get().operationPreview : EMPTY_PREVIEW), key: SMOOTH_PREVIEW_KEY, status: 'pending' },
      });
      try {
        await get().initEngine();
        // Limpiada o reemplazada mientras se esperaba al motor: no se arranca un cálculo que nadie espera.
        if (gen !== memo.generation) return false;
        const job = startEngineJob('smooth', { obj, options: smoothTaskOptions(params, obj.mesh) }, (phase) => {
          if (gen === memo.generation) patchSession({ phase });
        });
        memo.activeJob = job;
        const { report, change } = await job.promise;
        if (gen !== memo.generation) return false;
        memo.activeJob = null;
        memo.cached = { objectId: id, signature, mesh: obj.mesh, scale: [...obj.scale], change, report };
        patchSession({ status: 'ready', phase: null, report, warnings: change.warnings });
        showGhost(change, false);
        return true;
      } catch (err) {
        if (gen !== memo.generation) return false;
        memo.activeJob = null;
        dropPreview();
        if (isEngineCancelled(err)) {
          set({ smoothSession: null });
          return false;
        }
        const { text, code } = messageOf(err, params);
        patchSession({ status: 'error', phase: null, error: text, errorCode: code });
        return false;
      }
    },

    cancelSmoothPreview: () => {
      const session = get().smoothSession;
      if (!session || session.status !== 'computing') return;
      memo.generation++;
      memo.activeJob?.cancel('hard');
      memo.activeJob = null;
      dropPreview();
      set({ smoothSession: null });
    },

    clearSmoothPreview: () => {
      memo.generation++;
      // Desmontaje o cambio de parámetros/malla: suave.
      memo.activeJob?.cancel('soft');
      memo.activeJob = null;
      memo.cached = null;
      dropPreview();
      if (get().smoothSession) set({ smoothSession: null });
    },

    setSmoothComparing: (comparing) => {
      const session = get().smoothSession;
      if (!session || session.status !== 'ready') return;
      patchSession({ comparing });
      const hit = cacheFor(session.objectId, session.signature);
      if (hit) showGhost(hit.change, comparing);
    },

    applySmooth: async (id, params, hooks) => {
      const obj = editable(id);
      if (!obj) return false;
      const signature = smoothSignature(params);
      const compute = async (): Promise<SmoothResult | null> => {
        const hit = cacheFor(id, signature);
        // La vista previa que se estuviera calculando ya no sirve: se descarta en suave (no quedan dos cálculos).
        if (memo.activeJob) {
          memo.generation++;
          memo.activeJob.cancel('soft');
          memo.activeJob = null;
        }
        try {
          if (hit) return { report: hit.report, change: hit.change };
          await get().initEngine();
          const { report, change } = await runEngine('smooth', { obj, options: smoothTaskOptions(params, obj.mesh) });
          // Se guarda como si fuera la vista previa: decir que no a la pregunta y volver a aplicar no recalcula.
          memo.cached = { objectId: id, signature, mesh: obj.mesh, scale: [...obj.scale], change, report };
          return memo.cached;
        } catch (err) {
          // Cancelado: lo informa el ejecutor. Un error del motor se muestra junto a los controles, sin tocar la escena.
          // Una zona por color sin color pintado (`invalid-params`) se trata igual.
          if (!(isEngineError(err) || err instanceof CommandError) || hooks?.rethrowEngineErrors) throw err;
          const { text, code } = messageOf(err, params);
          dropPreview();
          set({
            smoothSession: { objectId: id, status: 'error', phase: null, signature, params, report: null, warnings: [], error: text, errorCode: code, comparing: false },
          });
          return null;
        }
      };
      const blocked = ({ report, change }: SmoothResult) => change.patches.length > 0 && smoothVolumeBlocked(report, hooks?.allowVolumeChange);
      const apply = async (result: SmoothResult): Promise<boolean> => {
        assertCurrent([obj]);
        const { report, change } = result;
        // Cambio de volumen sobre el tope: no se aplica en silencio. La vista previa queda (y en caché, para «Aplicar
        // de todos modos» sin recalcular) y el panel dice por qué y sugiere refinar la malla.
        if (blocked(result)) {
          hooks?.onResult?.(report, change.warnings, false, true);
          set({
            smoothSession: { objectId: id, status: 'ready', phase: null, signature, params, report, warnings: change.warnings, error: null, errorCode: null, comparing: false, volumeBlocked: true },
          });
          get().addToast(tr('smooth.blocked.toast', { pct: formatLocaleNumber(get().language, Math.abs(report.volumeChangePct), { maxFrac: 1 }), limit: SMOOTH_BLOCK_VOLUME_PCT }), 'info');
          return false;
        }
        memo.generation++;
        memo.cached = null;
        dropPreview();
        hooks?.onResult?.(report, change.warnings, change.patches.length > 0);
        if (change.patches.length === 0) {
          set({ smoothSession: null });
          reportEngineWarnings(change.warnings);
          return false;
        }
        commitChange(change);
        set({
          smoothSession: { objectId: id, status: 'applied', phase: null, signature, params, report, warnings: change.warnings, error: null, errorCode: null, comparing: false, appliedDepth: get().past.length },
        });
        get().addResultToast(tr('smooth.toast.done', { pct: formatLocaleNumber(get().language, Math.abs(report.volumeChangePct), { maxFrac: 1 }) }));
        reportEngineWarnings(change.warnings);
        return true;
      };
      // Una pieza sin nada que suavizar, o que no se va a aplicar por el tope de volumen, no pierde nada: no se pregunta.
      return computeAskApply(ctx, {
        name: 'smooth',
        fallback: false,
        request: { operation: 'rediseno.action.smooth', pieces: [obj] },
        compute,
        changes: (result) => result.change.patches.length > 0 && !blocked(result),
        apply,
      });
    },
  };
}

/** Descarta la vista previa de Suavizar si la selección cambia (el fantasma ya lo limpia `previewSlice`). */
export function clearSmoothOnSelectionChange(store: {
  subscribe: (listener: (state: KuraStoreState, prev: KuraStoreState) => void) => () => void;
}): () => void {
  return store.subscribe((state, prev) => {
    if (state.selectedIds !== prev.selectedIds && state.smoothSession && state.smoothSession.status !== 'applied') state.clearSmoothPreview();
    // Tras Ctrl+Z del suavizado, el panel no sigue diciendo «Suavizado aplicado».
    const applied = state.smoothSession;
    if (state.past !== prev.past && applied?.status === 'applied' && applied.appliedDepth !== undefined && state.past.length < applied.appliedDepth) state.clearSmoothPreview();
  });
}
