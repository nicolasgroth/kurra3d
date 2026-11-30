/**
 * @file src/components/modules/sectionView/SectionViewPanel.tsx
 * @description Panel básico de la Vista de corte (bajo su botón de la barra de vista): orientación (horizontal,
 * vertical de frente, vertical de lado, inclinado), posición a lo largo del eje con campo en mm (coma decimal según
 * el idioma) y deslizador por todo lo visible, inclinación y giro del plano inclinado, invertir lado, centrar en la
 * selección, rellenar la sección y el resumen de la sección de cada pieza (contornos, área, si cierra, con aviso de
 * malla abierta o de cuerpos solapados). Todo pasa por `applySectionViewPatch`, lo mismo que el comando `set_section_view`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useMemo } from 'react';
import { SECTION_ORIENTATIONS, SECTION_VIEW_RANGES, type SectionOrientation } from '../../../core/bus/sectionViewSchema';
import { t, type TranslationKey } from '../../../i18n';
import { formatLocaleNumber } from '../../../i18n/numberLocale';
import { applySectionViewPatch, centerSectionOnSelection } from '../../../store/modules/sectionView/sectionViewCommands';
import { sectionPositionRange } from '../../../store/modules/sectionView/sectionViewRange';
import { capsAreCurrent, sectionSpecKey, useSectionViewSession } from '../../../store/modules/sectionView/sectionViewSession';
import { useKuraStore } from '../../../store/useKuraStore';
import type { LanguageCode } from '../../../types/kura';
import { tCount } from '../../../utils/plural';
import { PrecisionNumberInput } from '../../PrecisionNumberInput';
import { useEffectiveSectionView } from '../../viewport/useSectionClipPlane';
import './sectionViewPanel.css';

const ORIENTATION_LABEL: Record<SectionOrientation, TranslationKey> = {
  horizontal: 'sectionView.orientation.horizontal',
  front: 'sectionView.orientation.front',
  side: 'sectionView.orientation.side',
  tilted: 'sectionView.orientation.tilted',
};

const AXIS_LABEL: Record<Exclude<SectionOrientation, 'tilted'>, string> = { horizontal: 'Z', front: 'Y', side: 'X' };

const patch = (p: Parameters<typeof applySectionViewPatch>[1]) => applySectionViewPatch(useKuraStore.getState(), p);

/** Posición del plano en el recorrido de lo visible (mismo deslizador en el panel y en la barra de vista). */
export function useSectionPosition() {
  const view = useEffectiveSectionView();
  const objects = useKuraStore((s) => s.objects);
  const printerProfile = useKuraStore((s) => s.printerProfile);
  const range = useMemo(
    () => sectionPositionRange(objects, view.spec, printerProfile),
    [objects, view.spec, printerProfile],
  );
  return { view, range, setPosition: (positionMm: number) => patch({ positionMm }) };
}

const AngleRow: React.FC<{ id: string; label: string; value: number; range: { min: number; max: number }; onChange: (v: number) => void }> = ({
  id, label, value, range, onChange,
}) => (
  <div className="kura-section-row">
    <label className="kura-field-label" htmlFor={id}>{label}</label>
    <PrecisionNumberInput id={id} value={value} min={range.min} max={range.max} step={1} precision={1} suffix="°" unit={null} ariaLabel={label} commitOnBlur onChange={onChange} />
    <input type="range" min={range.min} max={range.max} step={1} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} />
  </div>
);

