/**
 * @file src/store/modules/fitCheck/fitCheckBehavior.ts
 * @description Comportamiento del módulo Comprobar encaje (`kura.fit-check`) en el store: el manejador del bus de
 * `check_fit` (`fitCheckCommands.ts`), la regla de disponibilidad de la acción `fitCheck` (hace falta comprobar al
 * menos dos objetos: la selección si tiene dos o más, si no todo lo visible) y lo que pasa al apagar el módulo: se
 * cancela una comprobación en curso y se quita el resaltado del visor (su panel lo cierra `moduleActions.ts`). La
 * acción no ejecuta nada al elegirla: abre su panel y el usuario comprueba desde allí. El estado (`fitCheckSlice`)
 * queda en el núcleo, sin cambios.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { fitCheckTargets } from '../../fitCheckTargets';
import type { ModuleBehavior } from '../moduleBehaviorTypes';
import { FIT_CHECK_HANDLERS } from './fitCheckCommands';

export { FIT_CHECK_HANDLERS };

export const FIT_CHECK_BEHAVIOR: ModuleBehavior = {
  handlers: FIT_CHECK_HANDLERS,
  actions: {
    fitCheck: {
      availability: ({ objects, selectedIds }) =>
        fitCheckTargets(objects, selectedIds).ids.length >= 2 ? { enabled: true } : { enabled: false, reason: 'fitCheck.ui.reason.needTwo' },
    },
  },
  onDisable: (s) => {
    s.cancelFitCheck();
    s.setFitCheckHighlight(null);
  },
};
