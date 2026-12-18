/**
 * @file src/components/foco/FocoAxisInput.tsx
 * @description Edición por eje con incrementos, arrastre y recuperación del valor original.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useState, type ReactNode } from 'react';
import { RotateCcw, Undo2 } from 'lucide-react';
import { t } from '../../i18n';
import { formatLocaleNumber } from '../../i18n/numberLocale';
import { useKuraStore } from '../../store/useKuraStore';
import { PrecisionNumberInput, type PrecisionNumberInputProps } from '../PrecisionNumberInput';

type RowProps = {
  axis: string;
  changed: boolean;
  destination: number;
  unit?: string;
  precision?: number;
  linked?: boolean;
  staged?: boolean;
  disabled?: boolean;
  onRestore: () => void;
  children: ReactNode;
};

export function FocoAxisRow({ axis, changed, destination, unit, precision, linked, staged, disabled, onRestore, children }: RowProps) {
  const language = useKuraStore(s => s.language);
  const formatted = formatLocaleNumber(language, destination, { maxFrac: precision ?? 3 });
  const value = [formatted, unit].filter(Boolean).join(' ');
  const label = linked ? 'foco.axis.linked' : staged ? 'foco.axis.applyDelta' : 'foco.axis.restore';
  const title = t(language, label, { axis, value });
  const Icon = changed ? Undo2 : RotateCcw;
  return (
    <div className="foco-axis-row" data-modified={changed || undefined}>
      {children}
      <button type="button" className="foco-axis-reset" title={title} aria-description={title}
        aria-label={t(language, 'foco.reset') + ' ' + axis} disabled={disabled || !changed}
        onMouseDown={event => event.preventDefault()} onClick={onRestore}>
        <Icon size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

type Props = PrecisionNumberInputProps & {
  restore: number;
  /** En modo relativo, la ayuda indica el destino absoluto y el campo recibe el delta. */
  destination?: number;
  linked?: boolean;
  staged?: boolean;
  restoreUnit?: string;
};

export function FocoAxisInput({ restore, destination = restore, linked, staged, restoreUnit, ...field }: Props) {
  const [version, setVersion] = useState(0);
  const [invalid, setInvalid] = useState(false);
  if (!field.axisControls) return <PrecisionNumberInput {...field} />;
  const changed = invalid || Math.abs(field.value - restore) > 1e-9;
  const blocked = field.disabled || !Number.isFinite(restore) ||
    (field.min !== undefined && restore < field.min) || (field.max !== undefined && restore > field.max);

  function reset() {
    if (blocked || !changed) return;
    // Descarta también una expresión inválida aunque el valor siga siendo el inicial.
    setVersion(v => v + 1);
    if (Math.abs(field.value - restore) > 1e-9) field.onChange(restore);
  }

  return (
    <FocoAxisRow axis={field.prefix ?? ''} changed={changed} destination={destination}
      linked={linked} staged={staged} unit={restoreUnit ?? field.suffix} precision={field.precision}
      disabled={blocked} onRestore={reset}>
      <PrecisionNumberInput key={version} {...field} onAxisReset={reset} onInvalidChange={next => {
        setInvalid(next);
        field.onInvalidChange?.(next);
      }} />
    </FocoAxisRow>
  );
}
