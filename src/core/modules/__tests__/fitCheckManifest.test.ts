/**
 * @file src/core/modules/__tests__/fitCheckManifest.test.ts
 * @description Módulo «Comprobar encaje» (`kura.fit-check`) en el registro: estable y activo por defecto, su acción
 * `fitCheck` en el grupo «Analizar» tras «Detectar estructuras» con panel de escena y el mismo rótulo, tooltip y
 * palabras de búsqueda de antes, el comando de lectura `check_fit` (no escribe la escena) con su herramienta
 * `kura_check_fit`, y que apagado su acción sale del menú sin mover las demás.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { COMMAND_ACCESS, isReadCommand, READ_COMMANDS, TOOL_COMMANDS } from '../../commands/commandPolicy';
import { FIT_CHECK_MANIFEST } from '../fitCheck/manifest';
import {
  actionGroups,
  defaultDisabledModules,
  moduleAction,
  moduleCommand,
  moduleOfAction,
  moduleOfCommand,
  moduleOfTool,
} from '../moduleQueries';
import { MODULES } from '../registry';

const ID = 'kura.fit-check';
const BASE = [{ id: 'analyze', items: ['validate', 'detect'] }] as const;

describe('manifiesto de Comprobar encaje', () => {
  it('está inscrito, es estable y nace encendido', () => {
    expect(MODULES.map((m) => m.id)).toContain(ID);
    expect(FIT_CHECK_MANIFEST).toMatchObject({ id: ID, status: 'stable', defaultEnabled: true, name: 'fitCheck.ui.title' });
    expect(defaultDisabledModules()).not.toContain(ID);
  });

  it('aporta la acción fitCheck en «Analizar» tras «Detectar», con panel de escena y los textos de siempre', () => {
    expect(moduleOfAction('fitCheck')?.id).toBe(ID);
    expect(moduleAction('fitCheck')).toMatchObject({
      group: 'analyze',
      after: 'detect',
      label: 'rediseno.action.fitCheck',
      tip: 'fitCheck.ui.openTip',
      panel: { title: 'fitCheck.ui.title', scope: 'scene' },
    });
    // Lectura en el Worker sin tomar el bloqueo: no se deshabilita mientras corre otra operación.
    expect(moduleAction('fitCheck')?.engine).toBeUndefined();
    expect(moduleAction('fitCheck')?.keywords).toContain('holgura');
  });

  it('aporta check_fit (lectura, no escribe la escena) y kura_check_fit, que entran a la política compartida', () => {
    expect(moduleOfCommand('check_fit')?.id).toBe(ID);
    expect(moduleCommand('check_fit')).toEqual({ name: 'check_fit', access: 'read', sceneWrite: false });
    expect(moduleOfTool('kura_check_fit')?.id).toBe(ID);
    expect(COMMAND_ACCESS.check_fit).toBe('read');
    expect(isReadCommand('check_fit')).toBe(true);
    expect(READ_COMMANDS).toContain('check_fit');
    expect(TOOL_COMMANDS.kura_check_fit).toBe('check_fit');
  });

  it('activo queda en el mismo lugar del menú; apagado sale sin mover las demás', () => {
    expect(actionGroups(BASE, new Set())).toEqual([{ id: 'analyze', items: ['validate', 'detect', 'fitCheck'] }]);
    expect(actionGroups(BASE, new Set([ID]))).toEqual([{ id: 'analyze', items: ['validate', 'detect'] }]);
  });
});
