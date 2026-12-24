/**
 * @file src/store/computeAskApply.ts
 * @description Orden común de las operaciones que a veces no cambian la pieza (suavizar un cubo, dividir algo que ya
 * cabe): primero se calcula y solo si hay un cambio se pregunta por la pérdida de los parámetros; lo calculado se
 * reutiliza al aplicar, así que preguntar no agrega trabajo. Sin nada que preguntar todo corre en un solo bloqueo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ParamsLossRequest } from './parametricLossGuard';
import type { StoreContext } from './storeContext';

export interface ComputeAskApply<R, T> {
  /** Nombre de la operación para el bloqueo y el avance. */
  name: string;
  /** Lo que devuelve si se cancela, se rechaza o falla. */
  fallback: T;
  request: ParamsLossRequest;
  /** Cálculo sin tocar la escena; `null` si no hay con qué seguir (ya se informó). */
  compute: () => Promise<R | null>;
  /** El resultado cambiaría la pieza: solo entonces se pregunta. */
  changes: (result: R) => boolean;
  /** Aplica el resultado, o informa que no había nada que cambiar. */
  apply: (result: R) => Promise<T>;
}

export async function computeAskApply<R, T>(
  { paramsLoss, runExclusive }: Pick<StoreContext, 'paramsLoss' | 'runExclusive'>,
  { name, fallback, request, compute, changes, apply }: ComputeAskApply<R, T>,
): Promise<T> {
  if (!paramsLoss.asks(request)) {
    return runExclusive(name, fallback, async () => {
      const result = await compute();
      return result === null ? fallback : apply(result);
    });
  }
  // El cuadro se abre sin el bloqueo tomado: con él, la barra de avance seguiría corriendo debajo de la pregunta.
  const result = await runExclusive<R | null>(name, null, compute);
  if (result === null) return fallback;
  const asked = changes(result) ? paramsLoss.confirm(request) : null;
  if (asked && !(await asked)) return fallback;
  return runExclusive(name, fallback, () => apply(result));
}
