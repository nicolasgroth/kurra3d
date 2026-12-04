/**
 * @file src/components/split/SplitStrategyField.tsx
 * @description Selector de forma «Cómo cortar» de "Dividir para imprimir". Recibe del panel las formas activas del
 * registro de módulos (`forms`, armadas una sola vez) y ofrece las que se calculan con una estrategia del planificador (`splitForms` con
 * `compute.strategy`, en su orden; con los valores por defecto, la rejilla pareja); «Cortes a mano» se elige en su grupo.
 * Si la forma elegida se apaga, muestra la primera, la misma con la que el panel calcula (`chosenPlannerEntry`). Bajo el
 * selector, la ayuda de la forma y, si su vista trae uno, el resumen del plan vigente (p. ej. «Por las partes de la
 * figura»: cortes en estrechamientos y rectos). Agregar una forma no edita este archivo: basta su manifiesto y su vista.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useId } from 'react';
import { t } from '../../i18n';
import type { LanguageCode } from '../../types/kura';
import type { BedSplitPlan } from '../../engine';
import type { ModuleSplitFormId } from '../../core/modules/registry';
import { chosenPlannerEntry, plannerEntries, type SplitFormEntry } from '../modules/splitForms';

interface Props {
  language: LanguageCode;
  /** Id de la forma elegida (el de su `splitForms`). */
  value: ModuleSplitFormId;
  onChange: (v: ModuleSplitFormId) => void;
  /** Plan vigente (o `null` mientras se calcula). */
  plan: BedSplitPlan | null;
  /** Formas activas con su vista, las que arma el panel una vez (`splitFormEntries`). */
  forms: readonly SplitFormEntry[];
}

export const SplitStrategyField: React.FC<Props> = ({ language, value, onChange, plan, forms }) => {
  const uid = useId();
  const choices = plannerEntries(forms);
  const chosen = chosenPlannerEntry(forms, value);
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
        onChange={(e) => onChange(e.target.value as ModuleSplitFormId)}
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
