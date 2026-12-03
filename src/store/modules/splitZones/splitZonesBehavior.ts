/**
 * @file src/store/modules/splitZones/splitZonesBehavior.ts
 * @description Comportamiento del módulo Dividir por zonas (`kura.split-zones`) en el store: el manejador del bus de
 * `detect_zones` (valida con el esquema compartido, busca el objeto, corre la detección en el Worker sin tomar el
 * bloqueo de escena, guarda el resultado en la sesión y responde en ejes del usuario) y lo que pasa al apagar el
 * módulo: se cancelan en suave las detecciones en curso y se olvida el resultado. Varias detecciones (del mismo
 * objeto o de otros) no se cancelan entre sí: van en cola en el Worker y responden todas; la sesión guarda la última. Si el módulo se apaga mientras calcula, la
 * respuesta es `module-disabled`, nunca un resultado ni un silencio.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { CommandError } from '../../../core/bus/commandErrors';
import type { RawParams } from '../../../core/bus/commandValidation';
import { moduleDisabledError } from '../../../core/bus/moduleErrors';
import { parseDetectZones, zonesReportForUser, type DetectZonesReport } from '../../../core/bus/splitZonesSchema';
import { SPLIT_ZONES_MANIFEST } from '../../../core/modules/splitZones/manifest';
import { getEngineClient, isEngineCancelled } from '../../../core/operations/engineClient';
import { createRecordingNaming } from '../../../core/operations/engineWire';
import type { OperationContext } from '../../../core/operations/operationTypes';
import { APP_BUILD_POLICY } from '../../../core/scene/sceneObjects';
import { t } from '../../../i18n';
import type { ModuleBehavior, ModuleHandlerDeps } from '../moduleBehaviorTypes';
import { isModuleEnabled } from '../moduleStore';
import { finishRunningDetection, resetSplitZonesSession, setRunningDetection, useSplitZonesSession } from './splitZonesSession';

/** Contexto de una tarea de solo lectura: no crea objetos, así que no usa ids ni nombres. */
function readOnlyContext(): OperationContext {
  return { policy: APP_BUILD_POLICY, newId: () => 'zones', naming: createRecordingNaming().naming };
}

async function detectZones(p: RawParams, { get }: ModuleHandlerDeps): Promise<DetectZonesReport> {
  const request = parseDetectZones(p);
  const obj = get().objects.find((o) => o.id === request.objectId);
  if (!obj) throw new CommandError('not-found', 'bus.error.notFound', { id: request.objectId });
  const disabled = () => moduleDisabledError(SPLIT_ZONES_MANIFEST, (key) => t(get().language, key));
  const job = getEngineClient().run(readOnlyContext(), 'detectZones', {
    target: obj,
    recipe: request.recipe,
    options: { bed: request.bed, expectFingerprint: request.meshFingerprint },
  });
  setRunningDetection(job);
  let result;
  try {
    result = await job.promise;
  } catch (err) {
    finishRunningDetection(job);
    if (isEngineCancelled(err) && !isModuleEnabled(SPLIT_ZONES_MANIFEST.id)) throw disabled();
    throw err;
  }
  finishRunningDetection(job);
  if (!isModuleEnabled(SPLIT_ZONES_MANIFEST.id)) throw disabled();
  const report = zonesReportForUser(request, result);
  useSplitZonesSession.setState({
    result: { objectId: obj.id, meshFingerprint: result.meshFingerprint, recipe: request.recipe, labels: result.labels, report },
  });
  return report;
}

export const SPLIT_ZONES_HANDLERS = {
  detect_zones: detectZones,
};

export const SPLIT_ZONES_BEHAVIOR: ModuleBehavior = {
  handlers: SPLIT_ZONES_HANDLERS,
  onDisable: () => resetSplitZonesSession(),
};
