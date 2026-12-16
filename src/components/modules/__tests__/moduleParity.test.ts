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
import { MODULE_ACTION_GROUPS, type ModuleManifest } from '../../../core/modules/moduleTypes';
import { ACTION_GROUPS } from '../../../store/actionsCatalog';
import { MODULE_BEHAVIORS, MODULE_HANDLERS } from '../../../store/modules/moduleBehaviors';
import { MODULE_COMPONENTS } from '../moduleComponents';
import { SPLIT_PLANNER_STRATEGIES } from '../../../core/bus/splitStrategies';
import { APP_COMMAND_OPTION_READS } from '../../../store/modules/__tests__/commandOptionReads';
import { CORE_SHIFT_KEYS, CORE_SINGLE_KEYS, resolveShortcut } from '../../../store/keyboardShortcuts';

const byModule = <T>(map: Record<string, T>, pick: (value: T) => Record<string, unknown> | undefined) =>
  Object.fromEntries(Object.entries(map).map(([id, value]) => [id, Object.keys(pick(value) ?? {})]));

/** Enlaces reales de la app, por capa. */
function appBindings(): ModuleBindings {
  return {
    commands: byModule(MODULE_BEHAVIORS, (b) => b.handlers),
    actions: byModule(MODULE_BEHAVIORS, (b) => b.actions),
    actionIcons: byModule(MODULE_COMPONENTS, (c) => c.actionIcons),
    panels: byModule(MODULE_COMPONENTS, (c) => c.panels),
    viewControls: byModule(MODULE_BEHAVIORS, (b) => b.viewControls),
    splitForms: byModule(MODULE_COMPONENTS, (c) => c.splitForms),
    commandOptions: byModule(APP_COMMAND_OPTION_READS, (r) => r),
  };
}

