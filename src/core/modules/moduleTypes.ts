/**
 * @file src/core/modules/moduleTypes.ts
 * @description Forma del manifiesto de un módulo de Kurra Studio: datos puros (sin funciones ni componentes) que
 * declaran qué aporta una funcionalidad a cada capa (acciones del menú, comandos del bus, herramientas MCP y
 * controles de vista, formas de dividir y compuertas por parámetro de un comando). Mismos campos de identidad y misma clave `contributes` que las extensiones
 * (`docs/EXTENSIONES.md`), con los textos por clave i18n. Lo leen `core/commands` (contrato puro), el store, la
 * interfaz y el servidor MCP; por eso aquí no se importa el motor, la escena ni nada de interfaz.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { TranslationKey } from '../../i18n';

/**
 * Grupos del menú «Acciones» donde un módulo puede inscribir una acción. `ACTION_GROUPS` (`store/actionsCatalog.ts`)
 * solo usa estos ids (`satisfies`) y una prueba exige que sean exactamente los mismos.
 */
export const MODULE_ACTION_GROUPS = ['prepare', 'mesh', 'organize', 'position', 'analyze'] as const;
export type ModuleActionGroupId = (typeof MODULE_ACTION_GROUPS)[number];

/** Estado de madurez: un módulo experimental nace apagado. */
export type ModuleStatus = 'stable' | 'experimental';

/** Acción del menú «Acciones» que aporta el módulo. */
export interface ModuleActionContribution {
  id: string;
  group: ModuleActionGroupId;
  /** Id de la acción tras la cual se inserta; sin él (o si no está en el grupo) va al final. */
  after?: string;
  label: TranslationKey;
  /** Tooltip propio cuando está disponible (sin él, el menú muestra el rótulo). */
  tip?: TranslationKey;
  /** Palabras extra para la búsqueda en la paleta (sinónimos de uso, no del rótulo). */
  keywords?: string;
  /**
   * Tecla de la acción (`keys`: solo `Shift+<letra mayúscula>`, p. ej. «Shift+C», sin chocar con `CORE_SHIFT_KEYS` ni con
   * otro módulo; lo valida la paridad): con el módulo activo y algo elegido, la abre como el menú. `label` se muestra en
   * el menú y la paleta; `helpLabel`, el texto de su fila en la ayuda de atajos (sin él no se lista ahí).
   */
  shortcut?: { label: string; keys: string; helpLabel?: TranslationKey };
  /** Opciones en el panel contextual: sobre un objeto o sobre la escena. */
  panel?: { title: TranslationKey; scope: 'object' | 'scene' };
  /** Operación asíncrona del motor: no se ofrece mientras corre otra. */
  engine?: boolean;
}

/** Comando del Command Bus que aporta el módulo. */
export interface ModuleCommandContribution {
  name: string;
  access: 'read' | 'write';
  /** `false` si no cambia la escena (no se bloquea durante una operación ni un arrastre). */
  sceneWrite: boolean;
}

/** Herramienta MCP (`kura_*`) que aporta el módulo y el comando del bus que ejecuta. */
export interface ModuleToolContribution {
  name: `kura_${string}`;
  command: string;
}

/** Control de la barra de vista (con su entrada en la paleta y su tecla). */
export interface ModuleViewControlContribution {
  id: string;
  /** Rótulo de la entrada en la paleta de comandos. */
  label: TranslationKey;
  /** Tecla sola (minúscula) que alterna el control. */
  shortcut?: string;
  /** Texto de la tecla en la ayuda de atajos (sin él, la tecla no se lista ahí). */
  helpLabel?: TranslationKey;
  /** Palabras extra para la búsqueda en la paleta. */
  keywords: string;
}

/**
 * Forma de dividir que el módulo suma al panel de «Dividir para imprimir» (`kura.split`): el selector de forma lee
 * estas entradas del registro, ordenadas por `order`, y la interfaz enlaza cada `id` con su vista.
 */
export interface ModuleSplitFormContribution {
  id: string;
  label: TranslationKey;
  /** Posición en el selector (menor primero). */
  order: number;
}

/**
 * Compuerta por parámetro: un comando (de este módulo o de uno que requiere) que recibe `option` (con el valor
 * `value`, si se da) responde `module-disabled` nombrando a este módulo mientras esté apagado.
 */
export interface ModuleCommandOptionContribution {
  command: string;
  option: string;
  value?: string;
}

export interface ModuleContributions {
  actions?: readonly ModuleActionContribution[];
  commands?: readonly ModuleCommandContribution[];
  mcpTools?: readonly ModuleToolContribution[];
  viewControls?: readonly ModuleViewControlContribution[];
  splitForms?: readonly ModuleSplitFormContribution[];
  commandOptions?: readonly ModuleCommandOptionContribution[];
}

/** Manifiesto de un módulo: identidad, estado por defecto y lo que aporta. */
export interface ModuleManifest {
  /** Forma `autor.nombre` (como las extensiones): `kura.section-view`. */
  id: string;
  name: TranslationKey;
  description: TranslationKey;
  /** Semver, por paridad con las extensiones. */
  version: string;
  status: ModuleStatus;
  /** Un módulo experimental nace apagado (`false`). */
  defaultEnabled: boolean;
  /** Módulos de los que depende: si uno se apaga, este también. */
  requires?: readonly string[];
  contributes: ModuleContributions;
}

/** Formato del id de un módulo: `autor.nombre`, minúsculas, dígitos y guiones. */
export const MODULE_ID_PATTERN = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/;
