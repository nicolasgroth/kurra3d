/**
 * @file src/components/modules/detail/DetailReportView.tsx
 * @description Informe de «Detallar» en texto: triángulos antes y después, desvío medido, volumen, medidas por eje,
 * aristas y regiones protegidas, qué pasó con la malla (cálculo de prueba, aplicado o sin cambio) y los avisos del motor
 * (`DETAIL_NO_CHANGE`, `DETAIL_BUDGET_REACHED`, `DETAIL_REGION_PROTECTED`, `DETAIL_VOLUME_CHANGED`, ...), cada uno con
 * icono y texto: nunca solo color.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { DetailMeshResponse } from '../../../core/bus/detailSchema';
import { localizeEngineWarning } from '../../../engine/engineErrors';
import type { EngineWarning } from '../../../engine/engineErrors';
import { t } from '../../../i18n';
import { formatLocaleNumber } from '../../../i18n/numberLocale';
import type { LanguageCode, Vec3 } from '../../../types/kura';

interface Props {
  language: LanguageCode;
  response: DetailMeshResponse;
}

const num = (language: LanguageCode, n: number, digits = 2) => formatLocaleNumber(language, n, { maxFrac: digits });
/** Las medidas de la respuesta ya vienen en los ejes del usuario (`detailResponse` las pasa por `toUserSize`): aquí solo se formatean. */
const size = (language: LanguageCode, v: Vec3) => v.map((n) => num(language, n)).join(' × ');

export const DetailReportView: React.FC<Props> = ({ language, response: r }) => {
  const status = r.dryRun
    ? t(language, r.applied ? 'detail.ui.report.wouldApply' : 'detail.ui.report.wouldNotApply')
    : t(language, r.applied ? 'detail.ui.report.applied' : 'detail.ui.report.notApplied');
  return (
    <section className="kura-detail-report" aria-label={t(language, 'detail.ui.report')} data-testid="detail-report">
      <h4 className="kura-detail-report-title">{t(language, 'detail.ui.report')}</h4>
      {r.dryRun && <p className="kura-detail-hint" data-testid="detail-report-preview">{t(language, 'detail.ui.report.preview')}</p>}
      <p className="kura-detail-status" role="status" data-testid="detail-report-status">
        {r.applied ? <CheckCircle2 size={14} aria-hidden="true" /> : <Info size={14} aria-hidden="true" />}
        <span>{status}</span>
      </p>
      <ul className="kura-detail-facts">
        <li data-testid="detail-report-triangles">
          {t(language, 'detail.ui.report.triangles', { before: formatLocaleNumber(language, r.trianglesBefore), after: formatLocaleNumber(language, r.trianglesAfter) })}
        </li>
        <li data-testid="detail-report-deviation">{t(language, 'detail.ui.report.deviation', { mm: num(language, r.maxDeviationMm, 3) })}</li>
        <li data-testid="detail-report-volume">
          {t(language, 'detail.ui.report.volume', {
            before: formatLocaleNumber(language, Math.round(r.volumeBeforeMm3)),
            after: formatLocaleNumber(language, Math.round(r.volumeAfterMm3)),
            pct: num(language, r.volumeChangePct),
          })}
        </li>
        <li data-testid="detail-report-size">
          {t(language, 'detail.ui.report.size', { before: size(language, r.sizeBeforeMm), after: size(language, r.sizeAfterMm) })}
        </li>
        <li data-testid="detail-report-edges">
          {t(language, 'detail.ui.report.edges', { edges: formatLocaleNumber(language, r.protectedEdges), regionEdges: formatLocaleNumber(language, r.regionProtectedEdges) })}
        </li>
        <li data-testid="detail-report-regions">
          {t(language, 'detail.ui.report.regions', { regions: formatLocaleNumber(language, r.protectedRegions), triangles: formatLocaleNumber(language, r.protectedTriangles) })}
        </li>
      </ul>
      {r.warnings.length > 0 && (
        <div className="kura-detail-warnings" data-testid="detail-warnings">
          <h5 className="kura-detail-warnings-title">{t(language, 'detail.ui.warnings')}</h5>
          <ul>
            {r.warnings.map((w, i) => (
              <li key={`${w.code}-${i}`} className="kura-detail-warning" data-testid={`detail-warning-${w.code}`}>
                <AlertTriangle size={13} aria-hidden="true" />
                <span>{localizeEngineWarning(language, { code: w.code, params: w.params } as EngineWarning)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
