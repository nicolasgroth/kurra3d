/**
 * @file src/core/modules/moduleQueries.ts
 * @description Consultas puras sobre el registro de módulos: a qué módulo pertenece un comando, herramienta, acción
 * o control de vista; qué módulos quedan apagados (por defecto, por preferencia y por dependencia en `requires`);
 * qué controles de vista, acciones y formas de dividir siguen activos; qué módulo apagado cierra un parámetro de un
 * comando (`commandOptions`); y la conversión entre la lista de apagados y las diferencias que
 * se guardan como preferencia. Cada consulta recibe la lista de módulos (por defecto `MODULES`) para poder probarse
 * con manifiestos de prueba.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { MODULES, type ModuleActionId, type ModuleCommandName } from './registry';
import type {
  ModuleActionContribution,
  ModuleActionGroupId,
  ModuleCommandOptionContribution,
  ModuleManifest,
  ModuleSplitFormContribution,
  ModuleViewControlContribution,
} from './moduleTypes';

type Modules = readonly ModuleManifest[];
const ALL: Modules = MODULES;

export function moduleById(id: string, modules: Modules = ALL): ModuleManifest | undefined {
  return modules.find((m) => m.id === id);
}

export function moduleOfCommand(command: string, modules: Modules = ALL): ModuleManifest | undefined {
  return modules.find((m) => m.contributes.commands?.some((c) => c.name === command));
}

export function moduleOfTool(tool: string, modules: Modules = ALL): ModuleManifest | undefined {
  return modules.find((m) => m.contributes.mcpTools?.some((t) => t.name === tool));
}

export function moduleOfAction(action: string, modules: Modules = ALL): ModuleManifest | undefined {
  return modules.find((m) => m.contributes.actions?.some((a) => a.id === action));
}

export function moduleOfViewControl(id: string, modules: Modules = ALL): ModuleManifest | undefined {
  return modules.find((m) => m.contributes.viewControls?.some((v) => v.id === id));
}

/** Declaración de una acción de módulo (o `undefined` si la acción es del catálogo base). */
export function moduleAction(action: string, modules: Modules = ALL): ModuleActionContribution | undefined {
  for (const m of modules) {
    const found = m.contributes.actions?.find((a) => a.id === action);
    if (found) return found;
  }
  return undefined;
}

/** Declaración de un comando de módulo. */
export function moduleCommand(command: string, modules: Modules = ALL) {
  for (const m of modules) {
    const found = m.contributes.commands?.find((c) => c.name === command);
    if (found) return found;
  }
  return undefined;
}

/** Módulos apagados por defecto (los que tienen `defaultEnabled: false`, como todo experimental). */
export function defaultDisabledModules(modules: Modules = ALL): string[] {
  return modules.filter((m) => !m.defaultEnabled).map((m) => m.id);
}

/**
 * Apagados efectivos: los pedidos (solo ids conocidos) más los que dependen, directa o indirectamente, de un módulo
 * apagado o desconocido en `requires`.
 */
export function effectiveDisabled(disabled: Iterable<string>, modules: Modules = ALL): Set<string> {
  const known = new Set(modules.map((m) => m.id));
  const out = new Set([...disabled].filter((id) => known.has(id)));
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of modules) {
      if (out.has(m.id)) continue;
      if ((m.requires ?? []).some((dep) => out.has(dep) || !known.has(dep))) {
        out.add(m.id);
        changed = true;
      }
    }
  }
  return out;
}

/** Módulos activos que también se apagarían al apagar `id` (para avisar antes). */
export function dependentsToDisable(id: string, disabled: Iterable<string>, modules: Modules = ALL): string[] {
  const before = effectiveDisabled(disabled, modules);
  const after = effectiveDisabled([...before, id], modules);
  return modules.map((m) => m.id).filter((m) => m !== id && after.has(m) && !before.has(m));
}

/** Diferencias respecto de `defaultEnabled` que se guardan como preferencia (`{ id: encendido }`). */
export function overridesFromDisabled(disabled: Iterable<string>, modules: Modules = ALL): Record<string, boolean> {
  const set = new Set(disabled);
  const out: Record<string, boolean> = {};
  for (const m of modules) {
    const enabled = !set.has(m.id);
    if (enabled !== m.defaultEnabled) out[m.id] = enabled;
  }
  return out;
}

/** Apagados pedidos a partir de una preferencia guardada; ids desconocidos y valores no booleanos se ignoran. */
export function disabledFromOverrides(raw: unknown, modules: Modules = ALL): string[] {
  const overrides = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return modules
    .filter((m) => {
      const value = Object.prototype.hasOwnProperty.call(overrides, m.id) ? overrides[m.id] : undefined;
      return typeof value === 'boolean' ? !value : !m.defaultEnabled;
    })
    .map((m) => m.id);
}

/** Controles de vista de los módulos activos, en el orden del registro. */
export function activeViewControls(disabled: ReadonlySet<string>, modules: Modules = ALL): ModuleViewControlContribution[] {
  return modules.filter((m) => !disabled.has(m.id)).flatMap((m) => m.contributes.viewControls ?? []);
}

/** Acciones de los módulos activos que declaran tecla (`shortcut`), en el orden del registro. */
export function activeActionShortcuts(disabled: ReadonlySet<string>, modules: Modules = ALL): ModuleActionContribution[] {
  return modules.filter((m) => !disabled.has(m.id)).flatMap((m) => m.contributes.actions ?? []).filter((a) => a.shortcut);
}

