/**
 * @file src/store/modules/moduleBehaviorTypes.ts
 * @description Forma del comportamiento de un módulo en el store: manejadores de sus comandos del bus, qué hace cada
 * control de vista y cada acción, y qué se cierra al apagarlo. Se enlaza con su manifiesto por id (`core/modules/registry.ts`);
 * la prueba de paridad exige que cada cosa declarada tenga aquí su enlace. Los parámetros que un módulo cierra
 * (`commandOptions`) no tienen enlace aquí: los lee el comando como siempre (ver `__tests__/commandOptionReads.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { RawParams } from '../../core/bus/commandValidation';
import type { ModuleCommandName } from '../../core/modules/registry';
import type { EngineTaskArgs, EngineTaskName, EngineTaskResult } from '../../core/operations/engineTasks';
import type { SceneChange } from '../../core/operations/operationTypes';
import type { TranslationKey } from '../../i18n';
import type { KuraCommandRequest, SceneObject } from '../../types/kura';
import type { KuraStoreState } from '../storeTypes';

/**
 * Escritura de escena de un módulo, con las mismas piezas que los slices: toma el bloqueo de operaciones
 * (`runExclusive`; si hay otra en curso, error `busy`), corre la tarea del motor (`runEngine`, cancelable), comprueba
 * que `inputs` sigan vigentes (`assertCurrent`) y aplica el cambio que arma `apply` en un solo paso de historial
 * (`commitChange`), con sus avisos. Si `apply` devuelve `null` (la operación no cambió nada, p. ej. Detallar sin nada
 * que detallar) no hay paso de historial ni avisos: los avisos que se muestran son los del cambio (`change.warnings`),
 * y sin cambio no hay de dónde sacarlos sin conocer la forma de cada tarea. El módulo que quiera informar algo sin
 * cambio lo devuelve en su respuesta (Detallar: `warnings` de su informe). Si algo falla la escena queda igual y el
 * error sube al bus.
 */
export type ModuleSceneWrite = <N extends EngineTaskName>(
  operation: string,
  inputs: SceneObject[],
  task: N,
  args: EngineTaskArgs<N>,
  apply: (result: EngineTaskResult<N>) => { change: SceneChange; select?: string[] } | null,
  /** Resultado ya calculado con estas mismas entradas: se aplica sin volver a correr la tarea. */
  ready?: EngineTaskResult<N>,
) => Promise<EngineTaskResult<N>>;

/** Lo que un manejador de módulo recibe del bus (un subconjunto de `CommandBusDeps`). */
export interface ModuleHandlerDeps {
  get: () => KuraStoreState;
  /** Escritura de escena (la pone el store; un bus de prueba sin store no la tiene). */
  runSceneWrite?: ModuleSceneWrite;
}

/**
 * Manejador de un comando del bus (del núcleo o de un módulo): parámetros crudos, sus dependencias, el nombre del comando
 * y el id de la petición (con él `detect_zones` guarda las etiquetas que el panel recoge).
 */
export type BusCommandHandler<Deps> = (p: RawParams, deps: Deps, command: string, requestId?: string) => Promise<unknown> | unknown;

export type ModuleCommandHandler = BusCommandHandler<ModuleHandlerDeps>;

/** Petición al bus: un comando del núcleo o uno que aporta un módulo (estos no están en la unión de `KuraCommandRequest`). */
export type BusCommandRequest = Omit<KuraCommandRequest, 'command'> & { command: KuraCommandRequest['command'] | ModuleCommandName };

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
