/**
 * @file src/components/modules/splitForms.ts
 * @description Formas del panel de Dividir armadas desde el registro de módulos: cada forma que declara un módulo
 * activo (`splitForms` del manifiesto, ordenadas por `order`) junto con su vista en la interfaz (`splitForms` de
 * `moduleComponents.tsx`). La vista dice cómo se calcula la forma (`compute`: una estrategia del planificador por cama,
 * elegible en «Cómo cortar», o el editor de cortes a mano, que se elige en su grupo Automático / A mano), y su ayuda y
 * resumen. El panel no lista formas ni estrategias a mano: agregar una es declarar su manifiesto y su vista; una forma
 * sin vista no se ofrece (y la paridad la rechaza).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type React from 'react';
import type { BedSplitPlan } from '../../engine';
import type { TranslationKey } from '../../i18n';
import { activeSplitForms } from '../../core/modules/moduleQueries';
import { MODULES } from '../../core/modules/registry';
import type { ModuleManifest, ModuleSplitFormContribution } from '../../core/modules/moduleTypes';
import { DEFAULT_SPLIT_STRATEGY, type SplitPlannerStrategy } from '../../core/bus/splitStrategies';
import type { LanguageCode } from '../../types/kura';

export interface SplitFormSummaryProps {
  language: LanguageCode;
  /** Plan vigente (o `null` mientras se calcula). */
  plan: BedSplitPlan | null;
}

/**
 * Cómo calcula el panel una forma: con una estrategia del planificador por cama (se elige en «Cómo cortar») o con el
 * editor de cortes a mano del panel (se elige en su grupo Automático / A mano).
 */
export type SplitFormCompute = { readonly strategy: SplitPlannerStrategy } | { readonly manualCuts: true };

/** Vista de una forma de dividir en el panel. */
export interface SplitFormView {
  compute: SplitFormCompute;
  /** Ayuda bajo el selector mientras la forma está elegida. */
  help?: TranslationKey;
  /** Resumen del plan vigente bajo la ayuda. */
  Summary?: React.FC<SplitFormSummaryProps>;
}

export interface SplitFormEntry {
  form: ModuleSplitFormContribution;
  view: SplitFormView;
}

/** Busca la vista de una forma por id (la de `moduleComponents.tsx`, o la de una prueba). */
export type SplitFormViews = (id: string) => SplitFormView | undefined;

/** Formas activas con su vista, en orden. Una forma sin vista no se sabe calcular: no se ofrece. */
export function splitFormEntries(
  disabled: ReadonlySet<string>,
  views: SplitFormViews,
  modules: readonly ModuleManifest[] = MODULES,
): SplitFormEntry[] {
  return activeSplitForms(disabled, modules).flatMap((form) => {
    const view = views(form.id);
    return view ? [{ form, view }] : [];
  });
}

/** Formas de «Cómo cortar»: las que se calculan con una estrategia del planificador. */
export const plannerEntries = (entries: readonly SplitFormEntry[]): SplitFormEntry[] =>
  entries.filter((e) => 'strategy' in e.view.compute);

/** Alguna forma activa se edita con los cortes a mano del panel. */
export const hasManualCutsForm = (entries: readonly SplitFormEntry[]): boolean =>
  entries.some((e) => 'manualCuts' in e.view.compute);

/**
 * Forma de «Cómo cortar» que rige: la elegida si sigue activa; si no (su módulo se apagó), la primera del selector,
 * la misma que el selector muestra elegida.
 */
export function chosenPlannerEntry(entries: readonly SplitFormEntry[], chosen: string): SplitFormEntry | undefined {
  const choices = plannerEntries(entries);
  return choices.find((e) => e.form.id === chosen) ?? choices[0];
}

/** Estrategia con la que se calcula el plan: la de la forma que rige (sin ninguna, la rejilla). */
export function plannerStrategyOf(entries: readonly SplitFormEntry[], chosen: string): SplitPlannerStrategy {
  const compute = chosenPlannerEntry(entries, chosen)?.view.compute;
  return compute && 'strategy' in compute ? compute.strategy : DEFAULT_SPLIT_STRATEGY;
}