/** Acción de un módulo activo cuya tecla declarada (`shortcut.keys`, p. ej. «Shift+C») es `keys`, si hay una. */
export function actionForKeys(keys: string, disabled: ReadonlySet<string>, modules: Modules = ALL): ModuleActionContribution | undefined {
  const wanted = keys.toLowerCase();
  return activeActionShortcuts(disabled, modules).find((a) => a.shortcut!.keys.toLowerCase() === wanted);
}

/** Control de vista activo que responde a una tecla sola (minúscula), si hay uno. */
export function viewControlForKey(
  key: string,
  disabled: ReadonlySet<string>,
  modules: Modules = ALL,
): ModuleViewControlContribution | undefined {
  return activeViewControls(disabled, modules).find((v) => v.shortcut === key);
}

/**
 * Grupos del menú «Acciones»: la lista base más las acciones de los módulos activos, cada una en su grupo y tras la
 * acción indicada en `after` (al final si no la encuentra).
 */
export function actionGroups<Id extends ModuleActionGroupId, Item extends string>(
  base: ReadonlyArray<{ readonly id: Id; readonly items: readonly Item[] }>,
  disabled: ReadonlySet<string>,
  modules: Modules = ALL,
): Array<{ id: Id; items: Array<Item | ModuleActionId> }> {
  const groups = base.map((g) => ({ id: g.id, items: [...g.items] as Array<Item | ModuleActionId> }));
  for (const m of modules) {
    if (disabled.has(m.id)) continue;
    for (const action of m.contributes.actions ?? []) {
      const group = groups.find((g) => g.id === action.group);
      if (!group) continue;
      const at = action.after ? (group.items as string[]).indexOf(action.after) : -1;
      // Las acciones de los módulos del registro tienen ids `ModuleActionId` (lo derivan sus manifiestos).
      const id = action.id as ModuleActionId;
      if (at >= 0) group.items.splice(at + 1, 0, id);
      else group.items.push(id);
    }
  }
  return groups;
}

/** Acceso declarado de cada comando de módulo. */
export function moduleCommandAccess(modules: Modules = ALL): Record<string, 'read' | 'write'> {
  return Object.fromEntries(modules.flatMap((m) => m.contributes.commands ?? []).map((c) => [c.name, c.access]));
}

/** Comando que ejecuta cada herramienta MCP de módulo. */
export function moduleToolCommands(modules: Modules = ALL): Record<string, string> {
  return Object.fromEntries(modules.flatMap((m) => m.contributes.mcpTools ?? []).map((t) => [t.name, t.command]));
}

/** La acción de módulo se puede ofrecer con estos apagados: su módulo está encendido (un id que ningún módulo declara, no). */
export function isActionEnabledIn(action: ModuleActionId, disabled: ReadonlySet<string>, modules: Modules = ALL): boolean {
  const owner = moduleOfAction(action, modules);
  return owner !== undefined && !disabled.has(owner.id);
}

/** El comando de módulo se puede usar con estos apagados: su módulo está encendido (un nombre que ningún módulo declara, no). */
export function isCommandEnabledIn(command: ModuleCommandName, disabled: ReadonlySet<string>, modules: Modules = ALL): boolean {
  const owner = moduleOfCommand(command, modules);
  return owner !== undefined && !disabled.has(owner.id);
}

/** Formas de dividir de los módulos activos, ordenadas por `order` (a igual orden, la del registro primero). */
export function activeSplitForms(disabled: ReadonlySet<string>, modules: Modules = ALL): ModuleSplitFormContribution[] {
  return modules
    .filter((m) => !disabled.has(m.id))
    .flatMap((m) => m.contributes.splitForms ?? [])
    .map((form, i) => ({ form, i }))
    .sort((a, b) => a.form.order - b.form.order || a.i - b.i)
    .map(({ form }) => form);
}

/** Clave estable de una compuerta por parámetro: `comando:opción` o `comando:opción=valor`. */
export function commandOptionKey(o: ModuleCommandOptionContribution): string {
  return `${o.command}:${o.option}${o.value === undefined ? '' : `=${o.value}`}`;
}

/** La petición usa la opción: el parámetro viene (no `undefined` ni `null`) y, si se pide un valor, es ese. */
function usesOption(params: Readonly<Record<string, unknown>>, o: ModuleCommandOptionContribution): boolean {
  if (!Object.prototype.hasOwnProperty.call(params, o.option)) return false;
  const value = params[o.option];
  if (value === undefined || value === null) return false;
  return o.value === undefined || value === o.value;
}

/**
 * Módulo apagado que cierra un parámetro de `command` presente en `params` (`commandOptions`), o `undefined`. Lo usan
 * el bus de la app y la compuerta del servidor MCP, así responden lo mismo.
 */
export function disabledOptionOwner(
  command: string,
  params: unknown,
  disabled: ReadonlySet<string>,
  modules: Modules = ALL,
): ModuleManifest | undefined {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return undefined;
  const raw = params as Readonly<Record<string, unknown>>;
  return modules.find(
    (m) => disabled.has(m.id) && (m.contributes.commandOptions ?? []).some((o) => o.command === command && usesOption(raw, o)),
  );
}
