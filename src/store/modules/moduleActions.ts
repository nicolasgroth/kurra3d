/**
 * @file src/store/modules/moduleActions.ts
 * @description Encender o apagar un módulo desde la interfaz: guarda la preferencia (`moduleStore`) y, para cada
 * módulo que queda apagado (el pedido y los que dependen de él), cierra lo suyo que estaba activo en la escena: su
 * vista (`onDisable`) o su panel contextual. Devuelve los dependientes apagados de paso, para avisar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { moduleOfAction } from '../../core/modules/moduleQueries';
import type { KuraModuleId } from '../../core/modules/registry';
import { useKuraStore } from '../useKuraStore';
import { MODULE_BEHAVIORS } from './moduleBehaviors';
import { setRequestedModule, useModuleStore } from './moduleStore';

export interface ModuleToggleResult {
  /** Módulos que se apagaron además del pedido (dependían de él). */
  alsoDisabled: string[];
}

export function setModuleEnabled(id: string, enabled: boolean): ModuleToggleResult {
  const before = useModuleStore.getState().disabled;
  const after = setRequestedModule(id, enabled).disabled;
  const turnedOff = [...after].filter((m) => !before.has(m));
  const state = useKuraStore.getState();
  for (const m of turnedOff) MODULE_BEHAVIORS[m as KuraModuleId]?.onDisable?.(state);
  const action = state.activeAction;
  const owner = action ? moduleOfAction(action) : undefined;
  if (owner && turnedOff.includes(owner.id)) state.setActiveAction(null);
  return { alsoDisabled: turnedOff.filter((m) => m !== id) };
}
