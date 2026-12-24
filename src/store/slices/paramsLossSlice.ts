/**
 * @file src/store/slices/paramsLossSlice.ts
 * @description Slice del aviso antes de perder los parámetros: la preferencia de la sesión («no volver a preguntar»,
 * no se guarda) y la pregunta para la interfaz que habla con el bus (Cortar por zonas, Detallar). Las acciones del store
 * preguntan solas (`parametricLossGuard.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ParamsLossSliceState } from '../parametricLossGuard';
import type { StoreContext } from '../storeContext';

export function createParamsLossSlice(ctx: StoreContext): ParamsLossSliceState {
  const piecesOf = (ids: readonly string[]) => ctx.get().objects.filter((o) => ids.includes(o.id));
  return {
    askBeforeParamsLoss: true,
    confirmParamsLoss: async ({ operation, ids, detail }) =>
      (await ctx.paramsLoss.confirm({ operation, pieces: piecesOf(ids), detail })) ?? true,
    asksParamsLoss: ({ operation, ids, detail }) => ctx.paramsLoss.asks({ operation, pieces: piecesOf(ids), detail }),
  };
}
