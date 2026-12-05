/**
 * @file src/components/split/SplitGridControls.tsx
 * @description Lo que del panel «Dividir para imprimir» solo sirve a la rejilla automática (y a los cortes a mano): los
 * ejes permitidos, el editor de cortes a mano, el interruptor de la vista de cortes, los planos con su ajuste fino y el
 * resumen del plan. El panel anfitrión elige en un solo lugar entre esto y el editor de una forma propia («Por zonas»).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { t } from '../../i18n';
import type { BedSplitPlan, SplitAxis, SplitConnectorOptions } from '../../engine';
import type { SplitPlanSummary } from '../../core/scene/splitPlanSummary';
import { userAxisLabel } from '../../core/scene/displayAxes';
import type { LanguageCode } from '../../types/kura';
import { PrecisionNumberInput } from '../PrecisionNumberInput';
import type { useInvalidFields } from '../useInvalidFields';
import { planeKey } from './splitPlaneDrag';
import { SplitCutsViewToggle } from './SplitCutsViewToggle';
import { SplitLabelsToggle } from './SplitLabelsToggle';
import { SplitManualCutsEditor } from './SplitManualCutsEditor';
import { SplitPlanSummaryView } from './SplitPlanSummaryView';
import { SplitSection } from './SplitSection';
import type { useSplitManualCuts } from './useSplitManualCuts';

const AXES: SplitAxis[] = ['x', 'y', 'z'];
/** Orden en que se muestran los ejes: el del usuario (X, Y = fondo, Z = altura), que en el motor es x, z, y. */
const AXES_USER_ORDER: SplitAxis[] = ['x', 'z', 'y'];

type InvalidFields = ReturnType<typeof useInvalidFields>;
type ManualCuts = ReturnType<typeof useSplitManualCuts>;

export interface SplitGridControlsProps {
  language: LanguageCode;
  uid: string;
  axes: Record<SplitAxis, boolean>;
  setAxes: React.Dispatch<React.SetStateAction<Record<SplitAxis, boolean>>>;
  allowRotation: boolean;
  setAllowRotation: (v: boolean) => void;
  allowDiagonal: boolean;
  setAllowDiagonal: (v: boolean) => void;
  manualCutsOn: boolean;
  manual: ManualCuts;
  plan: BedSplitPlan | null;
  activePlane: string | null;
  setActivePlane: (key: string | null) => void;
  invalid: InvalidFields;
}

/** Ejes, rotación, diagonales, marcas, cortes a mano y vista de cortes (dentro de «Cama y cortes»). */
export const SplitGridControls: React.FC<SplitGridControlsProps> = ({
  language, uid, axes, setAxes, allowRotation, setAllowRotation, allowDiagonal, setAllowDiagonal, manualCutsOn, manual, plan, activePlane, setActivePlane, invalid,
}) => (
  <>
      <fieldset className="kura-split-group">
        <legend>{t(language, 'split.axes')}</legend>
        <div className="kura-split-checks">
          {AXES_USER_ORDER.map((a) => (
            <label key={a} className="kura-split-check" title={t(language, 'split.axisTip', { axis: userAxisLabel(a) })}>
              <input type="checkbox" checked={axes[a]} onChange={(e) => setAxes((s) => ({ ...s, [a]: e.target.checked }))} />
              <span>{userAxisLabel(a)}</span>
            </label>
          ))}
        </div>
        <label className="kura-split-check" title={t(language, 'split.allowRotationTip')}>
          <input type="checkbox" checked={allowRotation} onChange={(e) => setAllowRotation(e.target.checked)} />
          <span>{t(language, 'split.allowRotation')}</span>
        </label>
        <label className="kura-split-check" title={t(language, 'split.allowDiagonalTip')}>
          <input type="checkbox" checked={allowDiagonal} onChange={(e) => setAllowDiagonal(e.target.checked)} />
          <span>{t(language, 'split.allowDiagonal')}</span>
        </label>
        <SplitLabelsToggle />
      </fieldset>
      {manualCutsOn && (
        <SplitManualCutsEditor
          language={language} uid={uid} mode={manual.mode} onModeChange={manual.setMode} cuts={manual.cuts} onCutsChange={manual.setCuts}
          box={manual.box} plan={plan} activePlane={activePlane} onActivePlane={setActivePlane} onInvalidChange={invalid.track('f3')}
        />
      )}
      <SplitCutsViewToggle language={language} />
  </>
);

