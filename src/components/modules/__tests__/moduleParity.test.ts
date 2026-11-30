/**
 * @file src/components/modules/__tests__/moduleParity.test.ts
 * @description Paridad del registro de módulos con sus enlaces en la app: cada comando declarado tiene manejador en
 * el bus, cada acción su comportamiento, cada panel su componente y cada control de vista su comportamiento y su
 * control en la barra; y nada se enlaza sin estar declarado. La misma comprobación falla con manifiestos de prueba a
 * los que les falta un enlace o les sobra uno (la del servidor MCP está en `mcp-server/src/__tests__/moduleTools`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { MODULES } from '../../../core/modules/registry';
import { manifestProblems, moduleParityProblems, type ModuleBindings } from '../../../core/modules/moduleParity';
import type { ModuleManifest } from '../../../core/modules/moduleTypes';
import { MODULE_BEHAVIORS, MODULE_HANDLERS } from '../../../store/modules/moduleBehaviors';
import { MODULE_COMPONENTS } from '../moduleComponents';

const byModule = <T>(map: Record<string, T>, pick: (value: T) => Record<string, unknown> | undefined) =>
  Object.fromEntries(Object.entries(map).map(([id, value]) => [id, Object.keys(pick(value) ?? {})]));

/** Enlaces reales de la app, por capa. */
function appBindings(): ModuleBindings {
  return {
    commands: byModule(MODULE_BEHAVIORS, (b) => b.handlers),
    actions: byModule(MODULE_BEHAVIORS, (b) => b.actions),
    panels: byModule(MODULE_COMPONENTS, (c) => c.panels),
    viewControls: byModule(MODULE_BEHAVIORS, (b) => b.viewControls),
  };
}

describe('paridad de los módulos reales', () => {
  it('cada cosa declarada tiene su enlace en el store y en la interfaz, y al revés', () => {
    expect(moduleParityProblems(MODULES as readonly ModuleManifest[], appBindings())).toEqual([]);
    // Los controles de vista también necesitan su componente en la barra.
    expect(moduleParityProblems(MODULES as readonly ModuleManifest[], { viewControls: byModule(MODULE_COMPONENTS, (c) => c.viewControls) })).toEqual([]);
  });

  it('los manejadores que usa el bus son exactamente los de los comportamientos', () => {
    const fromBehaviors = Object.values(MODULE_BEHAVIORS).flatMap((b) => Object.keys(b.handlers ?? {})).sort();
    expect(Object.keys(MODULE_HANDLERS).sort()).toEqual(fromBehaviors);
  });

  it('todo módulo del registro tiene comportamiento y componentes, y no sobran', () => {
    const ids = MODULES.map((m) => m.id).sort();
    expect(Object.keys(MODULE_BEHAVIORS).sort()).toEqual(ids);
    expect(Object.keys(MODULE_COMPONENTS).sort()).toEqual(ids);
  });
});

describe('la prueba de paridad falla de verdad (criterio 8)', () => {
  const fake: ModuleManifest = {
    id: 'test.fake', name: 'rediseno.view.xray', description: 'modules.sectionView.description', version: '1.0.0',
    status: 'stable', defaultEnabled: true,
    contributes: {
      commands: [{ name: 'fake_cmd', access: 'write', sceneWrite: true }],
      actions: [{ id: 'fakeAction', group: 'analyze', label: 'rediseno.view.xray', panel: { title: 'rediseno.view.xray', scope: 'scene' } }],
      viewControls: [{ id: 'view.fake', label: 'cmd.view.xray', keywords: 'fake' }],
    },
  };
  const complete: ModuleBindings = {
    commands: { 'test.fake': ['fake_cmd'] },
    actions: { 'test.fake': ['fakeAction'] },
    panels: { 'test.fake': ['fakeAction'] },
    viewControls: { 'test.fake': ['view.fake'] },
  };

  it('completo: sin problemas', () => {
    expect(moduleParityProblems([fake], complete)).toEqual([]);
  });

  it('un comando sin manejador', () => {
    expect(moduleParityProblems([fake], { ...complete, commands: { 'test.fake': [] } })).toEqual(['test.fake: commands «fake_cmd» declarado sin enlace']);
  });

  it('una acción sin comportamiento y un panel sin componente', () => {
    expect(moduleParityProblems([fake], { ...complete, actions: {}, panels: { 'test.fake': [] } })).toEqual([
      'test.fake: actions «fakeAction» declarado sin enlace',
      'test.fake: panels «fakeAction» declarado sin enlace',
    ]);
  });

  it('al revés: un manejador, una acción o un panel enlazados sin declarar, o de un módulo sin manifiesto', () => {
    expect(moduleParityProblems([fake], { ...complete, commands: { 'test.fake': ['fake_cmd', 'otro_cmd'] } })).toEqual([
      'test.fake: commands «otro_cmd» enlazado sin declarar en el manifiesto',
    ]);
    expect(moduleParityProblems([fake], { ...complete, panels: { 'test.fake': ['fakeAction', 'sinPanel'] }, viewControls: { 'test.fake': ['view.fake'], 'test.fantasma': [] } })).toEqual([
      'test.fake: panels «sinPanel» enlazado sin declarar en el manifiesto',
      'viewControls: enlaces de un módulo sin manifiesto (test.fantasma)',
    ]);
  });

  it('manifiestos incoherentes: id sin forma, experimental encendido, herramienta a un comando ajeno, dependencia desconocida', () => {
    const bad: ModuleManifest = {
      ...fake, id: 'Mal', status: 'experimental', defaultEnabled: true, requires: ['test.nada'],
      contributes: { mcpTools: [{ name: 'kura_x', command: 'no_declarado' }] },
    };
    expect(manifestProblems([bad])).toEqual([
      'Mal: id no tiene la forma autor.nombre',
      'Mal: un módulo experimental nace apagado',
      'Mal: la herramienta kura_x apunta a un comando que el módulo no declara (no_declarado)',
      'Mal: requiere un módulo desconocido (test.nada)',
    ]);
  });
});
