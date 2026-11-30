/**
 * @file src/store/modules/moduleActions.ts
 * @description Encender o apagar un módulo desde la interfaz: guarda la preferencia (`moduleStore`). Cada vez que un
 * módulo queda apagado (el pedido, los que dependen de él o uno apagado en otra pestaña) se cierra lo suyo que estaba
 * activo en la escena: su vista (`onDisable`) o su panel contextual. Devuelve los dependientes apagados de paso,
 * para avisar. Se carga al iniciar la app con Ajustes (`Dialogs` → `SettingsModal` → `ModulesSettings`).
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

/** Cierra en la escena lo de cada módulo que acaba de apagarse: su vista y su panel contextual. */
function closeTurnedOff(turnedOff: readonly string[]): void {
  if (turnedOff.length === 0) return;
  const state = useKuraStore.getState();
  for (const m of turnedOff) MODULE_BEHAVIORS[m as KuraModuleId]?.onDisable?.(state);
  const action = state.activeAction;
  const owner = action ? moduleOfAction(action) : undefined;
  if (owner && turnedOff.includes(owner.id)) state.setActiveAction(null);
}

// Vale para el interruptor de esta pestaña y para los cambios que llegan de otra (evento `storage`).
useModuleStore.subscribe((next, previous) => {
  if (next.disabled !== previous.disabled) closeTurnedOff([...next.disabled].filter((m) => !previous.disabled.has(m)));
});

export function setModuleEnabled(id: string, enabled: boolean): ModuleToggleResult {
  const before = useModuleStore.getState().disabled;
  const after = setRequestedModule(id, enabled).disabled;
  return { alsoDisabled: [...after].filter((m) => !before.has(m) && m !== id) };
}
