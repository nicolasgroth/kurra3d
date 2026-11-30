/**
 * @file src/core/bus/moduleErrors.ts
 * @description Error `module-disabled` del Command Bus y del servidor MCP, con los mismos parámetros en los dos:
 * `moduleId` (id del registro) y `module` (nombre traducido). El texto dice dónde se enciende: en la app (Ajustes ›
 * Módulos) o, si lo apagó el servidor MCP sin la app conectada, con `KURA_MODULES`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { TranslationKey } from '../../i18n';
import type { ModuleManifest } from '../modules/moduleTypes';
import { CommandError } from './commandErrors';

/** Quién apagó el módulo: el usuario en la app, o el servidor MCP (entorno o valor por defecto). */
export type ModuleDisabledBy = 'app' | 'server';

/** `module-disabled` para un comando o herramienta de `owner`; `translate` da el nombre en el idioma de la respuesta. */
export function moduleDisabledError(
  owner: Pick<ModuleManifest, 'id' | 'name'>,
  translate: (key: TranslationKey) => string,
  by: ModuleDisabledBy = 'app',
): CommandError {
  const key: TranslationKey = by === 'app' ? 'bus.error.moduleDisabled' : 'bus.error.moduleDisabledServer';
  return new CommandError('module-disabled', key, { module: translate(owner.name), moduleId: owner.id });
}
