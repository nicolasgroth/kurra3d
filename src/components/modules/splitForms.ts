/**
 * @file src/components/modules/splitForms.ts
 * @description Formas del panel de Dividir armadas desde el registro de módulos: cada forma que declara un módulo
 * activo (`splitForms` del manifiesto, ordenadas por `order`) junto con su vista en la interfaz (`splitForms` de
 * `moduleComponents.tsx`). La vista dice cómo se calcula la forma (`compute`: una estrategia del planificador por cama,
 * elegible en «Cómo cortar», el editor de cortes a mano, que se elige en su grupo Automático / A mano, o un editor
 * propio con su propia ejecución, también elegible en «Cómo cortar»), y su ayuda y resumen. El panel no lista formas ni estrategias a mano: agregar una es declarar su manifiesto y su vista; una forma
 * sin vista no se ofrece (y la paridad la rechaza).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type React from 'react';
import type { BedSplitPlan, SplitBed, SplitConnectorOptions } from '../../engine';
import type { SplitJointPanelOptions } from '../../core/bus/splitJointPanelParams';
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
 * Cómo calcula el panel una forma: con una estrategia del planificador por cama (se elige en «Cómo cortar»), con el
 * editor de cortes a mano del panel (se elige en su grupo Automático / A mano) o con su propio editor y su propia
 * ejecución (`custom`, también se elige en «Cómo cortar»): el panel no calcula el plan de la rejilla, muestra el
 * `Editor` de la forma en lugar de los controles que solo sirven a la rejilla y pone su `Footer` como botón principal.
 */
export type SplitFormCompute = { readonly strategy: SplitPlannerStrategy } | { readonly manualCuts: true } | { readonly custom: true };

/** Lo que el panel de Dividir le da al editor y al pie de una forma propia (`compute: { custom: true }`). */
export interface SplitFormPanelProps {
  language: LanguageCode;
  /** Objeto con el que se abrió el panel (`null` sin objetivo). */
  targetId: string | null;
  /** Cama del panel (ejes del usuario) y margen por lado, en mm. */
  bed: SplitBed;
  marginMm: number;
  /** Uniones y marcas elegidas en el panel (las opciones comunes). */
  connector: SplitConnectorOptions | null;
  execute: SplitJointPanelOptions;
  /** Por qué no se puede operar (sin objeto, bloqueado) o `null`. */
  blockedReason: string | null;
  /** Id del texto con que el panel muestra `blockedReason` (para el `aria-describedby` del pie). */
  reasonId: string;
  /** Rastrea un campo numérico con texto inválido (el botón principal espera a que se corrija). */
  trackInvalid: (key: string) => (invalid: boolean) => void;
  invalidBlocked: boolean;
  /** Avisa al panel que el objeto se va a consumir (no se cierra solo por perderlo) y lo cierra al terminar. */
  markConsumed: () => void;
  onClose: () => void;
}

interface SplitFormViewBase {
  /** Ayuda bajo el selector mientras la forma está elegida. */
  help?: TranslationKey;
  /** Resumen del plan vigente bajo la ayuda. */
  Summary?: React.FC<SplitFormSummaryProps>;
}

/**
 * Vista de una forma de dividir en el panel. Una forma propia (`custom`) trae obligatoriamente su `Editor` (reemplaza los
 * controles de la rejilla) y su `Footer` (botón principal); las demás no los llevan: el tipo lo exige.
 */
export type SplitFormView = SplitFormViewBase & (
  | { compute: { readonly strategy: SplitPlannerStrategy }; Editor?: never; Footer?: never }
  | { compute: { readonly manualCuts: true }; Editor?: never; Footer?: never }
  | { compute: { readonly custom: true }; Editor: React.FC<SplitFormPanelProps>; Footer: React.FC<SplitFormPanelProps> }
);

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

/** Formas de «Cómo cortar»: las que se calculan con una estrategia del planificador y las que traen su propio editor. */
export const plannerEntries = (entries: readonly SplitFormEntry[]): SplitFormEntry[] =>
  entries.filter((e) => 'strategy' in e.view.compute || 'custom' in e.view.compute);

/** Forma propia (con su editor y su ejecución) que rige en «Cómo cortar», o `undefined` si rige una del planificador. */
export function customFormEntry(entries: readonly SplitFormEntry[], chosen: string): CustomSplitFormEntry | undefined {
  const entry = chosenPlannerEntry(entries, chosen);
  return entry && isCustomEntry(entry) ? entry : undefined;
}

/** Entrada de una forma propia: su vista trae `Editor` y `Footer` por tipo. */
export type CustomSplitFormEntry = SplitFormEntry & { view: Extract<SplitFormView, { compute: { readonly custom: true } }> };
const isCustomEntry = (entry: SplitFormEntry): entry is CustomSplitFormEntry => 'custom' in entry.view.compute;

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
