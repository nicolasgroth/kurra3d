/**
 * @file src/store/modules/moduleBehaviorTypes.ts
 * @description Forma del comportamiento de un módulo en el store: manejadores de sus comandos del bus, qué hace cada
 * control de vista y cada acción, y qué se cierra al apagarlo. Se enlaza con su manifiesto por id
 * (`core/modules/registry.ts`); la prueba de paridad exige que cada cosa declarada tenga aquí su enlace.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { RawParams } from '../../core/bus/commandValidation';
import type { TranslationKey } from '../../i18n';
import type { KuraStoreState } from '../storeTypes';

/** Lo que un manejador de módulo recibe del bus (un subconjunto de `CommandBusDeps`). */
export interface ModuleHandlerDeps {
  get: () => KuraStoreState;
}

export type ModuleCommandHandler = (p: RawParams, deps: ModuleHandlerDeps, command: string) => Promise<unknown> | unknown;

export interface ModuleViewControlBehavior {
  /** El control está encendido (botón pulsado). */
  isActive: (state: KuraStoreState) => boolean;
  /** Lo que hacen el botón, la paleta y la tecla. */
  toggle: (state: KuraStoreState) => void;
}

/** Lo que la regla de disponibilidad de una acción puede mirar (lo mismo que el catálogo base). */
export type ModuleActionState = Pick<KuraStoreState, 'objects' | 'selectedIds' | 'groups' | 'busyOperation'> & { layout?: KuraStoreState['layout'] };

export interface ModuleActionBehavior {
  /** Si se puede usar ahora y, si no, por qué (sin regla: siempre disponible). */
  availability?: (state: ModuleActionState) => { enabled: boolean; reason?: TranslationKey };
  /** Qué hace elegir la acción (las de panel solo abren su panel). */
  run?: (state: KuraStoreState) => void;
}

export interface ModuleBehavior {
  handlers?: Readonly<Record<string, ModuleCommandHandler>>;
  viewControls?: Readonly<Record<string, ModuleViewControlBehavior>>;
  actions?: Readonly<Record<string, ModuleActionBehavior>>;
  /** Al apagar el módulo: cierra su vista o su panel si estaban activos. */
  onDisable?: (state: KuraStoreState) => void;
}
