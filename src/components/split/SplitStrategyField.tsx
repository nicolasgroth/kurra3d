/**
 * @file src/components/split/SplitStrategyField.tsx
 * @description Selector de forma «Cómo cortar» de "Dividir para imprimir", armado desde el registro de módulos: ofrece
 * las formas de los módulos activos (`splitForms`, en su orden; con los valores por defecto, la rejilla pareja) salvo
 * las que traen su propio editor («Cortes a mano», que se elige en su grupo). Bajo el selector, la ayuda de la forma
 * elegida y, si su vista trae uno, el resumen del plan vigente (p. ej. «Por las partes de la figura»: cortes en
 * estrechamientos y rectos). Agregar una forma no edita este archivo: basta su manifiesto y su vista.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useId } from 'react';
import { t } from '../../i18n';
import type { LanguageCode } from '../../types/kura';
import type { BedSplitPlan } from '../../engine';
import type { ModuleManifest } from '../../core/modules/moduleTypes';
import { useDisabledModules } from '../../store/modules/moduleStore';
import { splitFormView } from '../modules/moduleComponents';
import { splitFormEntries } from '../modules/splitForms';

interface Props {
  language: LanguageCode;
  /** Id de la forma elegida (el de su `splitForms`). */
  value: string;
  onChange: (v: string) => void;
  /** Plan vigente (o `null` mientras se calcula). */
  plan: BedSplitPlan | null;
  /** Registro del que se leen las formas (por defecto el de la app; las pruebas pasan uno de ejemplo). */
  modules?: readonly ModuleManifest[];
}

export const SplitStrategyField: React.FC<Props> = ({ language, value, onChange, plan, modules }) => {
  const uid = useId();
  const disabled = useDisabledModules();
  const choices = splitFormEntries(disabled, splitFormView, modules).filter((e) => !e.view.ownEditor);
  const chosen = choices.find((e) => e.form.id === value) ?? choices[0];
  if (!chosen) return null;
  const { help, Summary } = chosen.view;
  return (
    <div className="kura-form-field" data-testid="split-strategy">
      <label htmlFor={`${uid}-strategy`}>{t(language, 'split.strategy')}</label>
      <select
        id={`${uid}-strategy`}
        className="kura-select"
        value={chosen.form.id}
        aria-describedby={help ? `${uid}-strategy-help` : undefined}
        onChange={(e) => onChange(e.target.value)}
      >
        {choices.map(({ form }) => (
          <option key={form.id} value={form.id}>{t(language, form.label)}</option>
        ))}
      </select>
      {help && <small id={`${uid}-strategy-help`} className="kura-cut-hint">{t(language, help)}</small>}
      {Summary && <Summary language={language} plan={plan} />}
    </div>
  );
};