export const SectionViewPanel: React.FC<{ language: LanguageCode }> = ({ language }) => {
  const { view, range, setPosition } = useSectionPosition();
  const objects = useKuraStore((s) => s.objects);
  const session = useSectionViewSession();
  const orientation = view.spec.orientation;
  const axis = orientation === 'tilted' ? t(language, 'sectionView.axis.normal') : AXIS_LABEL[orientation];
  const positionLabel = t(language, 'sectionView.position', { axis });
  const current = capsAreCurrent(session.caps, sectionSpecKey(view.spec), objects) ? session.caps : null;
  const fmt = (v: number, frac = 1) => formatLocaleNumber(language, v, { maxFrac: frac, minFrac: frac, grouping: true });

  return (
    <div className="kura-viewbar-menu kura-section-panel" role="group" aria-label={t(language, 'sectionView.panel.label')} data-testid="section-view-panel">
      <fieldset className="kura-section-orientation">
        <legend className="kura-field-label">{t(language, 'sectionView.orientation')}</legend>
        {SECTION_ORIENTATIONS.map((o) => (
          <label key={o} className="kura-section-radio">
            <input
              type="radio"
              name="kura-section-orientation"
              value={o}
              checked={session.orientation === o}
              onChange={() => patch({ orientation: o })}
              data-testid={`section-orientation-${o}`}
            />
            {t(language, ORIENTATION_LABEL[o])}
          </label>
        ))}
      </fieldset>
      <div className="kura-section-row">
        <label className="kura-field-label" htmlFor="kura-section-position">{positionLabel}</label>
        <PrecisionNumberInput
          id="kura-section-position"
          value={view.spec.positionMm}
          min={SECTION_VIEW_RANGES.positionMm.min}
          max={SECTION_VIEW_RANGES.positionMm.max}
          step={0.5}
          precision={2}
          suffix="mm"
          unit={null}
          ariaLabel={positionLabel}
          commitOnBlur
          onChange={setPosition}
        />
        <input
          type="range"
          min={range.min}
          max={range.max}
          step={0.5}
          value={Math.min(range.max, Math.max(range.min, view.spec.positionMm))}
          aria-label={positionLabel}
          data-testid="section-position-slider"
          onChange={(e) => setPosition(Number(e.target.value))}
        />
      </div>
      {orientation === 'tilted' && (
        <>
          <AngleRow id="kura-section-tilt" label={t(language, 'sectionView.tilt')} value={session.tiltDeg} range={SECTION_VIEW_RANGES.tiltDeg} onChange={(tiltDeg) => patch({ tiltDeg })} />
          <AngleRow id="kura-section-turn" label={t(language, 'sectionView.turn')} value={session.turnDeg} range={SECTION_VIEW_RANGES.turnDeg} onChange={(turnDeg) => patch({ turnDeg })} />
        </>
      )}
      <div className="kura-section-actions">
        <button
          type="button"
          className={`kura-btn kura-btn-sm${session.flipped ? ' is-active' : ''}`}
          aria-pressed={session.flipped}
          data-testid="section-flip"
          onClick={() => patch({ flipped: !session.flipped })}
        >
          {t(language, 'sectionView.flip')}
        </button>
        <button type="button" className="kura-btn kura-btn-sm" data-testid="section-center" onClick={() => centerSectionOnSelection(useKuraStore.getState())}>
          {t(language, 'sectionView.center')}
        </button>
      </div>
      <label className="kura-section-check">
        <input type="checkbox" checked={session.fill} data-testid="section-fill" onChange={(e) => patch({ fill: e.target.checked })} />
        {t(language, 'sectionView.fill')}
      </label>
      <div className="kura-section-summary" aria-live="polite" data-testid="section-summary">
        <span className="kura-field-label">{t(language, 'sectionView.summary.title')}</span>
        {!current ? (
          <span>{t(language, 'sectionView.computing')}</span>
        ) : current.items.length === 0 ? (
          <span>{t(language, 'sectionView.none')}</span>
        ) : (
          <ul>
            {current.items.map(({ id, name, section }) => (
              <li key={id} data-testid="section-summary-item" data-closed={section.closed ? 'true' : 'false'} data-overlapping={section.overlapping ? 'true' : 'false'}>
                <span className="kura-section-name">{name}</span>
                {': '}
                {tCount(language, { one: 'sectionView.contours.one', other: 'sectionView.contours.other' }, section.contours)}
                {' · '}
                {fmt(section.areaMm2)} mm²
                {' · '}
                {t(language, section.closed ? 'sectionView.closed' : 'sectionView.notClosed')}
                {!section.closed && <p className="kura-section-warning" role="note">{t(language, 'sectionView.openWarning', { name })}</p>}
                {section.overlapping && (
                  <p className="kura-section-warning" role="note" data-testid="section-overlap-warning">{t(language, 'sectionView.overlapWarning', { name })}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
