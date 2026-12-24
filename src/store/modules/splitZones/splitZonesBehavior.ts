/**
 * @file src/store/modules/splitZones/splitZonesBehavior.ts
 * @description Comportamiento del módulo Dividir por zonas (`kura.split-zones`) en el store: el manejador del bus de
 * `detect_zones` (valida con el esquema compartido, busca el objeto, corre la detección en el Worker sin tomar el
 * bloqueo de escena, guarda el resultado en la sesión y responde en ejes del usuario) y lo que pasa al apagar el
 * módulo: se cancelan en suave las detecciones en curso y se olvida el resultado. Varias detecciones (del mismo
 * objeto o de otros) no se cancelan entre sí: van en cola en el Worker y responden todas; la sesión guarda la última. Si el módulo se apaga mientras calcula, la
 * respuesta es `module-disabled`, nunca un resultado ni un silencio. `split_by_zones` (lote 2) divide el objeto por sus
 * zonas: con `dryRun` solo devuelve el plan (lectura, como `detect_zones`); si no, corre el corte en el Worker con
 * `runSceneWrite` (bloqueo de operaciones, objeto vigente, un solo paso de historial; si algo falla, o si el módulo se
 * apaga mientras corta, la escena queda igual). Si una pieza sigue abierta y `onOpenPieces` es 'ask', no hay cambio ni
 * paso de historial: la respuesta lleva la pregunta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { CommandError } from '../../../core/bus/commandErrors';
import type { RawParams } from '../../../core/bus/commandValidation';
import { moduleDisabledError } from '../../../core/bus/moduleErrors';
import {
  parseDetectZones, parseSplitByZones, splitByZonesResponse, zonesReportForUser, type DetectZonesReport, type SplitByZonesResponse,
} from '../../../core/bus/splitZonesSchema';
import { resolveObjects } from '../../../core/bus/commandTargets';
import { plateFrameFor } from '../../../core/scene/plateFrame';
import { SPLIT_ZONES_MANIFEST } from '../../../core/modules/splitZones/manifest';
import { getEngineClient, isEngineCancelled } from '../../../core/operations/engineClient';
import { createRecordingNaming } from '../../../core/operations/engineWire';
import type { EngineTaskArgs } from '../../../core/operations/engineTasks';
import type { OperationContext } from '../../../core/operations/operationTypes';
import { APP_BUILD_POLICY } from '../../../core/scene/sceneObjects';
import { t } from '../../../i18n';
import type { ModuleBehavior, ModuleHandlerDeps } from '../moduleBehaviorTypes';
import { isModuleEnabled } from '../moduleStore';
import { finishRunningDetection, prepareCut, rememberRequestLabels, resetSplitZonesSession, setRunningDetection, takeCut, useSplitZonesSession } from './splitZonesSession';

/** Contexto de una tarea de solo lectura: no crea objetos, así que no usa ids ni nombres. */
function readOnlyContext(): OperationContext {
  return { policy: APP_BUILD_POLICY, newId: () => 'zones', naming: createRecordingNaming().naming };
}

/**
 * Detección en el Worker registrada como la detección en curso: apagar el módulo la cancela y responde
 * `module-disabled` (también si se apagó justo al terminar). La usan `detect_zones` y el `dryRun` de `split_by_zones`.
 */
async function detectInWorker(args: EngineTaskArgs<'detectZones'>, disabled: () => Error) {
  const job = getEngineClient().run(readOnlyContext(), 'detectZones', args);
  setRunningDetection(job);
  try {
    const result = await job.promise;
    if (!isModuleEnabled(SPLIT_ZONES_MANIFEST.id)) throw disabled();
    return result;
  } catch (err) {
    if (isEngineCancelled(err) && !isModuleEnabled(SPLIT_ZONES_MANIFEST.id)) throw disabled();
    throw err;
  } finally {
    finishRunningDetection(job);
  }
}

async function detectZones(p: RawParams, { get }: ModuleHandlerDeps, _command: string, requestId?: string): Promise<DetectZonesReport> {
  const request = parseDetectZones(p);
  const obj = get().objects.find((o) => o.id === request.objectId);
  if (!obj) throw new CommandError('not-found', 'bus.error.notFound', { id: request.objectId });
  const disabled = () => moduleDisabledError(SPLIT_ZONES_MANIFEST, (key) => t(get().language, key));
  const result = await detectInWorker({
    target: obj,
    recipe: request.recipe,
    options: { bed: request.bed, expectFingerprint: request.meshFingerprint },
  }, disabled);
  const report = zonesReportForUser(request, result);
  useSplitZonesSession.setState({
    result: { objectId: obj.id, meshFingerprint: result.meshFingerprint, recipe: request.recipe, labels: result.labels, report },
  });
  // El panel recoge las etiquetas de su propia petición por su id; la respuesta al cliente no cambia.
  if (requestId) rememberRequestLabels(requestId, result.labels);
  return report;
}

async function splitByZones(p: RawParams, { get, runSceneWrite }: ModuleHandlerDeps, _command: string, requestId?: string): Promise<SplitByZonesResponse> {
  const request = parseSplitByZones(p);
  const [obj] = resolveObjects(get(), [request.objectId], !request.dryRun);
  const disabled = () => moduleDisabledError(SPLIT_ZONES_MANIFEST, (key) => t(get().language, key));
  const resolve = { bed: request.bed, expectFingerprint: request.meshFingerprint };
  if (request.dryRun) {
    // Solo el plan: lectura en el Worker, sin bloqueo y cancelable al apagar el módulo (como `detect_zones`).
    const plan = await detectInWorker({ target: obj, recipe: request.recipe, options: resolve }, disabled);
    return splitByZonesResponse(request, { plan });
  }
  if (!runSceneWrite) throw new CommandError('failed', 'bus.error.failed', { command: 'split_by_zones' });
  // El panel puede pedir el cálculo sin aplicarlo, para preguntar antes, y después mandar aplicar ese mismo resultado.
  const prepared = takeCut(requestId);
  const hold = prepared === 'hold';
  const ready = prepared !== undefined && prepared !== 'hold' && prepared.obj === obj ? prepared.result : undefined;
  // Placas de impresión: la cama pedida o la de la placa del objeto.
  const bed = request.bed ?? plateFrameFor(get(), [obj]).bed;
  const { result } = await runSceneWrite('split_by_zones', [obj], 'splitByZones', {
    obj, recipe: request.recipe, resolve, execute: request.execute,
    bed: { widthMm: bed.widthMm, depthMm: bed.depthMm, heightMm: bed.heightMm },
  }, (out) => {
    // Apagado mientras cortaba: no se aplica nada.
    if (!isModuleEnabled(SPLIT_ZONES_MANIFEST.id)) throw disabled();
    // Pregunta por piezas abiertas (`onOpenPieces: 'ask'`): sin cambio ni paso de historial.
    if (!out.change) return null;
    if (hold && requestId) {
      prepareCut(requestId, { obj, result: out });
      return null;
    }
    return { change: out.change, select: out.result.parts.map((o) => o.id) };
  }, ready);
  const response = splitByZonesResponse(request, { plan: result.plan, split: result });
  return hold ? { ...response, applied: false } : response;
}

export const SPLIT_ZONES_HANDLERS = {
  detect_zones: detectZones,
  split_by_zones: splitByZones,
};

export const SPLIT_ZONES_BEHAVIOR: ModuleBehavior = {
  handlers: SPLIT_ZONES_HANDLERS,
  onDisable: () => resetSplitZonesSession(),
};
