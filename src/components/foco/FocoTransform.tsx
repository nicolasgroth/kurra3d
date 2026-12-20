/**
 * @file src/components/foco/FocoTransform.tsx
 * @description Edición precisa de posición, rotación y escala de una pieza.
 * Transformación de una pieza en Foco. Los borradores manuales se quedan
 * en el panel. Solo un arrastre automático usa la instantánea del visor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, FlipHorizontal2, Move3d, Rotate3d, RotateCcw, Scaling } from 'lucide-react';
import { USER_AXES, internalAxisOfUser, toUserScale } from '../../core/scene/displayAxes';
import { t } from '../../i18n';
import { formatLocaleNumber } from '../../i18n/numberLocale';
import { readStorage, writeStorage } from '../../store/preferencesStorage';
import { isValidScale } from '../../store/transformLimits';
import { useKuraStore } from '../../store/useKuraStore';
import type { SceneObject, TransformMode, UnitSystem, Vec3 } from '../../types/kura';
import { getUnitStep } from '../../utils/units';
import { FocoAxisInput } from './FocoAxisInput';
import { useSelectionOrigin } from './FocoSelectionOrigin';
import { displayPlate, plateOffset } from '../inspector/plateRelativePosition';
import { useInvalidFields } from '../useInvalidFields';
import { absoluteRange, sameValues, transformPatch, transformValues, withAxis } from './transformValues';
import { FocoCoordinateMode } from './FocoCoordinateMode';
import { TransformPreset } from './transformPreset';
import './focoActions.css';
import './focoAxisNumber.css';
import './focoTransform.css';

const AUTO_KEY = 'kura3d-foco-auto-apply';
const tools = {
  translate: { label: 'rediseno.tool.move', icon: Move3d, key: 'M' },
  rotate: { label: 'rediseno.tool.rotate', icon: Rotate3d, key: 'R' },
  scale: { label: 'rediseno.tool.scale', icon: Scaling, key: 'S' },
} as const;

interface FocoTransformProps {
  primary?: SceneObject;
  mode: TransformMode;
  children?: ReactNode;
  onPending?: (pending: boolean) => void;
}

export function FocoTransform(props: FocoTransformProps) {
  const unit = useKuraStore(s => s.unitSystem);
  const project = useKuraStore(s => s.projectDraftId);
  return <TransformSession key={[project, props.mode, unit].join(':')} {...props} unit={unit} project={project} />;
}

type Draft = { part: SceneObject; values: Vec3; offset: Vec3 };
type SessionProps = FocoTransformProps & { unit: UnitSystem; project: string };

function TransformSession(props: SessionProps) {
  const { mode, unit, onPending } = props;
  const language = useKuraStore(s => s.language);
  // Mantener solo el editor con el error. Si se navega a otra pieza, su texto
  // debe seguir disponible y el último valor válido no se puede aplicar por error.
  const [invalidOwner, setInvalidOwner] = useState<SceneObject | null>(null);
  const primary = invalidOwner ?? props.primary;
  const suspended = !!invalidOwner && invalidOwner !== props.primary;
  const resumable = useKuraStore(s => !!invalidOwner && s.objects.includes(invalidOwner));
  const [drafts, setDrafts] = useState(new Map<string, Draft>());
  const pending = drafts.size > 0 || !!invalidOwner;
  useLayoutEffect(() => {
    if (!pending || !onPending) return;
    onPending(true);
    return () => onPending(false);
  }, [pending, onPending]);
  const plate = useKuraStore(s => primary ? displayPlate(s.plates, primary.plateRef, s.layout) : null);
  // Al cruzar una cama, el motor reasigna la pieza antes del pointerup.
  // Conservar el origen durante ese gesto evita desmontar el control que capturó el puntero.
  const [held, setHeld] = useState<{ id: string; offset: Vec3; name?: string } | null>(null);
  if (!primary) return null;
  const anchor = held?.id === primary.id && mode === 'translate' ? held : null;
  const offset = anchor?.offset ?? plateOffset(plate);
  // No transferir texto pendiente, errores ni deltas entre sistemas de referencia.
  return <>
    {suspended && <section className="foco-transform">
      <small role="alert" className="ft-warning">{t(language, 'foco.invalidPart', { name: primary.name })}</small>
      <div className="ft-actions">
        <button type="button" onClick={() => { setInvalidOwner(null); setDrafts(new Map()); }}>
          {t(language, 'dialog.cancel')}
        </button>
        {resumable && <button type="button" onClick={() => useKuraStore.getState().setSelection([primary.id])}>
          {t(language, 'foco.review')}
        </button>}
      </div>
    </section>}
    <TransformEditor key={`${primary.id}:${mode}:${unit}:${offset}`} {...props} primary={primary}
      suspended={suspended} onInvalid={setInvalidOwner}
      drafts={drafts} setDrafts={setDrafts} offset={offset} plateName={anchor ? anchor.name : plate?.name}
      holdOrigin={active => setHeld(active ? { id: primary.id, offset, name: plate?.name } : null)} />
  </>;
}

function TransformEditor({
  primary, mode, children, unit, offset, plateName, holdOrigin, drafts, setDrafts, project, suspended, onInvalid,
}: SessionProps & {
  primary: SceneObject;
  suspended: boolean;
  onInvalid: (piece: SceneObject | null) => void;
  drafts: Map<string, Draft>;
  setDrafts: (next: Map<string, Draft>) => void;
  offset: Vec3; plateName?: string; holdOrigin: (active: boolean) => void }) {
  const language = useKuraStore(s => s.language);
  const busy = useKuraStore(s => Boolean(s.busyOperation || s.projectBusy));
  const mirrorObject = useKuraStore(s => s.mirrorObject);
  const proportional = useKuraStore(s => s.proportionalScale);
  const toggleProportional = useKuraStore(s => s.toggleProportionalScale);
  const scale = mode === 'scale';
  // Se editan magnitudes en el orden del usuario. El store conserva la orientación original.
  const scaleBlocked = scale && !isValidScale(primary.scale.map(Math.abs));
  const mirrored = scale ? toUserScale(primary.scale).map((v, i) => v < 0 ? 'XYZ'[i] : '').filter(Boolean) : [];
  const disabled = primary.locked || busy || scaleBlocked;
  const move = mode === 'translate';
  const linked = scale && !scaleBlocked && proportional;
  const { icon: Icon, key } = tools[mode];
  const title = t(language, tools[mode].label);
  const suffix = move ? unit : scale ? '%' : '°';
  const defaultStep = move ? getUnitStep(unit) : scale ? 1 : 5;
  const steps = move ? [0.1, 1, 5, 10].map(n => Number((n * defaultStep).toFixed(6))) : scale ? [0.1, 1, 5, 10, 25] : [1, 5, 15, 45, 90];
  const [step, setStep] = useState(defaultStep);
  const [relativeMode, setRelative] = useState(false);
  const relative = relativeMode && !scaleBlocked;
  const [auto, setAuto] = useState(() => readStorage(AUTO_KEY) !== 'off');
  const draft = drafts.get(primary.id);
  const [conflict, setConflict] = useState(false);
  const [typing, setTyping] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const invalid = useInvalidFields();
  useLayoutEffect(() => {
    onInvalid(!auto && invalid.blocked ? primary : null);
  }, [auto, invalid.blocked, primary, onInvalid]);
  const [start, setStart] = useState<Vec3 | null>(null);
  const dragging = useRef(false);
  const sliderDown = useRef(false);
  const current = transformValues(primary, mode, unit, offset);
  const selected = useSelectionOrigin(primary.id);
  const [entry] = useState(current);
  const restore = selected ? transformValues(selected, mode, unit, offset) : entry;
  const origin = start ?? current;
  // Un id reutilizado no autoriza mostrar ni aplicar valores de la pieza anterior.
  const shown = draft?.part === primary ? draft.values : current;
  const dirty = drafts.size > 0;

  function pending(values: Vec3) {
    const next = new Map(drafts);
    if (draft && draft.part !== primary) return next;
    if (sameValues(values, current)) next.delete(primary.id);
    else next.set(primary.id, { part: primary, offset: draft?.offset ?? offset, values });
    return next;
  }

  useLayoutEffect(() => () => {
    if (dragging.current) useKuraStore.getState().commitTransformSnapshot();
  }, []);

  function save(values: Vec3, continuous = false) {
    if (disabled || sameValues(values, current)) return;
    if (continuous && !dragging.current) {
      dragging.current = true;
      if (move) holdOrigin(true);
      setStart(current);
    }
    useKuraStore.getState().setObjectTransform(primary.id, transformPatch(values, mode, unit, offset), !continuous);
  }

  function finish(cancel = false) {
    sliderDown.current = false;
    if (!dragging.current) return;
    dragging.current = false;
    if (move) holdOrigin(false);
    setStart(null);
    const store = useKuraStore.getState();
    if (cancel || (start && sameValues(current, start))) store.cancelTransformSnapshot();
    else store.commitTransformSnapshot();
  }

  function edit(next: Vec3, continuous = false) {
    if (disabled) return;
    if (auto) save(next, continuous);
    else setDrafts(pending(next));
  }

  function discard() {
    setDrafts(new Map());
    setConflict(false);
    setTyping(false);
    setResetKey(n => n + 1);
  }

  function apply(values: Vec3) {
    if (disabled || invalid.blocked) return;
    const state = useKuraStore.getState();
    const changes = new Map<SceneObject, ReturnType<typeof transformPatch>>();
    // Intro puede llegar en el mismo evento que onChange, antes del render.
    for (const item of pending(values).values()) {
      const origin = plateOffset(displayPlate(state.plates, item.part.plateRef, state.layout));
      if (move && !sameValues(item.offset, origin)) {
        setConflict(true);
        return;
      }
      changes.set(item.part, transformPatch(item.values, mode, unit, item.offset));
    }
    if (!changes.size) return;
    if (state.projectDraftId !== project || state.unitSystem !== unit || !state.setObjectTransforms(changes)) {
      setConflict(true);
      return;
    }
    discard();
  }

  // En escala, +10 % multiplica por 1,1. El origen se congela durante el
  // arrastre para que cada evento sea relativo al inicio y no al anterior.
  const display = (value: number, i: number) => !relative ? value
    : scale ? (value / origin[i] - 1) * 100 : value - origin[i];
  const absolute = (value: number, i: number) => !relative ? value
    : scale ? origin[i] * (1 + value / 100) : origin[i] + value;
  const reset = t(language, 'foco.reset');
  const target: Vec3 = scale ? [100, 100, 100] : [0, 0, 0];
  const [minScale, maxScale] = scale && !scaleBlocked
    ? absoluteRange(mode, 0, unit, offset, shown, true) : [shown[0], shown[0]];
  const sliderLabel = t(language, 'foco.uniformScale');
  const sliderMin = Math.max(Math.min(10, shown[0]), minScale);
  const sliderMax = Math.min(Math.max(220, shown[0]), maxScale);
  function slide(value: number, continuous: boolean) {
    if (disabled) return;
    const clamped = Math.max(sliderMin, Math.min(sliderMax, value));
    edit(withAxis(shown, 0, clamped, true), continuous);
  }
  const fmt = (n: number) => formatLocaleNumber(language, n, { maxFrac: 4 });

  return (
    <section className="foco-transform" hidden={suspended} aria-label={title} data-testid="foco-transform">
      <div className="ft-heading">
        <Icon size={17} /><strong>{title}</strong><kbd>{key}</kbd>
        <TransformPreset mode={mode} unit={unit} suffix={suffix} offset={offset}
          values={shown} disabled={disabled || invalid.blocked} onUse={values => edit(values)} />
      </div>
      {mirrored.length > 0 && !scaleBlocked &&
        <small className="ft-reflected">{t(language, 'foco.mirrored', { axes: mirrored.join(', ') })}</small>}
      {(primary.locked || scaleBlocked) && (
        <small role="status" className="ft-warning">
          {t(language, primary.locked ? 'foco.transformLocked' : 'foco.scaleBlocked')}
        </small>
      )}
      <FocoCoordinateMode relative={relative} onChange={setRelative} disabled={disabled || invalid.blocked} />
      {scale && relative && !primary.locked && <small>{t(language, 'foco.relativeScaleHint')}</small>}
      {move && children}
      {move && plateName && <small>{t(language, 'plates.inspector.relative', { name: plateName })}</small>}
      <div className="ft-fields" key={`${relative}:${resetKey}`}
        onInput={() => { if (!auto) setTyping(true); }}
        onBlurCapture={() => setTyping(false)}>
        {USER_AXES.map((axis, i) => {
          const [min, max] = scaleBlocked ? [shown[i], shown[i]] : absoluteRange(mode, i, unit, offset, shown, linked);
          const lower = mode === 'rotate' ? min : display(min, i);
          const upper = mode === 'rotate' ? max : display(max, i);
          const name = axis.toUpperCase();
          const change = (value: number) => withAxis(shown, i, Math.max(min, Math.min(max, absolute(value, i))), linked);
          return (
            <FocoAxisInput key={axis} axisControls onScrubCancel={auto ? () => finish(true) : undefined}
              restore={display(restore[i], i)} destination={restore[i]} linked={linked}
              prefix={name} axisTone={axis} step={step} suffix={suffix}
              unit={move ? unit : null} ariaLabel={`${title} ${name}`}
              precision={move && (unit === 'm' || unit === 'ft') ? 4 : 3}
              value={display(shown[i], i)} defaultValue={display(target[i], i)}
              disabled={disabled} min={lower} max={upper} strictRange commitOnBlur
              onInvalidChange={invalid.track(axis)}
              onChange={(value, mods) => edit(change(value), mods?.isScrubbing)}
              onCommit={(value, reason) => {
                if (!auto && reason === 'enter') apply(change(value));
                else finish();
              }} />
          );
        })}
      </div>

      {scale && (
        <div className="ft-scale">
          <div className="ft-row">
            <label><input type="checkbox" checked={proportional} onChange={toggleProportional} disabled={disabled} />
              {t(language, 'foco.uniform')}</label>
            <span>{shown.every(v => v === shown[0]) ? 'XYZ' : 'X'} · {fmt(shown[0])} %</span>
          </div>
          <input type="range" aria-label={sliderLabel} min={sliderMin} max={sliderMax}
            step="any" value={shown[0]} disabled={disabled || sliderMin >= sliderMax}
            onKeyDown={event => {
              if (event.key === 'Escape' && dragging.current) {
                event.stopPropagation();
                finish(true);
              } else if (event.key.startsWith('Arrow')) {
                event.preventDefault();
                event.stopPropagation();
                const sign = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1;
                slide(shown[0] + sign * step, true);
              }
            }}
            onKeyUp={event => { if (event.key.startsWith('Arrow')) finish(); }}
            onPointerDown={event => {
              sliderDown.current = true;
              event.currentTarget.setPointerCapture?.(event.pointerId);
            }}
            onChange={event => {
              const value = Math.round(event.currentTarget.valueAsNumber / step) * step;
              slide(value, sliderDown.current);
            }}
            onPointerUp={() => finish()} onBlur={() => finish()}
            onLostPointerCapture={() => finish()} onPointerCancel={() => finish(true)} />
          <div className="ft-presets">
            {[50, 100, 150, 200].map(n => (
              <button type="button" key={n} disabled={disabled || n < minScale || n > maxScale}
                onClick={() => edit(withAxis(shown, 0, n, true))}>{n} %</button>
            ))}
          </div>
          <div className="ft-mirror" role="group" aria-label={t(language, 'inspector.mirror.title')}>
            <span aria-hidden="true"><FlipHorizontal2 size={14} />{t(language, 'inspector.mirror.title')}</span>
            {USER_AXES.map(axis => {
              const label = t(language, `inspector.mirror.${axis}`);
              return (
                <button key={axis} type="button" className={`axis-${axis}`} title={label} aria-label={label}
                  disabled={disabled || dirty || typing || invalid.blocked || suspended || !!start}
                  onClick={() => mirrorObject(primary.id, internalAxisOfUser(axis).axis)}>
                  {axis.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="ft-row">
        <label>{t(language, 'foco.step')}
          <select value={step} disabled={disabled} onChange={event => setStep(Number(event.target.value))}>
            {steps.map(n => <option key={n} value={n}>{fmt(n)} {suffix}</option>)}
          </select>
        </label>
        <button type="button" className="ft-reset foco-action" aria-label={reset} title={reset} disabled={disabled}
          onClick={() => { edit(target); setResetKey(n => n + 1); }}>
          <RotateCcw size={16} /><span className="foco-action-label">{reset}</span>
        </button>
      </div>

      {(!scaleBlocked || dirty) && <div className="ft-apply">
        <label><input type="checkbox" checked={auto} disabled={disabled || dirty || invalid.blocked}
          onChange={event => {
            const enabled = event.target.checked;
            setAuto(enabled);
            discard();
            writeStorage(AUTO_KEY, enabled ? 'on' : 'off');
          }} />
          {t(language, 'foco.auto')}
        </label>
        <small>
          {auto
            ? (t(language, 'foco.onBlur'))
            : (t(language, 'foco.onApply'))}
          {scale && (' ' + t(language, 'foco.slider'))}
          {' ' + t(language, 'foco.release')}
        </small>
        {!auto && <>
          <small role="status" className={dirty || typing || invalid.blocked ? 'ft-warning' : undefined}>
            {(dirty || typing || invalid.blocked) && <strong>{t(language, 'foco.pending') + ' '}</strong>}
            {t(language, 'foco.manual')}
          </small>
          {conflict && <small role="alert" className="ft-warning">
            {t(language, 'foco.conflict')}
          </small>}
          <div className="ft-actions">
            <button type="button" onClick={discard}>{t(language, 'dialog.cancel')}</button>
            <button type="button" disabled={disabled || invalid.blocked} onClick={() => apply(shown)}>
              <Check size={16} />{t(language, 'foco.apply')}{dirty && ` (${drafts.size})`}
            </button>
          </div>
        </>}
      </div>}
    </section>
  );
}
