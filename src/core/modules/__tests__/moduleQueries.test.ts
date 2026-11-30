/**
 * @file src/core/modules/__tests__/moduleQueries.test.ts
 * @description Consultas puras del registro de módulos con manifiestos de prueba: apagados por defecto (experimental
 * apagado), dependencias en `requires` (apagar uno apaga los que dependen, y el aviso los nombra), diferencias que se
 * guardan como preferencia, controles de vista y teclas de módulos activos, acciones insertadas en su grupo tras
 * `after`, dueño de cada comando y herramienta. Y el módulo real «Rayos X» con su id, estado y aportes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import {
  actionGroups,
  activeViewControls,
  defaultDisabledModules,
  dependentsToDisable,
  disabledFromOverrides,
  effectiveDisabled,
  moduleOfCommand,
  moduleOfTool,
  moduleToolCommands,
  overridesFromDisabled,
  viewControlForKey,
} from '../moduleQueries';
import { MODULES } from '../registry';
import type { ModuleManifest } from '../moduleTypes';
import { COMMAND_ACCESS, TOOL_COMMANDS, isReadCommand } from '../../commands/commandPolicy';

const base = { name: 'rediseno.view.xray', description: 'modules.sectionView.description', version: '1.0.0' } as const;
const A: ModuleManifest = {
  ...base, id: 'test.a', status: 'stable', defaultEnabled: true,
  contributes: {
    actions: [{ id: 'aAct', group: 'analyze', after: 'detect', label: 'rediseno.view.xray' }],
    viewControls: [{ id: 'view.a', label: 'cmd.view.xray', shortcut: 'q', keywords: 'a' }],
    commands: [{ name: 'a_cmd', access: 'read', sceneWrite: false }],
    mcpTools: [{ name: 'kura_a', command: 'a_cmd' }],
  },
};
const B: ModuleManifest = { ...base, id: 'test.b', status: 'stable', defaultEnabled: true, requires: ['test.a'], contributes: { actions: [{ id: 'bAct', group: 'mesh', label: 'rediseno.view.xray' }] } };
const C: ModuleManifest = { ...base, id: 'test.c', status: 'experimental', defaultEnabled: false, requires: ['test.b'], contributes: {} };
const ALL = [A, B, C];

describe('apagados y dependencias', () => {
  it('por defecto: solo los que nacen apagados (experimentales)', () => {
    expect(defaultDisabledModules(ALL)).toEqual(['test.c']);
  });

  it('apagar uno apaga, en cadena, los que lo requieren; ids desconocidos se ignoran', () => {
    expect([...effectiveDisabled(['test.a', 'test.zzz'], ALL)].sort()).toEqual(['test.a', 'test.b', 'test.c']);
    expect([...effectiveDisabled([], ALL)]).toEqual([]);
    expect(dependentsToDisable('test.a', [], ALL)).toEqual(['test.b', 'test.c']);
    expect(dependentsToDisable('test.b', ['test.c'], ALL)).toEqual([]);
  });

  it('un módulo que requiere uno inexistente queda apagado', () => {
    const orphan: ModuleManifest = { ...base, id: 'test.o', status: 'stable', defaultEnabled: true, requires: ['test.nada'], contributes: {} };
    expect(effectiveDisabled([], [orphan]).has('test.o')).toBe(true);
  });

  it('la preferencia guarda solo diferencias y la lectura ignora basura', () => {
    expect(overridesFromDisabled(['test.c'], ALL)).toEqual({});
    expect(overridesFromDisabled(['test.a'], ALL)).toEqual({ 'test.a': false, 'test.c': true });
    expect(disabledFromOverrides({ 'test.a': false, 'test.c': true }, ALL)).toEqual(['test.a']);
    expect(disabledFromOverrides({ 'test.a': 'no', 'test.x': false }, ALL)).toEqual(['test.c']);
    for (const junk of [null, 3, 'x', ['test.a']]) expect(disabledFromOverrides(junk, ALL)).toEqual(['test.c']);
  });
});

describe('lectores', () => {
  it('controles de vista y teclas solo de módulos activos', () => {
    expect(activeViewControls(new Set(), ALL).map((v) => v.id)).toEqual(['view.a']);
    expect(viewControlForKey('q', new Set(), ALL)?.id).toBe('view.a');
    expect(viewControlForKey('q', new Set(['test.a']), ALL)).toBeUndefined();
    expect(activeViewControls(new Set(['test.a']), ALL)).toEqual([]);
  });

  it('acciones de módulos activos en su grupo, tras `after` o al final', () => {
    const groups = [{ id: 'mesh', items: ['repair', 'hull'] }, { id: 'analyze', items: ['validate', 'detect', 'fitCheck'] }] as const;
    expect(actionGroups(groups, new Set(), ALL)).toEqual([
      { id: 'mesh', items: ['repair', 'hull', 'bAct'] },
      { id: 'analyze', items: ['validate', 'detect', 'aAct', 'fitCheck'] },
    ]);
    expect(actionGroups(groups, effectiveDisabled(['test.a'], ALL), ALL)).toEqual([
      { id: 'mesh', items: ['repair', 'hull'] },
      { id: 'analyze', items: ['validate', 'detect', 'fitCheck'] },
    ]);
  });

  it('dueño de comandos y herramientas', () => {
    expect(moduleOfCommand('a_cmd', ALL)?.id).toBe('test.a');
    expect(moduleOfTool('kura_a', ALL)?.id).toBe('test.a');
    expect(moduleOfCommand('get_scene_state', ALL)).toBeUndefined();
    expect(moduleToolCommands(ALL)).toEqual({ kura_a: 'a_cmd' });
  });
});

describe('módulo «Rayos X» (kura.section-view)', () => {
  it('es estable, activo por defecto y aporta su comando, su herramienta y su control con la tecla X', () => {
    const m = MODULES.find((x) => x.id === 'kura.section-view')!;
    expect(m).toMatchObject({ status: 'stable', defaultEnabled: true, name: 'rediseno.view.xray' });
    expect(moduleOfCommand('set_section_view')?.id).toBe(m.id);
    expect(moduleOfTool('kura_set_section_view')?.id).toBe(m.id);
    expect(viewControlForKey('x', new Set())?.id).toBe('view.xray');
    expect(defaultDisabledModules()).not.toContain(m.id);
  });

  it('su comando entra a la política compartida: escritura, con herramienta MCP', () => {
    expect(COMMAND_ACCESS.set_section_view).toBe('write');
    expect(isReadCommand('set_section_view')).toBe(false);
    expect(TOOL_COMMANDS.kura_set_section_view).toBe('set_section_view');
  });
});
