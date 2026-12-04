/**
 * @file src/store/modules/moduleStore.ts
 * @description Qué módulos están apagados. Es una preferencia del equipo (clave `kura3d-modules` en `localStorage`,
 * vía `preferencesStorage`), nunca parte del proyecto: se guardan solo las diferencias respecto de `defaultEnabled` y
 * una clave corrupta o con ids desconocidos se ignora. `disabled` ya incluye los módulos apagados por dependencia
 * (`requires`). Lo leen el bus, los atajos, la paleta, la barra de vista y el puente MCP. Sin dependencias del store
 * principal: lo que pasa en la escena al apagar un módulo lo hace `moduleActions.ts`. Un cambio hecho en otra pestaña
 * llega por el evento `storage`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';
import { disabledFromOverrides, effectiveDisabled, isActionEnabledIn, overridesFromDisabled } from '../../core/modules/moduleQueries';
import { readStorage, STORAGE_MODULES_KEY, writeStorage } from '../preferencesStorage';
import { isModuleActionId } from '../../core/modules/registry';
import type { ActionId } from '../actionsCatalog';

export interface ModuleStoreState {
  /** Apagados que pidió el usuario (o por defecto). */
  requested: readonly string[];
  /** Apagados efectivos: los pedidos más los que dependen de uno apagado. */
  disabled: ReadonlySet<string>;
}

/** Lee la preferencia guardada; sin clave, con JSON roto o con valores raros vale el estado por defecto. */
export function loadRequestedDisabled(): string[] {
  const raw = readStorage(STORAGE_MODULES_KEY);
  if (!raw) return disabledFromOverrides({});
  try {
    return disabledFromOverrides(JSON.parse(raw));
  } catch {
    return disabledFromOverrides({});
  }
}

function stateFor(requested: readonly string[]): ModuleStoreState {
  return { requested: [...requested], disabled: effectiveDisabled(requested) };
}

export const useModuleStore = create<ModuleStoreState>(() => stateFor(loadRequestedDisabled()));

/** Pide encender o apagar un módulo y guarda la diferencia como preferencia. Devuelve el estado nuevo. */
export function setRequestedModule(id: string, enabled: boolean): ModuleStoreState {
  const state = useModuleStore.getState();
  // Sin cambio no hay estado nuevo (ni aviso a quien escucha, como el puente MCP).
  if (state.requested.includes(id) !== enabled) return state;
  const current = new Set(state.requested);
  if (enabled) current.delete(id);
  else current.add(id);
  const next = stateFor([...current]);
  useModuleStore.setState(next);
  const overrides = overridesFromDisabled(next.requested);
  writeStorage(STORAGE_MODULES_KEY, Object.keys(overrides).length > 0 ? JSON.stringify(overrides) : null);
  return next;
}

/** Vuelve a leer la preferencia guardada (otra pestaña la cambió). Sin cambio no hay estado nuevo. */
export function reloadModulePreferences(): void {
  const requested = loadRequestedDisabled();
  const current = useModuleStore.getState().requested;
  if (requested.length === current.length && requested.every((id) => current.includes(id))) return;
  useModuleStore.setState(stateFor(requested));
}

/** Sigue los cambios de la preferencia hechos en otra pestaña (evento `storage`); `null` es «se borró todo». */
export function followOtherTabs(target: Pick<Window, 'addEventListener'>): void {
  target.addEventListener('storage', (event) => {
    const key = (event as StorageEvent).key;
    if (key === STORAGE_MODULES_KEY || key === null) reloadModulePreferences();
  });
}

if (typeof window !== 'undefined') followOtherTabs(window);

export function isModuleEnabled(id: string): boolean {
  return !useModuleStore.getState().disabled.has(id);
}

export const disabledModules = (): ReadonlySet<string> => useModuleStore.getState().disabled;

/**
 * Una acción se puede ofrecer: es del catálogo base o su módulo está encendido. Para quien abre la acción de un módulo
 * fuera del menú y la paleta (un aviso con «Ver encaje», un acceso del inspector), que ya filtran solos.
 */
export function isModuleActionEnabled(actionId: ActionId): boolean {
  return !isModuleActionId(actionId) || isActionEnabledIn(actionId, disabledModules());
}

/** Hook: apagados efectivos (se vuelve a pintar al encender o apagar un módulo). */
export const useDisabledModules = (): ReadonlySet<string> => useModuleStore((s) => s.disabled);
