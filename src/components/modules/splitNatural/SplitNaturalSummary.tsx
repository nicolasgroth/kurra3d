/**
 * @file src/components/modules/splitNatural/SplitNaturalSummary.tsx
 * @description Resumen de la forma «Por las partes de la figura» (`kura.split-natural`) bajo el selector de Dividir:
 * con un plan vigente por partes que necesita cortes, cuántos cayeron en estrechamientos y cuántos rectos se
 * agregaron, o el aviso de que no hubo estrechamientos útiles. Sin plan (calculando) no muestra nada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { t } from '../../../i18n';
import type { SplitFormSummaryProps } from '../splitForms';

export const SplitNaturalSummary: React.FC<SplitFormSummaryProps> = ({ language, plan }) => {
  const natural = plan?.strategy === 'natural' && !plan.fitsWithoutCuts ? plan.natural : undefined;
  if (!natural) return null;
  return (
    <small className="kura-cut-hint" role="status" data-testid="split-natural-summary">
      {natural.naturalCuts > 0
        ? t(language, 'split.natural.summary', { natural: natural.naturalCuts, straight: natural.straightCuts })
        : t(language, 'split.natural.none')}
    </small>
  );
};
