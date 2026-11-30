/**
 * @file src/store/modules/moduleBridgeSync.ts
 * @description Lo que el puente MCP de la app envía al servidor sobre los módulos: el mensaje de control con la lista
 * de apagados (al recibir el saludo del servidor) y el aviso de cada cambio. Así el servidor lista solo las
 * herramientas de los módulos activos sin reiniciarse. Solo ids del registro, nunca secretos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { disabledModules, useModuleStore } from './moduleStore';

/** Mensaje de control `modules` del puente (lo valida `uiControlMessageSchema` en el servidor). */
export function modulesBridgeMessage(): { type: 'modules'; disabled: string[] } {
  return { type: 'modules', disabled: [...disabledModules()] };
}

/** Llama a `listener` cada vez que cambia la lista de módulos apagados; devuelve cómo dejar de escuchar. */
export function onDisabledModulesChange(listener: () => void): () => void {
  return useModuleStore.subscribe((state, previous) => {
    if (state.disabled !== previous.disabled) listener();
  });
}