export interface SplitGridDetailsProps {
  language: LanguageCode;
  uid: string;
  manual: ManualCuts;
  plan: BedSplitPlan | null;
  summary: SplitPlanSummary | null;
  pending: boolean;
  checking: boolean;
  connector: SplitConnectorOptions | null;
  isConnector: boolean;
  kind: string;
  setKind: (kind: 'lap') => void;
  activePlane: string | null;
  setActivePlane: (key: string | null) => void;
  invalid: InvalidFields;
  movePlane: (axis: SplitAxis, index: number, position: number) => void;
  hasOverrides: boolean;
  resetOverrides: () => void;
  sizeAuto: boolean;
  setSizeAuto: (v: boolean) => void;
  reinforce: boolean;
  setReinforce: (v: boolean) => void;
  size: number;
}

/** Planos con su ajuste fino y resumen del plan (al final del panel). */
export const SplitGridDetails: React.FC<SplitGridDetailsProps> = ({
  language, uid, manual, plan, summary, pending, checking, connector, isConnector, kind, setKind, activePlane, setActivePlane, invalid, movePlane, hasOverrides,
  resetOverrides, sizeAuto, setSizeAuto, reinforce, setReinforce, size,
}) => (
  <>
      <SplitSection title={t(language, 'split.section.advanced')} hint={t(language, 'split.section.advancedHint')}>
        {manual.mode === 'manual' ? (
          <small className="kura-cut-hint">{t(language, 'split.mode.manualTip')}</small>
        ) : plan && plan.planes.length > 0 ? (
          <>
            <small className="kura-cut-hint">{t(language, 'split.planesHint')}</small>
            <ul className="kura-split-planes" aria-busy={pending}>
              {[...plan.planes].sort((p, q) => AXES_USER_ORDER.indexOf(p.axis) - AXES_USER_ORDER.indexOf(q.axis) || p.index - q.index).map((p) => {
                const key = planeKey(p.axis, p.index);
                const a = AXES.indexOf(p.axis);
                const name = t(language, 'split.planeName', { axis: userAxisLabel(p.axis), n: p.index + 1 });
                const noJoint = Boolean(connector) && !p.admitsConnectors;
                return (
                  <li key={key} className={activePlane === key ? 'is-active' : undefined} data-no-joint={noJoint || undefined}>
                    <label htmlFor={`${uid}-plane-${key}`}>{name}</label>
                    <PrecisionNumberInput
                      strictRange
                      onInvalidChange={invalid.track('f2')}
                      id={`${uid}-plane-${key}`}
                      ariaLabel={`${name} (mm)`}
                      title={t(language, 'split.planeTip')}
                      min={plan.bounds.min[a]}
                      max={plan.bounds.max[a]}
                      step={1}
                      precision={1}
                      value={p.position}
                      onChange={(v) => movePlane(p.axis, p.index, v)}
                      style={{ width: 96 }}
                    />
                    <button
                      type="button"
                      className={`kura-btn kura-btn-sm kura-split-plane-pick${activePlane === key ? ' is-active' : ''}`}
                      aria-pressed={activePlane === key}
                      aria-label={t(language, 'split.planePickLabel', { axis: userAxisLabel(p.axis), n: p.index + 1 })}
                      data-split-pick={key}
                      title={t(language, 'split.planePickTip', { axis: userAxisLabel(p.axis), n: p.index + 1 })}
                      onClick={() => setActivePlane(activePlane === key ? null : key)}
                    >
                      {t(language, 'split.planePick')}
                    </button>
                    {noJoint && (
                      <span className="kura-split-badge" title={t(language, 'split.noJointTip')}>
                        <AlertTriangle size={11} aria-hidden="true" /> {t(language, 'split.noJoint')}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="kura-btn kura-btn-sm"
              disabled={!hasOverrides}
              title={t(language, 'split.resetPlanesTip')}
              onClick={resetOverrides}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>{t(language, 'split.resetPlanes')}</span>
            </button>
          </>
        ) : (
          <small className="kura-cut-hint">{t(language, pending ? 'split.calculating' : plan?.fitsWithoutCuts ? 'split.reason.fits' : 'split.planesNone')}</small>
        )}
      </SplitSection>

      <SplitPlanSummaryView
        summary={summary}
        plan={plan}
        pending={pending}
        checking={checking}
        onLowerMinWall={isConnector ? () => document.getElementById(`${uid}-minwall`)?.focus() : undefined}
        onUseLap={kind !== 'lap' ? () => setKind('lap') : undefined}
        firmness={{
          sizeAuto,
          reinforce,
          manualDiameterMm: 2 * size,
          onEnableSizeAuto: () => setSizeAuto(true),
          onEnableReinforce: () => setReinforce(true),
        }}
      />
  </>
);
