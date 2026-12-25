/**
 * @file mcp-server/src/headlessFit.ts
 * @description "Ajustar a la impresora" (`fit_to_bed`) en el motor sin interfaz: misma operación pura
 * que la app (`runFitToBed`) y la misma forma de respuesta en ejes del usuario que el bus.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { moduleDisabledError } from '../../src/core/bus/moduleErrors';
import { moduleOfCommand } from '../../src/core/modules/moduleQueries';
import { fitBedOf, runFitToBed, type SceneChange } from '../../src/core/operations/index';
import type { FitAlternativeKind, FitBed } from '../../src/engine/fitToBed';
import { fitAnalysisToUser } from '../../src/store/fitCommandSchemas';
import { t } from '../../src/i18n/index';
import type { PrinterProfile, SceneObject } from '../../src/types/kura';

export interface HeadlessFitInput {
  bed?: Partial<FitBed>;
  dryRun: boolean;
  alternative?: FitAlternativeKind;
  /** Dividir (`kura.split`) encendido; apagado, la alternativa «Dividir» no se ofrece (como en el bus de la app). */
  splitEnabled?: boolean;
}

export function headlessFitToBed(
  targets: SceneObject[],
  profile: PrinterProfile,
  input: HeadlessFitInput,
  apply: (change: SceneChange) => void,
) {
  const defined = Object.fromEntries(Object.entries(input.bed ?? {}).filter(([, v]) => v !== undefined));
  const bed: FitBed = { ...fitBedOf(profile), ...defined };
  const doApply = !input.dryRun && input.alternative !== undefined;
  const view = { splitEnabled: input.splitEnabled ?? true };
  if (doApply && input.alternative === 'split' && !view.splitEnabled) {
    throw moduleDisabledError(moduleOfCommand('split_for_bed')!, (key) => t('en', key), 'server');
  }
  const { analysis, change, applied } = runFitToBed({ objects: targets, bed, ...(doApply ? { apply: input.alternative } : {}) });
  if (change) apply(change);
  return doApply && applied
    ? { dryRun: false, applied: input.alternative, factor: applied.factor, ...fitAnalysisToUser(analysis, view) }
    : { dryRun: true, ...fitAnalysisToUser(analysis, view) };
}
