/**
 * @file src/store/unattendedView.ts
 * @description Vista del store para lo que corre sin preguntar por los parámetros: un comando del bus (nadie respondería)
 * o una acción que el usuario ya aceptó. La vista es el mismo store con otra versión de las acciones que preguntan o
 * confirman cambios de geometría; esa versión no pregunta y anota en la propia vista las piezas que perdieron sus
 * parámetros. La marca viaja con la función llamada, no con un indicador global: lo que el usuario haga mientras tanto
 * usa las acciones de siempre, a través de cualquier `await`. Al terminar la vista se cierra: un botón de un aviso
 * nacido en el comando y pulsado después usa las acciones normales.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { EngineWarning } from '../engine/engineErrors';
import { parametersLostWarning, piecesLosingParameters } from '../core/scene/parametersLost';
import { createGeometrySlice } from './slices/geometrySlice';
import { createGroupsSlice } from './slices/groupsSlice';
import { createLayoutGuardSlice } from './slices/layoutGuardSlice';
import { createMenuIdeasSlice } from './slices/menuIdeasSlice';
import { createPaintSlice } from './slices/paintSlice';
import { createParamsLossSlice } from './slices/paramsLossSlice';
import { createPartsSlice } from './slices/partsSlice';
import { createPatternSlice } from './slices/patternSlice';
import { createQuickActionsSlice } from './slices/quickActionsSlice';
import { createRepairSlice } from './slices/repairSlice';
import { createSmoothSlice } from './slices/smoothSlice';
import { createSplitJointsSlice } from './slices/splitJointsSlice';
import type { StoreContext } from './storeContext';
import type { KuraStoreState } from './storeTypes';

export interface UnattendedView {
  /** El estado vigente, con las acciones que no preguntan. */
  get: () => KuraStoreState;
  /** Contexto de esas acciones: lo que confirme por aquí también se anota en `lost`. */
  ctx: StoreContext;
  /** `PARAMETERS_LOST` de lo que corrió por esta vista, y de nada más. */
  lost: EngineWarning[];
}

export type RunUnattended = <T>(run: (view: UnattendedView) => T) => T;

type Actions = Partial<KuraStoreState>;

/** Slices cuyas acciones preguntan (`ctx.paramsLoss`) o dejan piezas sin parámetros. Una operación nueva así va aquí. */
const createGuardedSlices = (ctx: StoreContext): Actions => ({
  ...createGeometrySlice(ctx),
  ...createPaintSlice(ctx),
  ...createPartsSlice(ctx),
  ...createMenuIdeasSlice(ctx),
  ...createGroupsSlice(ctx),
  ...createSplitJointsSlice(ctx),
  ...createPatternSlice(ctx),
  ...createRepairSlice(ctx),
  ...createSmoothSlice(ctx),
  ...createParamsLossSlice(ctx),
});

/** Los envoltorios que van sobre los slices: registrar la acción repetible y rechazar lo que la vista no admite. */
export function wrapActions(ctx: StoreContext, base: Actions): Actions {
  const recorded = { ...base, ...createQuickActionsSlice(ctx, base) };
  return { ...recorded, ...createLayoutGuardSlice(ctx, recorded) };
}

/** `base`: los slices del store sin envolver. `actions`: las acciones con que nació el store (ya envueltas). */
export function createUnattendedRunner(shared: StoreContext, base: Actions, actions: Actions): RunUnattended {
  const openView = () => {
    let open = true;
    let from: KuraStoreState | null = null;
    let seen: KuraStoreState | null = null;
    const lost: EngineWarning[] = [];
    const noteParametersLost: StoreContext['noteParametersLost'] = (change) => {
      const warning = parametersLostWarning(piecesLosingParameters(shared.get().objects, change));
      if (warning) lost.push(warning);
    };
    const get = () => {
      const state = shared.get();
      if (!open) return state;
      if (from !== state || !seen) {
        from = state;
        seen = { ...state, ...overrides(state) };
      }
      return seen;
    };
    const ctx: StoreContext = {
      ...shared,
      get,
      paramsLoss: { confirm: () => null, asks: () => false },
      noteParametersLost,
      commitChange: (change, options) => {
        noteParametersLost(change);
        return shared.commitChange(change, options);
      },
      runUnattended: (run) => run(view),
    };
    const own = wrapActions(ctx, { ...base, ...createGuardedSlices(ctx) }) as Record<string, unknown>;
    const normal = actions as Record<string, unknown>;
    const names = Object.keys(own).filter((name) => typeof own[name] === 'function' && own[name] !== normal[name]);
    // Una acción reemplazada en el store después de crearlo manda sobre la de la vista.
    const overrides = (state: KuraStoreState): Actions => {
      const current = state as unknown as Record<string, unknown>;
      return Object.fromEntries(names.filter((name) => current[name] === normal[name]).map((name) => [name, own[name]]));
    };
    const view: UnattendedView = { get, ctx, lost };
    return { view, close: () => void (open = false) };
  };

  return (run) => {
    const { view, close } = openView();
    let settlesLater = false;
    try {
      const out = run(view);
      if (out instanceof Promise) {
        settlesLater = true;
        return out.finally(close) as typeof out;
      }
      return out;
    } finally {
      if (!settlesLater) close();
    }
  };
}