describe('paridad de los módulos reales', () => {
  it('cada cosa declarada tiene su enlace en el store y en la interfaz, y al revés', () => {
    expect(moduleParityProblems(MODULES as readonly ModuleManifest[], appBindings(), { reservedKeys: CORE_SINGLE_KEYS, reservedShiftKeys: CORE_SHIFT_KEYS })).toEqual([]);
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

  it('cada forma de dividir sabe calcularse: una estrategia del planificador, el editor de cortes a mano o su propio editor con su pie', () => {
    const views = Object.entries(MODULE_COMPONENTS).flatMap(([id, c]) => Object.entries(c.splitForms ?? {}).map(([form, view]) => ({ id, form, view })));
    expect(views.length).toBeGreaterThan(0);
    for (const { id, form, view } of views) {
      const compute = view?.compute as { strategy?: string; manualCuts?: boolean; custom?: boolean } | undefined;
      // Una forma propia sin su editor o sin su pie no se sabe calcular ni ejecutar.
      const ok = compute?.manualCuts === true || (compute?.custom === true && Boolean(view?.Editor) && Boolean(view?.Footer)) || (SPLIT_PLANNER_STRATEGIES as readonly string[]).includes(compute?.strategy ?? '');
      expect(ok, `${id}: la forma «${form}» no tiene cálculo`).toBe(true);
    }
  });
});

describe('grupos del menú', () => {
  it('los grupos donde un módulo puede inscribir acciones son exactamente los del menú «Acciones»', () => {
    expect(ACTION_GROUPS.map((g) => g.id)).toEqual([...MODULE_ACTION_GROUPS]);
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
    actionIcons: { 'test.fake': ['fakeAction'] },
    panels: { 'test.fake': ['fakeAction'] },
    viewControls: { 'test.fake': ['view.fake'] },
  };

  it('completo: sin problemas', () => {
    expect(moduleParityProblems([fake], complete)).toEqual([]);
  });

  it('un comando sin manejador', () => {
    expect(moduleParityProblems([fake], { ...complete, commands: { 'test.fake': [] } })).toEqual(['test.fake: commands «fake_cmd» declarado sin enlace']);
  });

  it('una acción sin icono', () => {
    expect(moduleParityProblems([fake], { ...complete, actionIcons: { 'test.fake': [] } })).toEqual(['test.fake: actionIcons «fakeAction» declarado sin enlace']);
  });

  it('una tecla de módulo que choca con una del núcleo, con otro módulo o que no es una tecla suelta', () => {
    const withKey = (id: string, key: string): ModuleManifest => ({
      ...fake, id, contributes: { viewControls: [{ id: `view.${id}`, label: 'cmd.view.xray', shortcut: key, keywords: '' }] },
    });
    expect(manifestProblems([withKey('test.p', 'p')], { reservedKeys: CORE_SINGLE_KEYS })).toEqual(['test.p: la tecla «p» de view.test.p choca con un atajo del núcleo']);
    expect(manifestProblems([withKey('test.q', 'q'), withKey('test.r', 'q')], { reservedKeys: CORE_SINGLE_KEYS })).toEqual(['test.r: la tecla «q» de view.test.r ya la usa view.test.q']);
    expect(manifestProblems([withKey('test.k', 'Shift+K')])).toEqual(['test.k: la tecla «Shift+K» de view.test.k no es una letra minúscula o un dígito']);
  });

  it('una tecla de acción de módulo con otra forma que Shift+<letra>, de un atajo Shift del núcleo o repetida entre módulos', () => {
    const withKeys = (id: string, keys: string): ModuleManifest => ({
      ...fake, id, contributes: { actions: [{ id: `act.${id}`, group: 'prepare', label: 'split.open', shortcut: { label: keys, keys } }] },
    });
    const opts = { reservedShiftKeys: CORE_SHIFT_KEYS };
    expect(manifestProblems([withKeys('test.h', 'Shift+H')], opts)).toEqual(['test.h: la tecla «Shift+H» de act.test.h choca con un atajo del núcleo']);
    expect(manifestProblems([withKeys('test.j', 'Control+J')], opts)).toEqual(['test.j: la tecla «Control+J» de act.test.j no tiene la forma Shift+<letra mayúscula>']);
    expect(manifestProblems([withKeys('test.k', 'Shift+K'), withKeys('test.l', 'Shift+K')], opts)).toEqual(['test.l: la tecla «Shift+K» de act.test.l ya la usa act.test.k']);
    // El recorrido a la pieza anterior reserva Mayús + N. Una tecla libre sigue admitida.
    expect(manifestProblems([withKeys('test.n', 'Shift+N')], opts)).toEqual(['test.n: la tecla «Shift+N» de act.test.n choca con un atajo del núcleo']);
    expect(manifestProblems([withKeys('test.q', 'Shift+Q')], opts)).toEqual([]);
  });

  it('las teclas Shift reservadas son de verdad atajos del núcleo (con los módulos apagados siguen respondiendo)', () => {
    const ctx = { dialogOpen: false, commandPaletteOpen: false, modalOpen: false, typingTarget: false, zen: false, inGroup: false, hasGroups: false, selectedCount: 1, objectCount: 2, disabledModules: new Set<string>(MODULES.map((m) => m.id)) };
    for (const keys of CORE_SHIFT_KEYS) {
      const key = keys.slice('Shift+'.length);
      const res = resolveShortcut({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: true, repeat: false }, ctx);
      expect(res.action, keys).toBeTruthy();
    }
  });

  it('las teclas reservadas son de verdad atajos del núcleo (con los módulos apagados siguen respondiendo)', () => {
    const ctx = { dialogOpen: false, commandPaletteOpen: false, modalOpen: false, typingTarget: false, zen: false, inGroup: false, hasGroups: false, selectedCount: 1, objectCount: 2, disabledModules: new Set<string>(MODULES.map((m) => m.id)) };
    for (const key of CORE_SINGLE_KEYS) {
      const res = resolveShortcut({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false }, ctx);
      expect(res.action ?? res.preventDefault, key).toBeTruthy();
    }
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

  describe('formas de dividir y compuertas por parámetro (criterio 6 del lote 3 de zonas)', () => {
    const form: ModuleManifest = {
      id: 'test.form', name: 'split.open', description: 'modules.split.description', version: '1.0.0',
      status: 'experimental', defaultEnabled: false, requires: ['test.base'],
      contributes: {
        splitForms: [{ id: 'test-form', label: 'split.strategy.grid', order: 50 }],
        commandOptions: [{ command: 'base_cmd', option: 'mode', value: 'test' }],
      },
    };
    const base: ModuleManifest = {
      id: 'test.base', name: 'split.open', description: 'modules.split.description', version: '1.0.0',
      status: 'stable', defaultEnabled: true, contributes: { commands: [{ name: 'base_cmd', access: 'write', sceneWrite: true }] },
    };
    const bound: ModuleBindings = {
      splitForms: { 'test.form': ['test-form'] },
      commandOptions: { 'test.form': ['base_cmd:mode=test'] },
    };

    it('completo: sin problemas', () => {
      expect(moduleParityProblems([base, form], bound)).toEqual([]);
    });

    it('una forma sin vista o una compuerta sin lector', () => {
      expect(moduleParityProblems([base, form], { ...bound, splitForms: { 'test.form': [] }, commandOptions: {} })).toEqual([
        'test.form: splitForms «test-form» declarado sin enlace',
        'test.form: commandOptions «base_cmd:mode=test» declarado sin enlace',
      ]);
    });

    it('al revés: una vista de forma o un lector de parámetro que ningún manifiesto declara', () => {
      expect(moduleParityProblems([base, form], {
        splitForms: { 'test.form': ['test-form', 'otra'] },
        commandOptions: { 'test.form': ['base_cmd:mode=test', 'base_cmd:cuts'] },
      })).toEqual([
        'test.form: splitForms «otra» enlazado sin declarar en el manifiesto',
        'test.form: commandOptions «base_cmd:cuts» enlazado sin declarar en el manifiesto',
      ]);
    });

    it('incoherentes: forma repetida, compuerta a un comando desconocido o de un módulo del que no depende', () => {
      const twin: ModuleManifest = { ...form, id: 'test.twin', contributes: { splitForms: form.contributes.splitForms } };
      const loose: ModuleManifest = { ...form, id: 'test.loose', requires: [], contributes: { commandOptions: [{ command: 'base_cmd', option: 'x' }, { command: 'nada', option: 'y' }] } };
      expect(manifestProblems([base, form, twin, loose])).toEqual([
        'test.twin: la forma «test-form» ya la declara test.form',
        'test.loose: la compuerta base_cmd:x es de un comando de test.base, del que no depende',
        'test.loose: la compuerta nada:y apunta a un comando que ningún módulo declara',
      ]);
    });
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
