/**
 * @file src/core/modules/registry.ts
 * @description Registro de módulos de Kurra Studio: la lista de manifiestos y los tipos que se derivan de ella
 * (ids de módulos, comandos, herramientas, acciones y controles de vista). `KuraCommandName` y `ActionId` suman
 * estos ids, así que siguen siendo uniones exactas comprobadas en compilación. Agregar un módulo es agregar su
 * manifiesto aquí; las consultas puras están en `moduleQueries.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleActionContribution, ModuleContributions, ModuleManifest } from './moduleTypes';
import { FIT_CHECK_MANIFEST } from './fitCheck/manifest';
import { SECTION_VIEW_MANIFEST } from './sectionView/manifest';
import { SPLIT_MANIFEST } from './split/manifest';
import { SPLIT_MANUAL_MANIFEST } from './splitManual/manifest';
import { SPLIT_NATURAL_MANIFEST } from './splitNatural/manifest';
import { SPLIT_ZONES_MANIFEST } from './splitZones/manifest';
import { DETAIL_MANIFEST } from './detail/manifest';

/** Todos los módulos del producto, en el orden en que se muestran en Ajustes (cada forma de Dividir tras Dividir). */
export const MODULES = [
  SECTION_VIEW_MANIFEST,
  FIT_CHECK_MANIFEST,
  SPLIT_MANIFEST,
  SPLIT_MANUAL_MANIFEST,
  SPLIT_NATURAL_MANIFEST,
  SPLIT_ZONES_MANIFEST,
  DETAIL_MANIFEST,
] as const satisfies readonly ModuleManifest[];

type Contributions = (typeof MODULES)[number]['contributes'];
/** Elementos que los módulos declaran en la lista `K` de `contributes` (unión exacta). */
type Contributed<K extends keyof ModuleContributions> = Contributions extends infer C
  ? C extends { readonly [P in K]: readonly (infer E)[] } ? E : never
  : never;

/** Campo `F` de cada elemento de la unión `T` (distributivo: `never` da `never`). */
type Field<T, F extends string> = T extends { readonly [P in F]: infer V } ? V : never;

export type KuraModuleId = (typeof MODULES)[number]['id'];
export type ModuleCommandName = Field<Contributed<'commands'>, 'name'>;
export type ModuleToolName = Field<Contributed<'mcpTools'>, 'name'>;
export type ModuleActionId = Field<Contributed<'actions'>, 'id'>;
export type ModuleViewControlId = Field<Contributed<'viewControls'>, 'id'>;
export type ModuleSplitFormId = Field<Contributed<'splitForms'>, 'id'>;

/** Acciones que declaran los módulos del registro. */
export const MODULE_ACTIONS: readonly ModuleActionContribution[] = MODULES.flatMap(
  (m): readonly ModuleActionContribution[] => (m.contributes as ModuleContributions).actions ?? [],
);

const MODULE_ACTION_IDS: ReadonlySet<string> = new Set(MODULE_ACTIONS.map((a) => a.id));

/** Comprobación en ejecución (no un cast) de que un id es de una acción de módulo. */
export function isModuleActionId(id: string): id is ModuleActionId {
  return MODULE_ACTION_IDS.has(id);
}
