/**
 * @file src/store/modules/moduleBehaviorTypes.ts
 * @description Forma del comportamiento de un módulo en el store: manejadores de sus comandos del bus, qué hace cada
 * control de vista y cada acción, el lector de cada parámetro que cierra y qué se cierra al apagarlo. Se enlaza con su manifiesto por id
 * (`core/modules/registry.ts`); la prueba de paridad exige que cada cosa declarada tenga aquí su enlace.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { RawParams } from '../../core/bus/commandValidation';
import type { EngineTaskArgs, EngineTaskName, EngineTaskResult } from '../../core/operations/engineTasks';
import type { SceneChange } from '../../core/operations/operationTypes';
import type { TranslationKey } from '../../i18n';
import type { SceneObject } from '../../types/kura';
import type { KuraStoreState } from '../storeTypes';

/**
 * Escritura de escena de un módulo, con las mismas piezas que los slices: toma el bloqueo de operaciones
 * (`runExclusive`; si hay otra en curso, error `busy`), corre la tarea del motor (`runEngine`, cancelable), comprueba
 * que `inputs` sigan vigentes (`assertCurrent`) y aplica el cambio que arma `apply` en un solo paso de historial
 * (`commitChange`), con sus avisos. Si algo falla la escena queda igual y el error sube al bus.
 */
export type ModuleSceneWrite = <N extends EngineTaskName>(
  operation: string,
  inputs: SceneObject[],
  task: N,
  args: EngineTaskArgs<N>,
  apply: (result: EngineTaskResult<N>) => { change: SceneChange; select?: string[] },
) => Promise<EngineTaskResult<N>>;

/** Lo que un manejador de módulo recibe del bus (un subconjunto de `CommandBusDeps`). */
export interface ModuleHandlerDeps {
  get: () => KuraStoreState;
  /** Escritura de escena (la pone el store; un bus de prueba sin store no la tiene). */
  runSceneWrite?: ModuleSceneWrite;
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

/**
 * Lector de un parámetro que el módulo cierra con `commandOptions` (clave `comando:opción[=valor]`): valida el valor
 * como lo hace el comando y lanza el mismo error tipado si no sirve. Es el enlace que la paridad exige por compuerta.
 */
export type ModuleOptionReader = (p: RawParams) => unknown;

export interface ModuleBehavior {
  handlers?: Readonly<Record<string, ModuleCommandHandler>>;
  /** Lector de cada parámetro que el módulo cierra (`commandOptions` del manifiesto). */
  commandOptions?: Readonly<Record<string, ModuleOptionReader>>;
  viewControls?: Readonly<Record<string, ModuleViewControlBehavior>>;
  actions?: Readonly<Record<string, ModuleActionBehavior>>;
  /** Al apagar el módulo: cierra su vista o su panel si estaban activos. */
  onDisable?: (state: KuraStoreState) => void;
}
