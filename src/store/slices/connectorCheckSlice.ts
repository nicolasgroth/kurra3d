/**
 * @file src/store/slices/connectorCheckSlice.ts
 * @description Comprobación de conectores del Corte por plano: corre en el Worker, a la vista del cuadro de avance y sin
 * tomar el bloqueo de escena (es de solo lectura). Hay a lo más una: pedir otra reemplaza a la anterior. Reemplazarla,
 * abandonarla (cerrar el panel, cambiar un valor) o cancelarla (Cancelar o Esc del cuadro) siempre es en suave: el Worker
 * puede estar corriendo otra operación, y el cliente del motor ya lo libera si la descartada retiene a otro pedido. Un
 * fallo se devuelve a quien pidió, sin aviso flotante.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isEngineCancelled } from '../../core/operations/engineClient';
import type { CutConnectorCheck, CutConnectorCheckInput } from '../../engine/cutConnectorSuggest';
import { sharedSliceState } from '../sharedSliceState';
import type { StoreContext } from '../storeContext';
import type { KuraStoreState } from '../storeTypes';

const OPERATION = 'connector_check';
const PHASE = 'connectors:check';

/** Cómo terminó una comprobación. */
export type ConnectorCheckOutcome =
  /** `check` es `null` si el plano queda fuera de la pieza. */
  | { status: 'done'; check: CutConnectorCheck | null }
  | { status: 'failed'; error: unknown }
  /** La cortó el usuario con Cancelar. */
  | { status: 'cancelled' }
  /** Otra tomó su lugar o quien la pidió ya no la necesita: no hay nada que mostrar. */
  | { status: 'replaced' };

export interface ConnectorCheckSliceState {
  /**
   * Qué conectores caben en el corte de esa pieza por ese plano. `onAnswer` recibe la respuesta apenas alcanza para
   * cortar; los máximos llegan con la promesa, sin avance a la vista.
   */
  checkConnectors: (input: CutConnectorCheckInput, onAnswer?: (check: CutConnectorCheck) => void) => Promise<ConnectorCheckOutcome>;
  /** Abandona la comprobación en curso, si la hay, sin interrumpir el Worker. */
  dropConnectorCheck: () => void;
}

interface Run {
  cancel: () => void;
}

export function createConnectorCheckSlice(ctx: StoreContext): Partial<KuraStoreState> {
  const { startEngineJob, trackBackground } = ctx;
  const running = sharedSliceState<{ current: Run | null }>(ctx.runtime, OPERATION, () => ({ current: null }));

  const drop = () => {
    const run = running.current;
    running.current = null;
    run?.cancel();
  };

  return {
    dropConnectorCheck: drop,

    checkConnectors: async (input, onAnswer) => {
      drop();
      const job = startEngineJob('connectorCheck', input, undefined, (check) => {
        if (running.current !== run) return;
        answered = true;
        shown.end();
        onAnswer?.(check as CutConnectorCheck);
      });
      // Con la respuesta dada solo quedan los máximos: se cortan de inmediato, para que lo siguiente no espere por ellos.
      let answered = false;
      const run: Run = { cancel: () => job.cancel(answered ? 'hard' : 'soft') };
      running.current = run;
      const shown = trackBackground(OPERATION, run.cancel);
      shown.phase(PHASE);
      const isCurrent = () => running.current === run;
      try {
        const check = await job.promise;
        return isCurrent() ? { status: 'done', check } : { status: 'replaced' };
      } catch (error) {
        if (!isCurrent()) return { status: 'replaced' };
        return isEngineCancelled(error) ? { status: 'cancelled' } : { status: 'failed', error };
      } finally {
        if (isCurrent()) running.current = null;
        shown.end();
      }
    },
  };
}
