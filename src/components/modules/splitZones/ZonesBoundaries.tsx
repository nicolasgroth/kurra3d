/**
 * @file src/components/modules/splitZones/ZonesBoundaries.tsx
 * @description Fronteras entre zonas del panel de «Por zonas»: cada una dice con palabras su estado (corte limpio, no
 * es plana, corte sucio o en ciclo) con el porcentaje de limpieza y completitud previstos; el color nunca es lo único
 * que informa el estado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import type { DetectZonesReport } from '../../../core/bus/splitZonesSchema';
import { t } from '../../../i18n';
import type { LanguageCode } from '../../../types/kura';
import { formatNumber } from '../../../utils/plural';
import { BOUNDARY_STATUS_KEYS, zoneDisplayName } from './zoneDisplay';

export const ZonesBoundaries: React.FC<{ language: LanguageCode; report: DetectZonesReport }> = ({ language, report }) => {
  if (report.boundaries.length === 0) return null;
  const nameOf = (id: string) => {
    const zone = report.zones.find((z) => z.id === id);
    return zone ? zoneDisplayName(language, zone) : id;
  };
  const pct = (v: number) => formatNumber(language, Math.round(v * 100), { maximumFractionDigits: 0 });
  return (
    <section className="kura-zones-boundaries" aria-label={t(language, 'zones.boundaries.legend')}>
      <h4 className="kura-section-label">{t(language, 'zones.boundaries.legend')}</h4>
      <ul className="kura-zones-boundary-list">
        {report.boundaries.map((b) => (
          <li
            key={b.zones.join('|')}
            data-status={b.status}
            data-zones={b.zones.join('|')}
            data-plane-source={b.planeSource}
            data-plane-normal-z={Math.abs(b.plane.normal[2]).toFixed(3)}
            data-plane-offset={Math.abs(b.plane.offsetMm).toFixed(2)}
            data-testid="zone-boundary"
          >
            <strong>{t(language, 'zones.boundary.pair', { a: nameOf(b.zones[0]), b: nameOf(b.zones[1]) })}</strong>
            {': '}
            <span className="kura-zones-status">
              {b.status === 'ok' ? <Check size={11} aria-hidden="true" /> : <AlertTriangle size={11} aria-hidden="true" />}
              {' '}{t(language, BOUNDARY_STATUS_KEYS[b.status])}
            </span>
            {b.status !== 'cycle' && (
              <small className="kura-cut-hint"> {t(language, 'zones.boundary.detail', { purity: pct(b.purity), completeness: pct(b.completeness) })}</small>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
