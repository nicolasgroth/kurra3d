/**
 * @file src/store/modules/detail/detailBehavior.ts
 * @description Comportamiento del módulo Detallar (`kura.detail`) en el store: el manejador del bus de `detail_mesh`.
 * Valida con el esquema compartido (`core/bus/detailSchema.ts`) y corre la tarea `detail` del motor en el Worker, bajo
 * la regla de descarte de memoria (`ENGINE_OUT_OF_MEMORY`: escena e historial intactos). Con `dryRun` es una lectura
 * sin bloqueo de operaciones (no escribe la escena, así que no espera ni frena a otra operación) y sin el Cancelar de la
 * barra de avance (ese es de `runSceneWrite`); su única cancelación es apagar el módulo, que la cancela en suave (la
 * respuesta se descarta sin reiniciar el Worker compartido, como la detección de zonas). Sin `dryRun` va por
 * `runSceneWrite` (bloqueo de operaciones, objeto vigente, cancelable y con avance) y reemplaza la malla en un solo paso
 * de historial, o en ninguno si el motor no la cambió (`applied: false`: nada que detallar, inflado o topología); los
 * avisos del motor van en la respuesta (`warnings`), no como avisos de la app, haya cambio o no. Si el módulo se apaga
 * mientras calcula, responde `module-disabled` y no aplica nada. La respuesta es la misma que la del servidor sin app
 * (`detailResponse`). Aporta también la regla de disponibilidad de la acción «Detallar» del menú (objeto elegido y no
 * bloqueado); su panel corre este mismo comando por el bus (`detailPanel.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { CommandError } from '../../../core/bus/commandErrors';
import type { RawParams } from '../../../core/bus/commandValidation';
import { resolveObjects } from '../../../core/bus/commandTargets';
import { detailResponse, parseDetailMesh, type DetailMeshResponse } from '../../../core/bus/detailSchema';
import { moduleDisabledError } from '../../../core/bus/moduleErrors';
import { DETAIL_MANIFEST } from '../../../core/modules/detail/manifest';
import { getEngineClient, isEngineCancelled, type EngineJob } from '../../../core/operations/engineClient';
import { createRecordingNaming } from '../../../core/operations/engineWire';
import type { OperationContext } from '../../../core/operations/operationTypes';
import { APP_BUILD_POLICY } from '../../../core/scene/sceneObjects';
import { t } from '../../../i18n';
import type { ModuleBehavior, ModuleHandlerDeps } from '../moduleBehaviorTypes';
import { isModuleEnabled } from '../moduleStore';

/** Contexto de la vista previa (`dryRun`): no crea objetos, así que no usa ids ni nombres. */
function previewContext(): OperationContext {
  return { policy: APP_BUILD_POLICY, newId: () => 'detail', naming: createRecordingNaming().naming };
}

/** Vistas previas en curso: apagar el módulo las cancela en suave. */
const runningPreviews = new Set<EngineJob<unknown>>();

function cancelRunningPreviews(): void {
  const jobs = [...runningPreviews];
  runningPreviews.clear();
  for (const job of jobs) job.cancel('soft');
}

async function detailMeshCommand(p: RawParams, { get, runSceneWrite }: ModuleHandlerDeps): Promise<DetailMeshResponse> {
  const request = parseDetailMesh(p);
  const [obj] = resolveObjects(get(), [request.objectId], !request.dryRun);
  const disabled = () => moduleDisabledError(DETAIL_MANIFEST, (key) => t(get().language, key));
  const args = { obj, options: request.options };
  if (request.dryRun) {
    // Solo el informe: lectura en el Worker, sin bloqueo de escena.
    const job = getEngineClient().run(previewContext(), 'detail', args);
    runningPreviews.add(job);
    try {
      const { report } = await job.promise;
      if (!isModuleEnabled(DETAIL_MANIFEST.id)) throw disabled();
      return detailResponse(obj.id, true, report);
    } catch (err) {
      if (isEngineCancelled(err) && !isModuleEnabled(DETAIL_MANIFEST.id)) throw disabled();
      throw err;
    } finally {
      runningPreviews.delete(job);
    }
  }
  if (!runSceneWrite) throw new CommandError('failed', 'bus.error.failed', { command: 'detail_mesh' });
  const { report } = await runSceneWrite('detail_mesh', [obj], 'detail', args, (out) => {
    // Apagado mientras calculaba: no se aplica nada.
    if (!isModuleEnabled(DETAIL_MANIFEST.id)) throw disabled();
    return out.report.applied ? { change: out.change } : null;
  });
  return detailResponse(obj.id, false, report);
}

export const DETAIL_HANDLERS = {
  detail_mesh: detailMeshCommand,
};

export const DETAIL_BEHAVIOR: ModuleBehavior = {
  handlers: DETAIL_HANDLERS,
  actions: {
    // Como las demás acciones de malla del menú: necesita un objeto elegido y que no esté bloqueado.
    detail: {
      availability: ({ objects, selectedIds }) => {
        const primary = objects.find((o) => selectedIds.includes(o.id));
        if (!primary) return { enabled: false, reason: 'rediseno.reason.noSelection' };
        return primary.locked ? { enabled: false, reason: 'rediseno.reason.locked' } : { enabled: true };
      },
    },
  },
  onDisable: () => cancelRunningPreviews(),
};
