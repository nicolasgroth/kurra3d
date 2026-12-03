/**
 * @file src/components/modules/splitForms.ts
 * @description Formas del panel de Dividir armadas desde el registro de módulos: cada forma que declara un módulo
 * activo (`splitForms` del manifiesto, ordenadas por `order`) junto con su vista en la interfaz (`splitForms` de
 * `moduleComponents.tsx`): la ayuda y el resumen bajo el selector «Cómo cortar», o, si la forma trae su propio editor
 * («Cortes a mano»), que se elige en su grupo y no en el selector. El panel no lista formas a mano: agregar una es
 * declarar su manifiesto y su vista.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type React from 'react';
import type { BedSplitPlan, SplitStrategy } from '../../engine';
import type { TranslationKey } from '../../i18n';
import { activeSplitForms } from '../../core/modules/moduleQueries';
import { MODULES } from '../../core/modules/registry';
import type { ModuleManifest, ModuleSplitFormContribution } from '../../core/modules/moduleTypes';
import type { LanguageCode } from '../../types/kura';

/** Forma «Cortes a mano» (`kura.split-manual`): el panel muestra su editor de planos solo mientras está activa. */
export const MANUAL_CUTS_FORM = 'manual';

const PLANNER_STRATEGIES: readonly string[] = ['grid', 'natural'] satisfies readonly SplitStrategy[];

/** La forma es una estrategia del planificador por cama (las demás tienen su propio cálculo). */
export function isPlannerStrategy(formId: string): formId is SplitStrategy {
  return PLANNER_STRATEGIES.includes(formId);
}

export interface SplitFormSummaryProps {
  language: LanguageCode;
  /** Plan vigente (o `null` mientras se calcula). */
  plan: BedSplitPlan | null;
}

/** Vista de una forma de dividir en el panel. */
export interface SplitFormView {
  /** Ayuda bajo el selector mientras la forma está elegida. */
  help?: TranslationKey;
  /** Resumen del plan vigente bajo la ayuda. */
  Summary?: React.FC<SplitFormSummaryProps>;
  /** La forma tiene su propio editor y se elige en su grupo (Automático / A mano), no en «Cómo cortar». */
  ownEditor?: boolean;
}

export interface SplitFormEntry {
  form: ModuleSplitFormContribution;
  view: SplitFormView;
}

/**
 * Formas activas con su vista, en orden. `views` busca la vista de una forma por id (la de `moduleComponents.tsx`);
 * una forma sin vista se ofrece igual, sin ayuda ni resumen.
 */
export function splitFormEntries(
  disabled: ReadonlySet<string>,
  views: (id: string) => SplitFormView | undefined,
  modules: readonly ModuleManifest[] = MODULES,
): SplitFormEntry[] {
  return activeSplitForms(disabled, modules).map((form) => ({ form, view: views(form.id) ?? {} }));
}
