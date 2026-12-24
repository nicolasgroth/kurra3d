/**
 * @file src/store/__tests__/holeNoticeButton.test.ts
 * @description Los avisos al crear una pieza negativa (cubo, rosca de agujero, imán, torreta) nombran el botón de restar
 * con el rótulo que muestra el visor en ese momento, en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { CABLE_PASS_DEFAULTS } from '../../core/addons/cablePassPresets';
import { KEYHOLE_DEFAULTS } from '../../core/addons/keyholePresets';
import { MAGNET_DEFAULTS } from '../../core/addons/magnetPocket';
import { SCREW_BOSS_DEFAULTS } from '../../core/addons/screwBossPresets';
import type { LanguageCode } from '../../types/kura';
import { placementText } from '../addonPlacement';
import { cablePassPanel } from '../cablePassPanel';
import { applyHolesLabel } from '../holeScopeLabel';
import { keyholePanel } from '../keyholePanel';
import { placeMagnetAt } from '../magnetPanel';
import { placeScrewBossAt } from '../screwBossPanel';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

const LANGUAGES: LanguageCode[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];
const visibleButton = () => applyHolesLabel(store().language, store().objects, store().selectedIds);
/** Aviso de lo recién creado (los de pared u otras advertencias llegan después). */
const notice = (part: string) => store().toastHistory.find((x) => x.text.includes(part))?.text;

beforeEach(async () => {
  await resetStore();
  store().resetMessages();
});

