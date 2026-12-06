/**
 * @file src/store/modules/moduleBehaviors.ts
 * @description Enlace en el store de cada módulo del registro: su comportamiento (`ModuleBehavior`) por id y los
 * manejadores del bus de todos los módulos. `MODULE_HANDLERS` es `Record<ModuleCommandName, …>`: un comando declarado
 * en un manifiesto sin manejador no compila. Las consultas de acciones y controles de vista que usan la interfaz y
 * los atajos están aquí para que no dependan de cada módulo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { moduleOfAction, moduleOfViewControl } from '../../core/modules/moduleQueries';
import type { KuraModuleId, ModuleCommandName } from '../../core/modules/registry';
import type { KuraStoreState } from '../storeTypes';
import type { ModuleActionBehavior, ModuleBehavior, ModuleCommandHandler, ModuleViewControlBehavior } from './moduleBehaviorTypes';
import { FIT_CHECK_BEHAVIOR, FIT_CHECK_HANDLERS } from './fitCheck/fitCheckBehavior';
import { SECTION_VIEW_BEHAVIOR, SECTION_VIEW_HANDLERS } from './sectionView/sectionViewBehavior';
import { SPLIT_BEHAVIOR, SPLIT_HANDLERS } from './split/splitBehavior';
import { SPLIT_MANUAL_BEHAVIOR, SPLIT_NATURAL_BEHAVIOR } from './split/splitFormsBehavior';
import { SPLIT_ZONES_BEHAVIOR, SPLIT_ZONES_HANDLERS } from './splitZones/splitZonesBehavior';
import { DETAIL_BEHAVIOR, DETAIL_HANDLERS } from './detail/detailBehavior';

/** Comportamiento de cada módulo del registro. */
export const MODULE_BEHAVIORS: Readonly<Record<KuraModuleId, ModuleBehavior>> = {
  'kura.section-view': SECTION_VIEW_BEHAVIOR,
  'kura.fit-check': FIT_CHECK_BEHAVIOR,
  'kura.split': SPLIT_BEHAVIOR,
  'kura.split-manual': SPLIT_MANUAL_BEHAVIOR,
  'kura.split-natural': SPLIT_NATURAL_BEHAVIOR,
  'kura.split-zones': SPLIT_ZONES_BEHAVIOR,
  'kura.detail': DETAIL_BEHAVIOR,
};

/** Manejadores del bus de todos los módulos (el bus comprueba antes que el módulo dueño esté activo). */
export const MODULE_HANDLERS: Readonly<Record<ModuleCommandName, ModuleCommandHandler>> = {
  ...SECTION_VIEW_HANDLERS,
  ...FIT_CHECK_HANDLERS,
  ...SPLIT_HANDLERS,
  ...SPLIT_ZONES_HANDLERS,
  ...DETAIL_HANDLERS,
};

/** Comportamiento de un control de vista de módulo. */
export function viewControlBehavior(id: string): ModuleViewControlBehavior | undefined {
  const owner = moduleOfViewControl(id);
  return owner ? MODULE_BEHAVIORS[owner.id as KuraModuleId]?.viewControls?.[id] : undefined;
}

/** Alterna un control de vista de módulo (botón, paleta o tecla). */
export function runViewControl(id: string, state: KuraStoreState): void {
  viewControlBehavior(id)?.toggle(state);
}

/** Comportamiento de una acción de módulo. */
export function moduleActionBehavior(id: string): ModuleActionBehavior | undefined {
  const owner = moduleOfAction(id);
  return owner ? MODULE_BEHAVIORS[owner.id as KuraModuleId]?.actions?.[id] : undefined;
}
