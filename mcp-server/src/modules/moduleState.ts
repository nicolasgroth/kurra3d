/**
 * @file mcp-server/src/modules/moduleState.ts
 * @description Qué módulos de Kurra Studio están apagados para el servidor MCP. Con la app conectada manda la lista
 * que la app envía por el puente (al conectar y en cada cambio); sin la app valen los `defaultEnabled` del registro
 * (estables activos, experimentales apagados), que el operador puede cambiar con la variable de entorno
 * `KURA_MODULES` (`id=on|off` separados por comas, p. ej. `kura.section-view=off`). Entradas mal formadas o de
 * módulos desconocidos se ignoran con un aviso en stderr que las cita recortadas a 80 caracteres (la variable solo
 * lleva ids y on/off, no secretos).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { defaultDisabledModules, effectiveDisabled, moduleById } from '../../../src/core/modules/moduleQueries';
import { MODULE_ID_PATTERN } from '../../../src/core/modules/moduleTypes';

/** Variable de entorno con los módulos encendidos o apagados sin la app. */
export const MODULES_ENV = 'KURA_MODULES';

const ON = new Set(['on', 'true', '1', 'yes']);
const OFF = new Set(['off', 'false', '0', 'no']);

export interface ModulesEnvResult {
  disabled: string[];
  /** Entradas ignoradas (forma inválida o módulo desconocido). */
  ignored: string[];
}

/** Interpreta `KURA_MODULES`: parte de los apagados por defecto y aplica cada `id=on|off` válido. */
export function parseModulesEnv(value: string | undefined): ModulesEnvResult {
  const disabled = new Set(defaultDisabledModules());
  const ignored: string[] = [];
  for (const raw of (value ?? '').split(',')) {
    const entry = raw.trim();
    if (!entry) continue;
    const eq = entry.indexOf('=');
    const id = (eq > 0 ? entry.slice(0, eq) : '').trim();
    const flag = (eq > 0 ? entry.slice(eq + 1) : '').trim().toLowerCase();
    const known = MODULE_ID_PATTERN.test(id) && moduleById(id) !== undefined;
    if (!known || (!ON.has(flag) && !OFF.has(flag))) {
      ignored.push(entry.slice(0, 80));
      continue;
    }
    if (OFF.has(flag)) disabled.add(id);
    else disabled.delete(id);
  }
  return { disabled: [...disabled], ignored };
}

/** Estado de los módulos del servidor: el de la app conectada o el del entorno. Avisa cada cambio. */
export class ModuleStateChannel {
  private readonly fallback: ReadonlySet<string>;
  private fromUi: ReadonlySet<string> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(envValue: string | undefined = process.env[MODULES_ENV]) {
    const parsed = parseModulesEnv(envValue);
    if (parsed.ignored.length > 0) {
      console.error(`[Kurra-MCP] ${MODULES_ENV}: entradas ignoradas (se espera id=on|off de un módulo conocido): ${parsed.ignored.join(', ')}`);
    }
    this.fallback = effectiveDisabled(parsed.disabled);
  }

  /** Apagados efectivos ahora. */
  disabled(): ReadonlySet<string> {
    return this.fromUi ?? this.fallback;
  }

  /** Quién decide ahora: la app conectada o el servidor (entorno y valores por defecto). */
  source(): 'app' | 'server' {
    return this.fromUi ? 'app' : 'server';
  }

  /** La app conectada envió su lista de apagados (ids desconocidos se ignoran). */
  setFromUi(disabled: readonly string[]): void {
    this.fromUi = effectiveDisabled(disabled);
    this.emit();
  }

  /** La app se desconectó: vuelven a valer los del entorno. */
  clearUi(): void {
    if (this.fromUi === null) return;
    this.fromUi = null;
    this.emit();
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}
