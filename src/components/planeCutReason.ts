/**
 * @file src/components/planeCutReason.ts
 * @description Por qué el Corte por plano no se puede ejecutar con estos conectores, en una frase: el plano queda fuera de
 * la pieza, el valor que pasa su máximo o la comprobación que falló. Función pura; `null` si nada lo impide.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ConnectorLimits, CutConnectorFitParams, CutConnectorSuggestion } from '../engine/cutConnectorSuggest';
import { isEngineError } from '../engine/engineErrors';
import { t } from '../i18n';
import { localizeEngineErrorForUser } from '../store/userEngineMessages';
import type { LanguageCode } from '../types/kura';
import { formatNumber } from '../utils/plural';
import type { ConnectorCheckState } from './useCutConnectorCheck';

/** La comprobación falló porque la malla no es un sólido cerrado: se arregla reparándola. */
export const failedByOpenMesh = (state: ConnectorCheckState): boolean =>
  state.status === 'failed' && isEngineError(state.error) && state.error.code === 'MESH_INVALID';

/**
 * Por qué no se puede cortar. Un máximo solo se nombra si bajar esa medida basta (`limits` trae el de cada una con las otras
 * como están). `repairFailed`: «Reparar malla» ya se probó con esta malla y no la cerró, así que no se vuelve a proponer.
 */
export function planeCutReason(
  language: LanguageCode,
  state: ConnectorCheckState,
  suggestion: CutConnectorSuggestion | null,
  limits: ConnectorLimits,
  values: Pick<CutConnectorFitParams, 'size' | 'depth' | 'count'>,
  repairFailed = false,
): string | null {
  if (state.status === 'failed') {
    const message = localizeEngineErrorForUser(language, state.error);
    if (failedByOpenMesh(state)) return repairFailed ? t(language, 'dialog.cut.check.repairFailed') : message;
    return t(language, 'dialog.cut.check.failed', { message });
  }
  if (state.status !== 'outside' && state.status !== 'tooBig') return null;
  return t(language, 'dialog.cut.blocked', { reason: state.status === 'outside' ? t(language, 'dialog.cut.reason.plane') : tooBigReason() });

  function tooBigReason(): string {
    const max = (n: number) => formatNumber(language, n, { maximumFractionDigits: 1 });
    if (suggestion && !suggestion.feasible) return t(language, 'dialog.cut.reason.none');
    if (limits.size !== null && values.size > limits.size) return t(language, 'dialog.cut.reason.size', { max: `Ø${max(2 * limits.size)}` });
    if (limits.depth !== null && values.depth > limits.depth) return t(language, 'dialog.cut.reason.depth', { max: max(limits.depth) });
    if (limits.count !== null && values.count > limits.count) return t(language, 'dialog.cut.reason.count', { count: values.count, max: limits.count });
    return t(language, 'dialog.cut.reason.fit');
  }
}