describe('avisos al restar', () => {
  it('el primero dice «Aplicar 1 resta» y el segundo «Aplicar 2 restas», como el botón', async () => {
    const box = await addBox(30, [0, 0, 0], { name: 'Base' });
    await store().addSubtractHelperPrimitive('box', box.id);
    expect(visibleButton()).toBe('Aplicar 1 resta');
    expect(notice('Pieza negativa agregada')).toContain('luego pulsa «Aplicar 1 resta».');
    store().resetMessages();
    await store().addSubtractHelperPrimitive('sphere', box.id);
    expect(visibleButton()).toBe('Aplicar 2 restas');
    expect(notice('Pieza negativa agregada')).toContain('luego pulsa «Aplicar 2 restas».');
  });

  it('agujero roscado, imán y torreta también nombran el botón que se ve', async () => {
    const box = await addBox(30, [0, 0, 0], { name: 'Base' });
    await store().createThreadObject({ kind: 'hole', diameterMm: 8, pitchMm: 1.25, lengthMm: 10 }, { targetId: box.id });
    expect(notice('agrupada con «Base»')).toContain(`«${visibleButton()}»`);
    store().resetMessages();
    const at = { hostId: box.id, point: [8, 30, 8] as [number, number, number], normal: [0, 1, 0] as [number, number, number] };
    await store().addMagnetPocket({ ...at, params: MAGNET_DEFAULTS });
    expect(notice('para abrir el hueco')).toContain(`Usa «${visibleButton()}»`);
    store().resetMessages();
    await store().addScrewBoss({ ...at, point: [-6, 30, -6], params: SCREW_BOSS_DEFAULTS });
    expect(notice('abre el agujero')).toContain(`«${visibleButton()}»`);
  });

  it('colgar en el muro y paso de cable también lo nombran', async () => {
    const box = await addBox(40, [0, 0, 0], { name: 'Base' });
    await store().addKeyhole({ hostId: box.id, point: [0, 25, 20], normal: [0, 0, 1], params: KEYHOLE_DEFAULTS });
    expect(notice('para restarlo')).toContain(`Usa «${visibleButton()}»`);
    store().resetMessages();
    await store().addCablePass({ hostId: box.id, point: [20, 12, 0], normal: [1, 0, 0], params: CABLE_PASS_DEFAULTS });
    expect(notice('para restarlo')).toContain(`Usa «${visibleButton()}»`);
  });

  it('colocados desde su panel, el aviso corto también lo nombra: primero 1 resta y luego 2', async () => {
    const top = [[8, 40, 8], [-8, 40, -8]] as [number, number, number][];
    const up: [number, number, number] = [0, 1, 0];
    const panels = [
      ['Imán', (id: string, i: number) => placeMagnetAt(id, top[i], up)],
      ['Torreta', (id: string, i: number) => placeScrewBossAt(id, top[i], up)],
      ['Colgador', (id: string, i: number) => keyholePanel.placeAt(id, [i * 20 - 10, 20, 20], [0, 0, 1])],
      ['Paso de cable', (id: string, i: number) => cablePassPanel.placeAt(id, [i * 20 - 10, 20, 20], [0, 0, 1])],
    ] as const;
    for (const [name, place] of panels) {
      await resetStore();
      store().resetMessages();
      const box = await addBox(40, [0, 0, 0], { name: 'Base' });
      for (const i of [0, 1]) {
        expect(await place(box.id, i), name).toBe(true);
        expect(visibleButton()).toBe(i === 0 ? 'Aplicar 1 resta' : 'Aplicar 2 restas');
        expect(store().toasts.at(-1)?.text, name).toMatch(new RegExp(`^${name}.* agregad[oa]\\. Luego usa «${visibleButton()}»\\.`));
      }
    }
  });

  it('con dos piezas seleccionadas el botón no alcanza al recién colocado: el aviso no lo nombra', async () => {
    const box = await addBox(40, [0, 0, 0], { name: 'Base' });
    const other = await addBox(20, [80, 0, 0], { name: 'Otra' });
    useKuraStore.setState({ selectedIds: [box.id, other.id] });
    for (const place of [
      () => placeMagnetAt(box.id, [8, 40, 8], [0, 1, 0]),
      () => placeScrewBossAt(box.id, [-8, 40, -8], [0, 1, 0]),
      () => keyholePanel.placeAt(box.id, [-10, 20, 20], [0, 0, 1]),
      () => cablePassPanel.placeAt(box.id, [10, 20, 20], [0, 0, 1]),
    ]) {
      expect(await place()).toBe(true);
      expect(store().selectedIds).toEqual([box.id, other.id]);
      expect(store().toasts.at(-1)!.text).toMatch(/ agregad[oa]\./);
      expect(store().toasts.at(-1)!.text).not.toMatch(/Aplicar|Luego usa/);
    }
  });

  it('con la única pieza bloqueada el botón no se ve: el aviso dice qué falta en vez de nombrarlo', async () => {
    const box = await addBox(30, [0, 0, 0], { name: 'Base' });
    useKuraStore.setState((s) => ({ objects: s.objects.map((o) => ({ ...o, locked: true })) }));
    store().resetMessages();
    await store().addSubtractHelperPrimitive('box', box.id);
    expect(notice('Pieza negativa agregada')).toBe('Pieza negativa agregada. Para restarla hace falta una pieza sólida visible y sin bloquear.');
    store().resetMessages();
    expect(await store().applyHolesOnSolids()).toBe(false);
    expect(store().toasts.at(-1)?.text, 'la paleta y el atajo también dicen qué falta').toContain('sin bloquear');
    expect(placementText('magnet.placed', 'Imán', null)).not.toMatch(/Aplicar|Luego usa/);
    useKuraStore.setState((s) => ({ objects: s.objects.map((o) => ({ ...o, locked: false })) }));
    expect(placementText('magnet.placed', 'Imán', null)).toContain(`Luego usa «${visibleButton()}»`);
  });

  it.each(LANGUAGES)('%s: el aviso lleva el rótulo del botón y no queda ninguna marca sin resolver', async (language) => {
    const box = await addBox(30);
    store().setLanguage(language);
    store().resetMessages();
    await store().addSubtractHelperPrimitive('box', box.id);
    const text = store().toastHistory.at(-1)!.text;
    expect(text).toContain(visibleButton());
    expect(text).not.toMatch(/[{}]/);
  });
});
