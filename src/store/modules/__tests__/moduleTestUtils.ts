/**
 * @file src/store/modules/__tests__/moduleTestUtils.ts
 * @description Ayudas compartidas por las pruebas de módulos del store: ejecutar un comando por el bus como lo haría
 * un origen (`mcp` por defecto), la preferencia de módulos en un `localStorage` en memoria (el entorno de pruebas es
 * Node) que se limpia antes y después de cada prueba junto con el store, y las rutas de un documento `.kura` que
 * guardan estado de un módulo (para comprobar que no se filtra al proyecto), y encender módulos experimentales en un
 * bloque de pruebas (`useModulesOn`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, vi } from 'vitest';
import type { KuraCommandRequest } from '../../../types/kura';
import type { CommandBusResponse } from '../../commandBus';
import { STORAGE_MODULES_KEY } from '../../preferencesStorage';
import { resetStore, store } from '../../__tests__/storeTestUtils';
import { reloadModulePreferences, setRequestedModule } from '../moduleStore';
import { MODULES } from '../../../core/modules/registry';
import type { ModuleManifest } from '../../../core/modules/moduleTypes';

/** Ejecuta `command` por el bus del store desde `source`. */
export const runCommand = (command: string, params: Record<string, unknown>, source: 'ui' | 'mcp' | 'ai' = 'mcp') =>
  store().executeCommand({ id: `t_${command}`, command: command as KuraCommandRequest['command'], params }, source) as Promise<CommandBusResponse>;

/** `localStorage` en memoria y preferencia de módulos y store limpios en cada prueba del archivo que lo llama. */
export function useModuleTestEnvironment(): void {
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, String(v)),
    removeItem: (k: string) => void memory.delete(k),
  });
  beforeEach(async () => {
    localStorage.removeItem(STORAGE_MODULES_KEY);
    reloadModulePreferences();
    await resetStore();
  });
  afterEach(() => {
    localStorage.removeItem(STORAGE_MODULES_KEY);
    reloadModulePreferences();
  });
}

/** Valor por defecto del módulo `id` en el registro (apagado si no existe). */
const defaultEnabledOf = (id: string): boolean =>
  (MODULES as readonly ModuleManifest[]).find((m) => m.id === id)?.defaultEnabled ?? false;

/**
 * Enciende los módulos `ids` (p. ej. una forma experimental de Dividir) antes de cada prueba del archivo o bloque que
 * lo llama, y los vuelve a su valor por defecto después.
 */
export function useModulesOn(...ids: string[]): void {
  beforeEach(() => {
    for (const id of ids) setRequestedModule(id, true);
  });
  afterEach(() => {
    for (const id of ids) setRequestedModule(id, defaultEnabledOf(id));
  });
}

/**
 * Rutas del documento con estado del módulo `id`: claves que hablan de módulos (`modules`, `disabledModules`…) o
 * valores con el id o la clave de la preferencia. Recorre el documento decodificado (no los bytes comprimidos).
 */
export function moduleStateIn(id: string, value: unknown, path = ''): string[] {
  if (ArrayBuffer.isView(value) || value === null || typeof value !== 'object') {
    return typeof value === 'string' && (value === id || value.includes(STORAGE_MODULES_KEY)) ? [path] : [];
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const here = path ? `${path}.${key}` : key;
    return [...(/module/i.test(key) || key === id ? [here] : []), ...moduleStateIn(id, child, here)];
  });
}
