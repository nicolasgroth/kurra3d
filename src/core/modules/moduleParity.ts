/**
 * @file src/core/modules/moduleParity.ts
 * @description Comprobación pura de paridad entre los manifiestos de módulos y sus enlaces en cada capa: un comando
 * sin manejador en el bus, una herramienta sin registro en el servidor MCP, una acción sin ejecutor, un panel sin
 * componente, una acción sin icono o un control de vista sin comportamiento o sin componente (y al revés: un enlace
 * que ningún manifiesto declara) se informan como problemas. También revisa que cada manifiesto sea coherente (id,
 * estado, herramientas que apuntan a comandos propios, dependencias conocidas, teclas que no chocan con las del
 * núcleo ni entre módulos). Las pruebas de cada capa la llaman con sus enlaces reales.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { MODULE_ID_PATTERN, type ModuleManifest } from './moduleTypes';

/** Capas que enlazan algo declarado en el manifiesto. */
export type ModuleBindingLayer = 'commands' | 'tools' | 'actions' | 'actionIcons' | 'panels' | 'viewControls';

export interface ManifestCheckOptions {
  /** Teclas sueltas que ya usa el núcleo: un control de vista de módulo no puede tomar ninguna. */
  reservedKeys?: Iterable<string>;
}

/** Lo que una capa enlaza, por id de módulo. */
export type ModuleBindings = Partial<Record<ModuleBindingLayer, Readonly<Record<string, readonly string[]>>>>;

function declared(m: ModuleManifest, layer: ModuleBindingLayer): string[] {
  const c = m.contributes;
  switch (layer) {
    case 'commands':
      return (c.commands ?? []).map((x) => x.name);
    case 'tools':
      return (c.mcpTools ?? []).map((x) => x.name);
    case 'actions':
    case 'actionIcons':
      return (c.actions ?? []).map((x) => x.id);
    case 'panels':
      return (c.actions ?? []).filter((x) => x.panel).map((x) => x.id);
    case 'viewControls':
      return (c.viewControls ?? []).map((x) => x.id);
  }
}

/** Problemas de forma de cada manifiesto (independientes de las capas). */
export function manifestProblems(modules: readonly ModuleManifest[], options: ManifestCheckOptions = {}): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  const reserved = new Set(options.reservedKeys ?? []);
  const keyOwner = new Map<string, string>();
  for (const m of modules) {
    for (const control of m.contributes.viewControls ?? []) {
      const key = control.shortcut;
      if (key === undefined) continue;
      if (!/^[a-z0-9]$/.test(key)) out.push(`${m.id}: la tecla «${key}» de ${control.id} no es una letra minúscula o un dígito`);
      else if (reserved.has(key)) out.push(`${m.id}: la tecla «${key}» de ${control.id} choca con un atajo del núcleo`);
      else if (keyOwner.has(key)) out.push(`${m.id}: la tecla «${key}» de ${control.id} ya la usa ${keyOwner.get(key)}`);
      else keyOwner.set(key, control.id);
    }
  }
  for (const m of modules) {
    if (!MODULE_ID_PATTERN.test(m.id)) out.push(`${m.id}: id no tiene la forma autor.nombre`);
    if (ids.has(m.id)) out.push(`${m.id}: id repetido`);
    ids.add(m.id);
    if (m.status === 'experimental' && m.defaultEnabled) out.push(`${m.id}: un módulo experimental nace apagado`);
    const commands = new Set((m.contributes.commands ?? []).map((c) => c.name));
    for (const tool of m.contributes.mcpTools ?? []) {
      if (!commands.has(tool.command)) out.push(`${m.id}: la herramienta ${tool.name} apunta a un comando que el módulo no declara (${tool.command})`);
    }
  }
  for (const m of modules) {
    for (const dep of m.requires ?? []) if (!ids.has(dep)) out.push(`${m.id}: requiere un módulo desconocido (${dep})`);
  }
  return out;
}

/**
 * Diferencias entre lo declarado y lo enlazado en cada capa de `bindings` (las capas ausentes no se revisan).
 * Lista vacía = paridad completa.
 */
export function moduleParityProblems(modules: readonly ModuleManifest[], bindings: ModuleBindings, options: ManifestCheckOptions = {}): string[] {
  const out = manifestProblems(modules, options);
  const known = new Set(modules.map((m) => m.id));
  for (const [layer, byModule] of Object.entries(bindings) as Array<[ModuleBindingLayer, Readonly<Record<string, readonly string[]>>]>) {
    for (const id of Object.keys(byModule)) {
      if (!known.has(id)) out.push(`${layer}: enlaces de un módulo sin manifiesto (${id})`);
    }
    for (const m of modules) {
      const want = new Set(declared(m, layer));
      const have = new Set(byModule[m.id] ?? []);
      for (const name of want) if (!have.has(name)) out.push(`${m.id}: ${layer} «${name}» declarado sin enlace`);
      for (const name of have) if (!want.has(name)) out.push(`${m.id}: ${layer} «${name}» enlazado sin declarar en el manifiesto`);
    }
  }
  return out;
}
