/**
 * @file src/components/foco/transformPreset.tsx
 * @description Guarda y recupera los valores predeterminados por tipo de transformación.
 * Un predeterminado absoluto por herramienta, independiente de la pieza.
 * Las posiciones se almacenan en mm, los giros en grados y las escalas en %.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { t } from '../../i18n';
import { useState } from 'react';
import { Settings2, Trash2 } from 'lucide-react';
import { formatLocaleNumber } from '../../i18n/numberLocale';
import { readStorage, writeStorage } from '../../store/preferencesStorage';
import { isFiniteVec3 } from '../../store/transformLimits';
import { useKuraStore } from '../../store/useKuraStore';
import type { TransformMode, UnitSystem, Vec3 } from '../../types/kura';
import { fromMm, toMm } from '../../utils/units';
import { absoluteRange } from './transformValues';

function readPreset(key: string, mode: TransformMode, unit: UnitSystem): Vec3 | null {
  try {
    const raw: unknown = JSON.parse(readStorage(key) ?? 'null');
    if (!isFiniteVec3(raw)) return null;
    return mode === 'translate' ? raw.map(v => fromMm(v, unit)) as Vec3 : raw;
  } catch {
    return null;
  }
}

interface PresetProps {
  mode: TransformMode;
  unit: UnitSystem;
  suffix: string;
  offset: Vec3;
  values: Vec3;
  disabled: boolean;
  onUse: (values: Vec3) => void;
}

export function TransformPreset({ mode, unit, suffix, offset, values, disabled, onUse }: PresetProps) {
  const language = useKuraStore(s => s.language);
  const key = 'kura3d-foco-preset-' + mode;
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState(() => readPreset(key, mode, unit));
  const [error, setError] = useState(false);
  const title = t(language, 'foco.default');
  const remove = t(language, 'foco.clearDefault');

  const valid = (v: Vec3) => v.every((n, i) => {
    const [min, max] = absoluteRange(mode, i, unit, offset, v, false);
    return n >= min && n <= max;
  });

  function save(next: Vec3 | null) {
    const stored = next && mode === 'translate' ? next.map(n => toMm(n, unit)) : next;
    const ok = writeStorage(key, stored ? JSON.stringify(stored) : null);
    setError(!ok);
    if (ok) setPreset(next);
  }

  return (
    <>
      <button type="button" className="ft-settings" aria-expanded={open}
        aria-label={title} title={title} onClick={() => setOpen(!open)}>
        <Settings2 size={15} />
      </button>
      {open && (
        <div className="ft-preset">
          <strong>{t(language, 'foco.absoluteDefault')}</strong>
          {preset && <span>{preset.map((number, index) =>
            'XYZ'[index] + ' ' + formatLocaleNumber(language, number, { maxFrac: 4 })).join(' · ')} {suffix}</span>}
          <div>
            <button type="button" disabled={disabled || !valid(values)}
              onClick={() => save(values)}>{t(language, 'foco.saveXYZ')}</button>
            <button type="button" disabled={disabled || !preset || !valid(preset)}
              onClick={() => { if (preset) onUse(preset); }}>{t(language, 'foco.useXYZ')}</button>
            <button type="button" aria-label={remove} title={remove} disabled={!preset}
              onClick={() => save(null)}><Trash2 size={13} /></button>
          </div>
          {error && <small role="alert">{t(language, 'foco.storageError')}</small>}
          {preset && !valid(preset) && <small role="alert">{t(language, 'foco.outOfRange')}</small>}
        </div>
      )}
    </>
  );
}
