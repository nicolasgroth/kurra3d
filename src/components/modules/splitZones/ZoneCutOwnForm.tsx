/**
 * @file src/components/modules/splitZones/ZoneCutOwnForm.tsx
 * @description Formulario de «Corte propio» del panel de «Por zonas»: los mismos campos que un corte a mano de Dividir
 * (`SplitManualCut`: eje, posición y dos inclinaciones, en ejes del usuario, con sus rangos) para partir una zona con un
 * plano. «Aplicar corte» manda la edición `cut` a la receta; la frontera resultante usa ese plano exacto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useCallback, useId, useState } from 'react';
import { Scissors } from 'lucide-react';
import { OPERATION_RANGES as OR } from '../../../engine/operationLimits';
import { TILT_TOWARD } from '../../../core/scene/splitManualCutAxes';
import type { AxisName } from '../../../core/scene/displayAxes';
import { t } from '../../../i18n';
import type { ZoneApiEdit } from '../../../store/modules/splitZones/splitZonesPanel';
import type { LanguageCode } from '../../../types/kura';
import { PrecisionNumberInput } from '../../PrecisionNumberInput';

const USER_AXES: AxisName[] = ['x', 'y', 'z'];

export interface ZoneCutOwnFormProps {
  language: LanguageCode;
  zoneId: string;
  zoneName: string;
  /** Valor inicial de la posición por eje: el centro de la zona en ejes del usuario. */
  center: [number, number, number] | null;
  disabled: boolean;
  trackInvalid: (key: string) => (invalid: boolean) => void;
  onApply: (edit: Extract<ZoneApiEdit, { type: 'cut' }>) => void;
  onCancel: () => void;
}

export const ZoneCutOwnForm: React.FC<ZoneCutOwnFormProps> = ({ language, zoneId, zoneName, center, disabled, trackInvalid, onApply, onCancel }) => {
  const uid = useId();
  const [axis, setAxis] = useState<AxisName>('z');
  const [position, setPosition] = useState<number>(center ? Math.round(center[2] * 10) / 10 : 0);
  const [tilt, setTilt] = useState<[number, number]>([0, 0]);
  // Los campos con texto inválido de este formulario: «Aplicar corte» espera a que se corrijan (si no, mandaría el último
  // valor válido, distinto de lo que se ve).
  const [invalidKeys, setInvalidKeys] = useState<ReadonlySet<string>>(() => new Set());
  const track = useCallback((key: string) => (invalid: boolean) => {
    trackInvalid(key)(invalid);
    setInvalidKeys((prev) => {
      if (prev.has(key) === invalid) return prev;
      const next = new Set(prev);
      if (invalid) next.add(key); else next.delete(key);
      return next;
    });
  }, [trackInvalid]);
  const hasInvalid = invalidKeys.size > 0;
  const changeAxis = (next: AxisName) => {
    setAxis(next);
    if (center) setPosition(Math.round(center[USER_AXES.indexOf(next)] * 10) / 10);
  };
  return (
    <fieldset className="kura-split-group kura-zones-cutown" data-testid="zone-cut-own">
      <legend>{t(language, 'zones.cutOwn.legend', { zone: zoneName })}</legend>
      <div className="kura-split-cut-row">
        <label htmlFor={`${uid}-axis`}>{t(language, 'split.manual.axis')}</label>
        <select id={`${uid}-axis`} className="kura-select" value={axis} onChange={(e) => changeAxis(e.target.value as AxisName)}>
          {USER_AXES.map((a) => <option key={a} value={a}>{a.toUpperCase()}</option>)}
        </select>
      </div>
      <div className="kura-split-cut-row">
        <label htmlFor={`${uid}-pos`}>{t(language, 'split.manual.position')}</label>
        <PrecisionNumberInput
          strictRange
          onInvalidChange={track('zones-pos')}
          id={`${uid}-pos`}
          ariaLabel={t(language, 'split.manual.position')}
          title={t(language, 'split.rangeTip', { min: OR.split.manualPositionMm.min, max: OR.split.manualPositionMm.max })}
          min={OR.split.manualPositionMm.min}
          max={OR.split.manualPositionMm.max}
          step={1}
          precision={1}
          value={position}
          onChange={setPosition}
          style={{ width: 96 }}
        />
      </div>
      <div className="kura-split-cut-row">
        {TILT_TOWARD[axis].map((toward, k) => (
          <span key={toward} className="kura-split-cut-tilt">
            <label htmlFor={`${uid}-tilt${k}`}>{t(language, 'split.manual.tilt', { axis: toward.toUpperCase() })}</label>
            <PrecisionNumberInput
              strictRange
              onInvalidChange={track(`zones-tilt${k}`)}
              id={`${uid}-tilt${k}`}
              ariaLabel={t(language, 'split.manual.tilt', { axis: toward.toUpperCase() })}
              title={t(language, 'split.rangeTip', { min: OR.split.manualTiltDeg.min, max: OR.split.manualTiltDeg.max })}
              min={OR.split.manualTiltDeg.min}
              max={OR.split.manualTiltDeg.max}
              step={5}
              precision={1}
              defaultValue={0}
              value={tilt[k]}
              onChange={(v) => setTilt((cur) => (k === 0 ? [v, cur[1]] : [cur[0], v]))}
              style={{ width: 64 }}
            />
          </span>
        ))}
      </div>
      <div className="kura-split-cut-row">
        <button
          type="button"
          className="kura-btn kura-btn-sm kura-btn-primary"
          disabled={disabled || hasInvalid}
          title={hasInvalid ? t(language, 'zones.cutOwn.invalidTip') : undefined}
          onClick={() => onApply({ type: 'cut', zone: zoneId, axis, positionMm: position, tiltDeg: tilt })}
        >
          <Scissors size={13} aria-hidden="true" />
          <span>{t(language, 'zones.cutOwn.apply')}</span>
        </button>
        <button type="button" className="kura-btn kura-btn-sm" onClick={onCancel}>
          {t(language, 'zones.cutOwn.cancel')}
        </button>
      </div>
    </fieldset>
  );
};
