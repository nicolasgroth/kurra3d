/**
 * @file src/store/modules/split/splitBehavior.ts
 * @description Comportamiento del módulo Dividir (`kura.split`) en el store: el manejador del bus de `split_for_bed`
 * (plan y, salvo `dryRun`, división con uniones; responde en ejes del usuario, como antes de ser módulo), la acción
 * «Dividir para imprimir…» (necesita una pieza elegida y abre su panel) y lo que pasa al apagar el módulo: se cierra
 * el panel si estaba abierto. Las formas «Cortes a mano» y «Por las partes de la figura» son módulos propios
 * (`splitFormsBehavior.ts`); el bus cierra sus parámetros con `commandOptions` antes de llegar aquí.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { CommandError } from '../../../core/bus/commandErrors';
import type { RawParams } from '../../../core/bus/commandValidation';
import { splitJointToUser, splitPlanToUser } from '../../../core/scene/userAxesContract';
import type { SceneObject } from '../../../types/kura';
import { parseSplitForBed } from '../../splitCommandSchemas';
import type { ModuleBehavior, ModuleHandlerDeps } from '../moduleBehaviorTypes';

const brief = (o: SceneObject) => ({ id: o.id, name: o.name });

async function splitForBed(p: RawParams, { get }: ModuleHandlerDeps, command: string) {
  const { target, ...request } = parseSplitForBed(get(), p);
  const out = await get().splitObjectForBed(target.id, request);
  // Una acción del store que no devolvió nada (falló el motor) se informa con el error tipado del bus.
  if (!out) throw new CommandError('failed', 'bus.error.failed', { command });
  return {
    dryRun: request.dryRun,
    plan: splitPlanToUser(out.plan),
    parts: out.parts.map((o) => ({ ...brief(o), code: o.metadata?.split?.code, plate: o.metadata?.split?.print.plate })),
    joints: out.joints.map(splitJointToUser),
    ...(out.looseDowels && out.looseDowels.length > 0 ? { looseDowels: out.looseDowels } : {}),
    plateCount: out.plateCount,
    ...(out.assembly ? { assembly: out.assembly } : {}),
  };
}

export const SPLIT_HANDLERS = { split_for_bed: splitForBed };

export const SPLIT_BEHAVIOR: ModuleBehavior = {
  handlers: SPLIT_HANDLERS,
  actions: {
    // Igual que en el catálogo base: basta una pieza elegida (bloqueada o no; el panel explica si no se puede cortar).
    splitForBed: {
      availability: ({ objects, selectedIds }) =>
        objects.some((o) => selectedIds.includes(o.id)) ? { enabled: true } : { enabled: false, reason: 'rediseno.reason.noSelection' },
      run: (s) => s.setActiveDialog('splitForBed'),
    },
  },
  onDisable: (s) => {
    if (s.activeDialog === 'splitForBed') s.setActiveDialog(null);
  },
};
