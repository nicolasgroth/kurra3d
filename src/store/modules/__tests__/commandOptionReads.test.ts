/**
 * @file src/store/modules/__tests__/commandOptionReads.test.ts
 * @description Cada parámetro que un módulo cierra con `commandOptions` lo lee de verdad el comando de la app: con la
 * opción (y su valor, si la compuerta lo fija) el pedido que arma su lector cambia respecto de no darla. La compuerta del
 * bus va antes y aparte (`splitModule.test.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { MODULES, type KuraModuleId } from '../../../core/modules/registry';
import type { ModuleManifest } from '../../../core/modules/moduleTypes';
import { commandOptionKey } from '../../../core/modules/moduleQueries';
import { addBox, store } from '../../__tests__/storeTestUtils';
import { APP_COMMAND_OPTION_READS } from './commandOptionReads';
import { useModuleTestEnvironment } from './moduleTestUtils';

const BED = { bedWidthMm: 200, bedDepthMm: 200, bedHeightMm: 200 };
const gates = (MODULES as readonly ModuleManifest[]).flatMap((m) =>
  (m.contributes.commandOptions ?? []).map((o) => ({ module: m.id as KuraModuleId, option: o, key: commandOptionKey(o) })),
);

describe('commandOptions: el comando de la app lee cada parámetro cerrado', () => {
  useModuleTestEnvironment();

  it('hay compuertas declaradas (si no, esta prueba no comprueba nada)', () => {
    expect(gates.length).toBeGreaterThan(0);
  });

  it.each(gates)('$key ($module)', async ({ module, option, key }) => {
    const entry = APP_COMMAND_OPTION_READS[module]?.[key];
    expect(entry, `${module}: falta el enlace de «${key}» en commandOptionReads.ts`).toBeDefined();
    if (option.value !== undefined) expect(entry!.params[option.option]).toBe(option.value);
    const box = await addBox(300);
    const base = { id: box.id, ...BED };
    expect(entry!.read(store(), { ...base, ...entry!.params })).not.toEqual(entry!.read(store(), base));
  });
});
