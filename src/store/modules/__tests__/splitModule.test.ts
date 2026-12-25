/**
 * @file src/store/modules/__tests__/splitModule.test.ts
 * @description Dividir como módulo en el store y el bus (lote 3 de Dividir por zonas): con los valores por defecto
 * `split_for_bed` funciona como antes, pero `cuts` y `strategy: 'natural'` responden `module-disabled` nombrando
 * «Cortes a mano» y «Por las partes de la figura» (criterio 3 y decisión 3a); encendidos, pasan. Con Dividir apagado
 * desaparecen la acción y Shift+C, se cierra el panel, `split_for_bed` responde `module-disabled` y sus formas se apagan
 * con aviso (criterio 4). Los proyectos abren igual con cualquier combinación y el `.kura` no cambia (criterio 7).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { decodeProject, encodeProject } from '../../../project/projectCodec';
import { actionAvailability, actionGroupsFor } from '../../actionsCatalog';
import { resolveShortcut } from '../../keyboardShortcuts';
import { captureProject } from '../../useKuraStore';
import { addBox, store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { disabledModules, isModuleEnabled, setRequestedModule } from '../moduleStore';
import { moduleStateIn, runCommand, useModuleTestEnvironment } from './moduleTestUtils';

useModuleTestEnvironment();

const SPLIT_IDS = ['kura.split', 'kura.split-manual', 'kura.split-natural', 'kura.split-zones'] as const;
const BED = { bedWidthMm: 200, bedDepthMm: 200, bedHeightMm: 200 };
const CUT = [{ axis: 'x', positionMm: 0 }];
const split = (params: Record<string, unknown>) => runCommand('split_for_bed', params);

describe('formas experimentales apagadas por defecto (criterio 3, decisión 3a)', () => {
  it('sin `cuts` ni `natural`, split_for_bed funciona como antes', async () => {
    const box = await addBox(300);
    const res = await split({ id: box.id, dryRun: true, ...BED });
    expect(res.ok).toBe(true);
    expect((res.result as { plan: { pieces: unknown[] } }).plan.pieces).toHaveLength(8);
  });

  it('con `cuts` responde module-disabled nombrando «Cortes a mano»; encendido, devuelve el plan a mano', async () => {
    const box = await addBox(300);
    const off = await split({ id: box.id, dryRun: true, cuts: CUT, ...BED });
    expect(off).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(off.error).toContain('Cortes a mano');
    setRequestedModule('kura.split-manual', true);
    const on = await split({ id: box.id, dryRun: true, cuts: CUT, ...BED });
    expect(on.ok).toBe(true);
    expect((on.result as { plan: { manual?: boolean } }).plan.manual).toBe(true);
  });

  it('con `strategy: natural` responde module-disabled nombrando «Por las partes de la figura»; `grid` sigue', async () => {
    const box = await addBox(300);
    const off = await split({ id: box.id, dryRun: true, strategy: 'natural', ...BED });
    expect(off).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(off.error).toContain('Por las partes de la figura');
    expect((await split({ id: box.id, dryRun: true, strategy: 'grid', ...BED })).ok).toBe(true);
    setRequestedModule('kura.split-natural', true);
    expect((await split({ id: box.id, dryRun: true, strategy: 'natural', ...BED })).ok).toBe(true);
  });
});

describe('Dividir apagado (criterio 4)', () => {
  it('fit_to_bed: con Dividir apagado la alternativa «Dividir» queda no disponible, con su motivo y sin `next`', async () => {
    const box = await addBox(600);
    type Alt = { kind: string; available: boolean; recommended: boolean; reason?: string; next?: string };
    const splitAlt = async () => {
      const res = await runCommand('fit_to_bed', { ids: [box.id] });
      expect(res.ok).toBe(true);
      return (res.result as { alternatives: Alt[] }).alternatives.find((a) => a.kind === 'split')!;
    };
    expect(await splitAlt()).toMatchObject({ available: true, next: 'kura_split_for_bed' });
    setModuleEnabled('kura.split', false);
    const off = await splitAlt();
    expect(off).toMatchObject({ available: false, recommended: false, reason: 'moduleDisabled' });
    expect(off.next).toBeUndefined();
  });

  it('fit_to_bed: pedir `split` dice con qué herramienta se hace; con Dividir apagado, module-disabled', async () => {
    const box = await addBox(600);
    const ask = () => runCommand('fit_to_bed', { ids: [box.id], alternative: 'split' });
    expect(await ask()).toMatchObject({ ok: false, errorCode: 'FIT_ALTERNATIVE_UNAVAILABLE', error: 'Dividir se hace con la herramienta «Dividir para imprimir».' });
    setModuleEnabled('kura.split', false);
    const off = await ask();
    expect(off).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(off.error).toContain('Dividir');
    expect(store().objects).toHaveLength(1);
  });

  it('las formas que lo requieren se apagan con él y se avisa cuáles', () => {
    for (const id of SPLIT_IDS) setRequestedModule(id, true);
    const { alsoDisabled } = setModuleEnabled('kura.split', false);
    expect(alsoDisabled.sort()).toEqual(['kura.split-manual', 'kura.split-natural', 'kura.split-zones']);
    for (const id of SPLIT_IDS) expect(isModuleEnabled(id), id).toBe(false);
  });

  it('sin acción en el menú ni Shift+C; el panel abierto se cierra; split_for_bed y las zonas dan module-disabled', async () => {
    const box = await addBox(300);
    store().selectObject(box.id);
    const items = () => actionGroupsFor(disabledModules()).flatMap((g) => g.items as string[]);
    expect(items()).toContain('splitForBed');
    expect(actionAvailability(store(), 'splitForBed').enabled).toBe(true);
    const shiftC = () => resolveShortcut(
      { key: 'C', ctrlKey: false, metaKey: false, altKey: false, shiftKey: true, repeat: false },
      { dialogOpen: false, commandPaletteOpen: false, modalOpen: false, typingTarget: false, zen: false, inGroup: false, hasGroups: false, selectedCount: 1, objectCount: 1, disabledModules: disabledModules() },
    ).action;
    expect(shiftC()).toEqual({ type: 'moduleAction', id: 'splitForBed' });
    store().setActiveDialog('splitForBed');

    setModuleEnabled('kura.split', false);
    expect(items()).not.toContain('splitForBed');
    expect(shiftC()).toBeNull();
    expect(store().activeDialog).toBeNull();
    const res = await split({ id: box.id, dryRun: true, ...BED });
    expect(res).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(res.error).toContain('Dividir para imprimir');
    expect((await runCommand('detect_zones', { objectId: box.id })).errorCode).toBe('module-disabled');
    // Los demás comandos siguen respondiendo.
    expect((await runCommand('get_scene_state', {})).ok).toBe(true);

    setModuleEnabled('kura.split', true);
    expect(items()).toContain('splitForBed');
    expect((await split({ id: box.id, dryRun: true, ...BED })).ok).toBe(true);
  });
});

describe('proyectos (criterio 7)', () => {
  it('un proyecto con piezas divididas abre igual con cualquier combinación de los módulos de Dividir, y el .kura no cambia', async () => {
    const box = await addBox(300);
    expect((await split({ id: box.id, ...BED })).ok).toBe(true);
    const saved = captureProject(store());
    const bytes = encodeProject(saved);
    for (const id of SPLIT_IDS) expect(moduleStateIn(id, saved), id).toEqual([]);
    for (let mask = 0; mask < 1 << SPLIT_IDS.length; mask++) {
      SPLIT_IDS.forEach((id, i) => setRequestedModule(id, Boolean(mask & (1 << i))));
      const before = [...disabledModules()].sort();
      const opened = await store().openProject(async () => ({ name: 'Dividido.kura', bytes }));
      expect(opened, `combinación ${mask}`).toBe(true);
      // Mismas piezas, con sus uniones; el documento que se guardaría es el mismo y los interruptores no cambian.
      expect(decodeProject(encodeProject(captureProject(store()))), `combinación ${mask}`).toEqual(decodeProject(bytes));
      expect([...disabledModules()].sort()).toEqual(before);
    }
  }, 60_000);
});
