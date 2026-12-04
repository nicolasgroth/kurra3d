/**
 * @file src/store/modules/__tests__/commandOptionReads.ts
 * @description Enlace en la app de cada parámetro que un módulo cierra con `commandOptions` (`comando:opción[=valor]`):
 * el lector real del comando y un ejemplo con la opción puesta. La paridad (`moduleParity.test.ts`) exige una entrada
 * por compuerta declarada y ninguna de más; `commandOptionReads.test.ts` comprueba que el comando de verdad la lee
 * (con y sin la opción, el pedido que arma el comando cambia). En el servidor MCP el enlace es el esquema zod de la
 * herramienta (`mcp-server/src/__tests__/splitModuleTools.test.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { RawParams } from '../../../core/bus/commandValidation';
import type { KuraModuleId } from '../../../core/modules/registry';
import { parseSplitForBed } from '../../splitCommandSchemas';
import type { store } from '../../__tests__/storeTestUtils';

type Scene = ReturnType<typeof store>;

export interface CommandOptionRead {
  /** Parámetros de ejemplo con la opción puesta (se suman al objetivo y la cama de la prueba). */
  params: RawParams;
  /** Lo que el comando de la app arma con esos parámetros, en la parte que depende de la opción. */
  read: (scene: Scene, p: RawParams) => unknown;
}

export const APP_COMMAND_OPTION_READS: Partial<Record<KuraModuleId, Record<string, CommandOptionRead>>> = {
  'kura.split-manual': {
    'split_for_bed:cuts': { params: { cuts: [{ axis: 'z', positionMm: 100 }] }, read: (s, p) => parseSplitForBed(s, p).plan.manualCuts },
  },
  'kura.split-natural': {
    'split_for_bed:strategy=natural': { params: { strategy: 'natural' }, read: (s, p) => parseSplitForBed(s, p).plan.strategy },
  },
};
