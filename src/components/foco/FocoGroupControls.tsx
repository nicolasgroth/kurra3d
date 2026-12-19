/**
 * @file src/components/foco/FocoGroupControls.tsx
 * @description Borradores del conjunto en Foco. El visor y el historial solo cambian al aplicar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useRef, useState } from 'react';
import { Check, ChevronsUpDown, Minus, Move3d, Plus, Rotate3d, Scaling } from 'lucide-react';
import { t } from '../../i18n';
import { formatLocaleNumber } from '../../i18n/numberLocale';
import { useFocoLayout } from '../../store/focoLayout';
import { useKuraStore } from '../../store/useKuraStore';
import type { Vec3 } from '../../types/kura';
import { evaluateExpression } from '../../utils/numericExpression';
import { stepMultiplier, useAxisDrag } from '../useAxisDrag';
import { FocoAxisRow } from './FocoAxisInput';
import './focoAxisNumber.css';
import './focoGroupControls.css';

const modes = [
  { id: 'translate', label: 'rediseno.tool.move', key: 'M', icon: Move3d },
  { id: 'rotate', label: 'rediseno.tool.rotate', key: 'R', icon: Rotate3d },
  { id: 'scale', label: 'rediseno.tool.scale', key: 'S', icon: Scaling },
] as const;
const axes = ['X', 'Y', 'Z'] as const;
interface DraftFieldProps {
  axis: string;
  label: string;
  text: string;
  value: number | null;
  positive: boolean;
  disabled: boolean;
  onChange: (text: string) => void;
  onApply: () => boolean;
}

function DraftField({ axis, label, text, value, positive, disabled, onChange, onApply }: DraftFieldProps) {
  const language = useKuraStore(s => s.language);
  const hint = t(language, 'foco.groupDrag');
  const input = useRef<HTMLInputElement>(null);
  const initial = useRef(text);
  const adjust = (n: number) => {
    if (!disabled && Number.isFinite(n) && (!positive || n > 0)) {
      onChange(formatLocaleNumber(language, n, { maxFrac: 8 }));
    }
  };
  const { preview, gesture, cancel, active } = useAxisDrag({
    input, disabled, getStart: () => value, step: 1,
    normalize: n => positive && n <= 0 ? null : Number(n.toFixed(8)),
    onConfirm: adjust,
  });
  const nudge = (direction: -1 | 1) => {
    const action = t(language, direction === 1 ? 'precision.stepUpFor' : 'precision.stepDownFor', { label });
    const Icon = direction === 1 ? Plus : Minus;
    return <button type="button" aria-label={action} title={action + ' · Shift ×10 · Alt ×0.1'}
      disabled={disabled || value === null}
      onClick={e => { if (value !== null) adjust(value + direction * stepMultiplier(e)); }}>
      <Icon size={16} aria-hidden="true" />
    </button>;
  };
  return <div className="foco-axis-number foco-group-number" data-axis={axis} data-dragging={preview !== null || undefined}>
    <span {...gesture} title={hint} className="foco-number-grip" aria-hidden="true">
      {axis}<ChevronsUpDown size={13} />
    </span>
    {nudge(-1)}
    <input {...gesture} ref={input} type="text" role="spinbutton" inputMode="decimal" autoComplete="off"
      value={preview === null ? text : formatLocaleNumber(language, preview, { maxFrac: 8 })}
      aria-label={label} aria-valuenow={preview ?? value ?? undefined} title={hint}
      aria-invalid={value === null} disabled={disabled}
      onChange={event => onChange(event.target.value)}
      onFocus={e => { initial.current = text; e.currentTarget.select(); }}
      onBlur={cancel}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing || !['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          if (active()) cancel();
          else onChange(initial.current);
        } else if (!active()) {
          if (e.key === 'Enter') { if (onApply()) e.currentTarget.blur(); }
          else if (value !== null) adjust(value + (e.key === 'ArrowUp' ? 1 : -1) * stepMultiplier(e));
        }
      }} />
    {nudge(1)}
  </div>;
}

interface ControlsProps {
  locked: boolean;
  move: (offset: Vec3) => boolean;
  rotate: (angle: number) => boolean;
  scale: (percent: number) => boolean;
}

export function FocoGroupControls({ locked, move, rotate, scale }: ControlsProps) {
  const language = useKuraStore(s => s.language);
  const mode = useFocoLayout(s => s.groupMode);
  const [drafts, setDrafts] = useState({ translate: ['0', '0', '0'], rotate: ['90'], scale: ['100'] });
  const moving = mode === 'translate';
  const rotating = mode === 'rotate';
  const legend = t(language, moving ? 'groups.inspector.move' : rotating ? 'groups.inspector.rotate' : 'groups.inspector.scale');
  const draftsForMode = drafts[mode];
  const values = draftsForMode.map(text => {
    const result = evaluateExpression(text, { unit: moving ? 'mm' : null });
    return result.ok && (mode !== 'scale' || result.value > 0) ? result.value : null;
  });
  const fields = useRef<HTMLFieldSetElement>(null);
  const invalid = values.includes(null);
  // Evitar gastar un paso de Deshacer si el usuario vuelve al punto de partida.
  const unchanged = moving ? values.every(n => n === 0) : values[0] === (rotating ? 0 : 100);
  const apply = () => {
    if (locked || unchanged) return false;
    if (invalid) {
      fields.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
      return false;
    }
    if (moving) {
      if (!move([values[0]!, values[1]!, values[2]!])) return false;
      setDrafts(s => ({ ...s, translate: ['0', '0', '0'] }));
    } else if (rotating) return rotate(values[0]!);
    else {
      if (!scale(values[0]!)) return false;
      setDrafts(s => ({ ...s, scale: ['100'] }));
    }
    return true;
  };

  return <>
    <div className="foco-group-modes foco-action-row" role="group" aria-label={t(language, 'rediseno3b.fold.transform')}>
      {modes.map(({ id, label, key, icon: Icon }) =>
        <button type="button" key={id} className="foco-action" aria-label={t(language, label)}
          aria-pressed={mode === id} aria-keyshortcuts={key}
          title={t(language, label) + ' · ' + key} onClick={() => useFocoLayout.setState({ groupMode: id })}>
          <Icon size={20} aria-hidden="true" /><span className="foco-action-label">{t(language, label)}</span>
        </button>)}
    </div>
    <fieldset ref={fields} className="foco-group-fields" aria-label={legend} disabled={locked}>
      <legend>
        <span className="foco-group-heading">
          <span>{legend}</span>
          <button type="button" className="kura-btn kura-btn-primary foco-action foco-group-apply" aria-label={t(language, 'groups.inspector.apply')} disabled={invalid || unchanged || locked}
            title={t(language, moving ? 'groups.inspector.applyMove' : rotating ? 'groups.inspector.applyRotate' : 'groups.inspector.applyScale')}
            onClick={apply}>
            <Check size={18} aria-hidden="true" /><span className="foco-action-label">{t(language, 'groups.inspector.apply')}</span>
          </button>
        </span>
      </legend>
      {locked && <small role="status">{t(language, 'foco.transformLocked')}</small>}
      {draftsForMode.map((text, i) => {
        const axis = moving ? axes[i] : rotating ? 'Z' : '%';
        const initial = moving ? 0 : rotating ? 90 : 100;
        const change = (next: string) =>
          setDrafts(s => ({ ...s, [mode]: s[mode].map((old, j) => j === i ? next : old) }));
        return (
          <FocoAxisRow key={mode + i} axis={axis} changed={values[i] !== initial} disabled={locked}
            unit={moving ? 'mm' : rotating ? '°' : '%'} destination={initial} onRestore={() => change(String(initial))}>
            <DraftField text={text} value={values[i]} positive={mode === 'scale'} disabled={locked}
              axis={axis} label={moving ? legend + ' ' + axis : legend} onApply={apply} onChange={change} />
          </FocoAxisRow>
        );
      })}
      {invalid && <small role="alert">{t(language, mode === 'scale' ? 'ux4.scale.positive' : 'precision.invalidValue')}</small>}
    </fieldset>
  </>;
}
