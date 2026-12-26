/**
 * @file src/core/scene/screwFitText.ts
 * @description Texto del resultado de la comprobación de enroscado en el idioma pedido: «Enrosca: holgura mínima X mm»,
 * holgura insuficiente o interferencia con su volumen. Lo usan el asistente (antes y después de crear), el diálogo de
 * roscas emparejadas y la respuesta de `check_screw_fit` (bus y MCP), que además dice qué se comprobó.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t } from '../../i18n';
import { formatLocaleNumber } from '../../i18n/numberLocale';
import type { EngineWarning } from '../../engine/engineErrors';
import type { ScrewFitStatus, ScrewFitUnchecked } from '../../engine/screwFit';
import type { ScrewFitChecked } from '../operations/screwContainerOperations';
import type { LanguageCode } from '../../types/kura';

export interface ScrewFitSummary {
  readonly status: ScrewFitStatus;
  /** Por qué quedó sin comprobar. */
  readonly reason?: ScrewFitUnchecked;
  readonly minClearanceMm: number;
  readonly maxInterferenceMm3: number;
  /** `press`: acople a presión («Encaja…» en vez de «Enrosca…»). */
  readonly joint?: 'thread' | 'press';
  /** Entre dos objetos de la escena, qué se comprobó. */
  readonly checked?: ScrewFitChecked;
}

/** El resultado y, si salió de las medidas y no de las piezas donde están, que fue así. */
export function screwFitText(fit: ScrewFitSummary, lang: LanguageCode): string {
  const result = resultText(fit, lang);
  return fit.checked === 'threads' && fit.status !== 'swapped' ? `${result} ${t(lang, 'screwFit.byMeasures')}` : result;
}

/** Aviso único de una pareja creada que no agarra (`warning`: el `THREAD_LOW_GRIP` de su hembra). */
export function loosePairText(name: string, { params }: EngineWarning, lang: LanguageCode): string {
  const mm = (value: unknown) => formatLocaleNumber(lang, Number(value), { maxFrac: 2 });
  return t(lang, params.reason === 'pierced' ? 'toast.pairPierced' : 'toast.pairLoose', { name, clearanceMm: mm(params.clearanceMm), maxClearanceMm: mm(params.maxClearanceMm) });
}

function resultText(fit: ScrewFitSummary, lang: LanguageCode): string {
  const press = fit.joint === 'press';
  if (fit.status === 'interference') {
    const key = fit.checked === 'pieces' ? 'screwFit.interferencePieces' : 'screwFit.interference';
    return t(lang, press ? 'pressFit.interference' : key, { mm3: formatLocaleNumber(lang, fit.maxInterferenceMm3, { maxFrac: fit.maxInterferenceMm3 < 10 ? 2 : 0 }) });
  }
  if (fit.status === 'unchecked') return t(lang, `screwFit.unchecked.${fit.reason ?? 'apart'}`);
  if (fit.status === 'swapped' || fit.status === 'mismatch') return t(lang, `screwFit.${fit.status}`);
  if (fit.status === 'loose') return t(lang, fit.checked === 'pieces' ? 'screwFit.loosePieces' : 'screwFit.loose');
  const mm = formatLocaleNumber(lang, fit.minClearanceMm, { maxFrac: 2, minFrac: 2 });
  if (press) return t(lang, fit.status === 'ok' ? 'pressFit.ok' : 'pressFit.tight', { mm });
  if (fit.status === 'ok') return t(lang, fit.checked === 'threads' ? 'screwFit.okThreads' : 'screwFit.ok', { mm });
  return t(lang, 'screwFit.tight', { mm });
}
