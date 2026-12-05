/**
 * @file src/components/modules/splitZones/ZonesList.tsx
 * @description Lista de zonas del panel de «Por zonas»: por zona, una casilla para marcarla, su color, su nombre
 * editable (al salir del campo o con Intro se guarda como edición `rename`), su tamaño y si cabe en la cama, escrito
 * («Cabe» / «No cabe»), con «Volver a dividir» en la que no cabe. El color es solo una referencia al visor: todo estado
 * va también en texto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Scissors } from 'lucide-react';
import type { DetectZonesReport } from '../../../core/bus/splitZonesSchema';
import { OPERATION_RANGES } from '../../../engine/operationLimits';
import { t } from '../../../i18n';
import type { LanguageCode } from '../../../types/kura';
import { formatNumber } from '../../../utils/plural';
import { zoneDisplayName } from './zoneDisplay';

type ReportZone = DetectZonesReport['zones'][number];

const NameField: React.FC<{ language: LanguageCode; zone: ReportZone; disabled: boolean; onRename: (name: string) => void }> = ({ language, zone, disabled, onRename }) => {
  const shown = zoneDisplayName(language, zone);
  const [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);
  const commit = () => {
    const name = draft.trim();
    if (name === shown) return;
    if (name.length === 0) setDraft(shown);
    else onRename(name);
  };
  return (
    <input
      type="text"
      className="kura-input kura-zones-name"
      aria-label={t(language, 'zones.list.name', { id: zone.id })}
      value={draft}
      maxLength={OPERATION_RANGES.zones.nameLength.max}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        else if (e.key === 'Escape') setDraft(shown);
      }}
    />
  );
};

export interface ZonesListProps {
  language: LanguageCode;
  zones: DetectZonesReport['zones'];
  marked: readonly string[];
  disabled: boolean;
  onToggle: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onRedivide: (id: string) => void;
}

export const ZonesList: React.FC<ZonesListProps> = ({ language, zones, marked, disabled, onToggle, onRename, onRedivide }) => {
  const fmt = (n: number) => formatNumber(language, n, { maximumFractionDigits: 1 });
  return (
    <ul className="kura-zones-list" aria-label={t(language, 'zones.list.legend')}>
      {zones.map((z) => {
        const name = zoneDisplayName(language, z);
        return (
          <li key={z.id} className="kura-zones-row" data-zone-id={z.id} data-fits={z.fits === null ? 'unknown' : String(z.fits)}>
            <input
              type="checkbox"
              checked={marked.includes(z.id)}
              disabled={disabled}
              aria-label={t(language, 'zones.list.mark', { name })}
              title={t(language, 'zones.list.mark', { name })}
              onChange={() => onToggle(z.id)}
            />
            <span
              className="kura-zones-swatch"
              style={{ background: z.color }}
              role="img"
              aria-label={t(language, 'zones.list.color', { color: z.color })}
              title={z.color}
            />
            <NameField language={language} zone={z} disabled={disabled} onRename={(n) => onRename(z.id, n)} />
            <small className="kura-cut-hint kura-zones-size">
              {t(language, 'zones.list.size', { x: fmt(z.sizeMm[0]), y: fmt(z.sizeMm[1]), z: fmt(z.sizeMm[2]), pct: fmt(z.areaPct) })}
            </small>
            <span className="kura-split-badge kura-zones-fit" data-testid={`zone-fit-${z.id}`}>
              {z.fits === false ? <AlertTriangle size={11} aria-hidden="true" /> : z.fits === true ? <Check size={11} aria-hidden="true" /> : null}
              {' '}{t(language, z.fits === false ? 'zones.noFit' : z.fits === true ? 'zones.fits' : 'zones.fitsUnknown')}
            </span>
            {z.fits === false && (
              <button
                type="button"
                className="kura-btn kura-btn-sm"
                disabled={disabled}
                title={t(language, 'zones.redivideTip')}
                aria-label={`${t(language, 'zones.redivide')}: ${name}`}
                onClick={() => onRedivide(z.id)}
              >
                <Scissors size={13} aria-hidden="true" />
                <span>{t(language, 'zones.redivide')}</span>
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
};
