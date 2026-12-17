/** Borradores del conjunto en Foco. El visor y el historial solo cambian al aplicar. */
import { useRef, useState, type PointerEvent } from 'react';
import { Check, ChevronsUpDown, Minus, Move3d, Plus, Rotate3d, Scaling } from 'lucide-react';
import { t } from '../../i18n';
import { formatLocaleNumber } from '../../i18n/numberLocale';
import { useFocoLayout } from '../../store/focoLayout';
import { useKuraStore } from '../../store/useKuraStore';
import type { Vec3 } from '../../types/kura';
import { evaluateExpression } from '../../utils/numericExpression';
import './focoGroupControls.css';

const modes = [
  { id: 'translate', label: 'rediseno.tool.move', key: 'M', icon: Move3d },
  { id: 'rotate', label: 'rediseno.tool.rotate', key: 'R', icon: Rotate3d },
  { id: 'scale', label: 'rediseno.tool.scale', key: 'S', icon: Scaling },
] as const;
const axes = ['X', 'Y', 'Z'] as const;
const step = (e: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }) =>
  e.shiftKey ? 10 : e.altKey || e.ctrlKey || e.metaKey ? 0.1 : 1;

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
  const drag = useRef<{
    id: number; x: number; y: number; current: number; original: string; distance: number; moved: boolean;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const adjust = (n: number) => {
    if (!disabled && Number.isFinite(n) && (!positive || n > 0)) {
      onChange(formatLocaleNumber(language, n, { maxFrac: 8 }));
    }
  };
  const cancel = () => {
    const start = drag.current;
    drag.current = null;
    setDragging(false);
    if (start?.moved) onChange(start.original);
  };
  const startDrag = (e: PointerEvent<HTMLElement>) => {
    if (disabled || value === null || e.button !== 0 || !e.isPrimary || drag.current) return;
    // Evitar que el navegador empiece a arrastrar el texto seleccionado y cancele el puntero.
    if (e.currentTarget !== input.current || (e.pointerType === 'mouse' && document.activeElement !== input.current)) {
      e.preventDefault();
      if (e.pointerType === 'mouse') input.current?.focus({ preventScroll: true });
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, current: value, original: text, distance: 0, moved: false };
  };
  const moveDrag = (e: PointerEvent<HTMLElement>) => {
    const start = drag.current;
    if (!start || start.id !== e.pointerId || disabled) return;
    const dy = start.y - e.clientY;
    // Un clic edita el texto. Los primeros píxeles distinguen el ajuste de una selección horizontal.
    if (!start.moved) {
      if (Math.abs(e.clientX - start.x) > Math.max(Math.abs(dy), 5)) { cancel(); return; }
      if (Math.abs(dy) < 6) return;
      start.moved = true;
      setDragging(true);
    }
    e.preventDefault();
    const distance = Math.round(dy / 8);
    if (distance === start.distance) return;
    // Si se pulsa Shift o Alt durante el arrastre, solo cambia el paso del nuevo tramo.
    const next = start.current + (distance - start.distance) * step(e);
    start.distance = distance;
    // Un tramo fuera de rango tampoco debe repetirse cuando cambie el modificador.
    if (positive && next <= 0) return;
    start.current = next;
    adjust(next);
  };
  const gesture = {
    onPointerDown: startDrag, onPointerMove: moveDrag,
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      if (drag.current?.id !== e.pointerId) return;
      drag.current = null;
      setDragging(false);
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => { if (drag.current?.id === e.pointerId) cancel(); },
    onLostPointerCapture: (e: PointerEvent<HTMLElement>) => { if (drag.current?.id === e.pointerId) cancel(); },
  };
  const nudge = (direction: -1 | 1) => {
    const action = t(language, direction === 1 ? 'precision.stepUpFor' : 'precision.stepDownFor', { label });
    const Icon = direction === 1 ? Plus : Minus;
    return <button type="button" aria-label={action} title={action + ' · Shift ×10 · Alt ×0.1'}
      disabled={disabled || value === null}
      onClick={e => { if (value !== null) adjust(value + direction * step(e)); }}>
      <Icon size={16} aria-hidden="true" />
    </button>;
  };
  return <div className="foco-group-number" data-axis={axis} data-dragging={dragging || undefined}>
    <span {...gesture} title={hint} className="foco-number-grip" aria-hidden="true">
      {axis}<ChevronsUpDown size={13} />
    </span>
    {nudge(-1)}
    <input {...gesture} ref={input} type="text" role="spinbutton" inputMode="decimal" autoComplete="off"
      value={text} aria-label={label} aria-valuenow={value ?? undefined} title={hint}
      aria-invalid={value === null} disabled={disabled}
      onDragStart={event => event.preventDefault()}
      onChange={event => onChange(event.target.value)}
      onFocus={e => { initial.current = text; e.currentTarget.select(); }}
      onBlur={cancel}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing || !['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          if (drag.current) cancel();
          else onChange(initial.current);
        } else if (!drag.current) {
          if (e.key === 'Enter') { if (onApply()) e.currentTarget.blur(); }
          else if (value !== null) adjust(value + (e.key === 'ArrowUp' ? 1 : -1) * step(e));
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
    <div className="foco-group-modes" role="group" aria-label={t(language, 'rediseno3b.fold.transform')}>
      {modes.map(({ id, label, key, icon: Icon }) =>
        <button type="button" key={id} aria-pressed={mode === id} aria-keyshortcuts={key}
          title={t(language, label) + ' · ' + key} onClick={() => useFocoLayout.setState({ groupMode: id })}>
          <Icon size={17} aria-hidden="true" />{t(language, label)}
        </button>)}
    </div>
    <fieldset ref={fields} className="foco-group-fields" disabled={locked}>
      <legend>{legend}</legend>
      {draftsForMode.map((text, i) =>
        <DraftField key={mode + i} text={text} value={values[i]} positive={mode === 'scale'} disabled={locked}
          axis={moving ? axes[i] : rotating ? 'Z' : '%'} label={moving ? legend + ' ' + axes[i] : legend}
          onApply={apply}
          onChange={next => setDrafts(s => ({ ...s, [mode]: s[mode].map((old, j) => j === i ? next : old) }))} />)}
      {invalid && <small role="alert">{t(language, mode === 'scale' ? 'ux4.scale.positive' : 'precision.invalidValue')}</small>}
      <button type="button" className="kura-btn kura-btn-primary foco-group-apply" disabled={invalid || unchanged || locked}
        title={t(language, moving ? 'groups.inspector.applyMove' : rotating ? 'groups.inspector.applyRotate' : 'groups.inspector.applyScale')}
        onClick={apply}>
        <Check size={15} aria-hidden="true" />{t(language, 'groups.inspector.apply')}
      </button>
    </fieldset>
  </>;
}
