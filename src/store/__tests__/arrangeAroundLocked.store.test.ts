/**
 * @file src/store/__tests__/arrangeAroundLocked.store.test.ts
 * @description «Distribuir en cama» con una pieza bloqueada (M4 del QA de Clásico): la bloqueada no se mueve y cuenta
 * como espacio ocupado (0 solapes con ella), lo que no cabe se queda donde estaba con el aviso de cama sin espacio, y
 * sin piezas bloqueadas el resultado es el de siempre. Con y sin placas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { footprintOf } from '../../core/scene/freeSpot';
import type { SceneObject } from '../../types/kura';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

const fp = (o: SceneObject) => footprintOf(o.mesh, o.position, o.rotation, o.scale)!;
const overlaps = (a: SceneObject, b: SceneObject) => {
  const p = fp(a), q = fp(b);
  return p.minX < q.maxX - 1e-6 && q.minX < p.maxX - 1e-6 && p.minZ < q.maxZ - 1e-6 && q.minZ < p.maxZ - 1e-6;
};
const lock = (id: string) => store().updateObjectsMeta([id], { locked: true });
const arrange = (ids: string[]) => {
  store().setSelection(ids);
  return store().alignSelectedObjects('arrange_grid');
};
const toastTexts = () => [...store().toasts, ...(store().toastHistory ?? [])].map((t) => t.text);

describe('distribuir en cama con una pieza bloqueada', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', toastHistory: [] });
  });

  it('sin placas: la bloqueada no se mueve y nada queda encima de ella', async () => {
    const locked = await addBox(40, [0, 0, 0], { name: 'Bloq' });
    const others = [];
    for (let i = 0; i < 6; i++) others.push(await addBox(20, [i * 3, 0, i * 2], { name: `P${i}` }));
    lock(locked.id);
    const before = byId(locked.id)!.position;
    const res = arrange([locked.id, ...others.map((o) => o.id)]);
    expect(res?.fitsBed).toBe(true);
    expect(byId(locked.id)!.position).toEqual(before);
    const placed = others.map((o) => byId(o.id)!);
    for (const p of placed) expect(overlaps(p, byId(locked.id)!), p.name).toBe(false);
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) expect(overlaps(placed[i], placed[j])).toBe(false);
    for (const p of placed) expect(fp(p).minX >= -store().printerProfile.bedWidthMm / 2 - 1e-6).toBe(true);
  });

  it('con placas: una bloqueada de la placa 1 cuenta como ocupada; las de la placa 2 no se miran', async () => {
    const locked = await addBox(30, [0, 0, 0], { name: 'Bloq' });
    const a = await addBox(20, [5, 0, 0], { name: 'A' });
    const b = await addBox(20, [8, 0, 3], { name: 'B' });
    store().createPlate();
    store().setActivePlate(store().plates[0].id);
    lock(locked.id);
    arrange([a.id, b.id]);
    expect(byId(locked.id)!.position).toEqual(locked.position);
    expect(overlaps(byId(a.id)!, byId(locked.id)!)).toBe(false);
    expect(overlaps(byId(b.id)!, byId(locked.id)!)).toBe(false);
    expect(overlaps(byId(a.id)!, byId(b.id)!)).toBe(false);
  });

  it('con placas: una bloqueada de la placa 2 que pisa la zona de la placa 1 no cuenta como ocupada', async () => {
    const a = await addBox(20, [5, 0, 0], { name: 'A' });
    const b = await addBox(20, [8, 0, 3], { name: 'B' });
    const p2 = store().createPlate()!;
    store().setActivePlate(store().plates[0].id);
    const other = await addBox(30, [0, 0, 0], { name: 'Bloq2' });
    // Bloqueada asignada a la placa 2 aunque está en el centro de la cama de la placa 1.
    useKuraStore.setState({ objects: store().objects.map((o) => (o.id === other.id ? { ...o, plateRef: p2.id, locked: true } : o)) });
    arrange([a.id, b.id]);
    expect(byId(other.id)!.position).toEqual(other.position);
    expect(byId(other.id)!.plateRef).toBe(p2.id);
    // Las dos quedan en los estantes de siempre (20 + 8 + 20 mm centrados): la de la placa 2 no se miró.
    const xs = [byId(a.id)!, byId(b.id)!].map((o) => o.position[0]).sort((m, n) => m - n);
    expect(xs[0]).toBeCloseTo(-14, 6);
    expect(xs[1]).toBeCloseTo(14, 6);
    for (const o of [byId(a.id)!, byId(b.id)!]) expect(o.position[2]).toBeCloseTo(0, 6);
  });

  it('lo que no cabe se queda donde estaba y se avisa con el mensaje de cama sin espacio', async () => {
    const { bedWidthMm, bedDepthMm } = store().printerProfile;
    // La bloqueada ocupa casi toda la cama: queda una franja de 30 mm por lado, donde cabe la chica y no la grande.
    const locked = await addBox(Math.min(bedWidthMm, bedDepthMm) - 60, [0, 0, 0], { name: 'Bloq' });
    const big = await addBox(60, [400, 0, 0], { name: 'Grande' });
    const small = await addBox(8, [420, 0, 80], { name: 'Chica' });
    lock(locked.id);
    const bigBefore = byId(big.id)!.position;
    const res = arrange([big.id, small.id]);
    expect(res?.fitsBed).toBe(false);
    expect(byId(big.id)!.position).toEqual(bigBefore);
    expect(byId(locked.id)!.position).toEqual(locked.position);
    expect(overlaps(byId(small.id)!, byId(locked.id)!)).toBe(false);
    expect(byId(small.id)!.position).not.toEqual(small.position);
    expect(toastTexts().some((t) => /no cabe|no caben/i.test(t)), toastTexts().join(' | ')).toBe(true);
  });

  it('si no cabe ninguna junto a la bloqueada: nada se mueve, no hay paso y se avisa', async () => {
    const { bedWidthMm, bedDepthMm } = store().printerProfile;
    const locked = await addBox(Math.min(bedWidthMm, bedDepthMm) - 10, [0, 0, 0], { name: 'Bloq' });
    const a = await addBox(30, [400, 0, 0], { name: 'A' });
    const b = await addBox(30, [450, 0, 0], { name: 'B' });
    lock(locked.id);
    const steps = store().past.length;
    const res = arrange([a.id, b.id]);
    expect(res).toEqual({ moved: 0, fitsBed: false });
    expect(store().past.length).toBe(steps);
    expect(byId(a.id)!.position).toEqual(a.position);
    expect(byId(b.id)!.position).toEqual(b.position);
    expect(byId(locked.id)!.position).toEqual(locked.position);
    expect(toastTexts().some((t) => /no cabe/i.test(t)), toastTexts().join(' | ')).toBe(true);
  });

  it('sin piezas bloqueadas el resultado es el de siempre', async () => {
    const pieces = [];
    for (let i = 0; i < 5; i++) pieces.push(await addBox(10 + i * 4, [i * 2, 0, i], { name: `P${i}` }));
    const before = pieces.map((p) => byId(p.id)!.position[1]);
    arrange(pieces.map((p) => p.id));
    // Una fila por fondo descendente (26, 22, 18, 14 y 10 mm, 8 mm entre ellas: 122 mm), centrada en X; en Z cada una
    // con su borde trasero en −13 (la mitad del fondo de la fila).
    const expected: Array<[number, number]> = [[56, -8], [36, -6], [12, -4], [-16, -2], [-48, 0]];
    pieces.forEach((p, i) => {
      const pos = byId(p.id)!.position;
      expect(pos[0], p.name).toBeCloseTo(expected[i][0], 6);
      expect(pos[2], p.name).toBeCloseTo(expected[i][1], 6);
      expect(pos[1]).toBeCloseTo(before[i], 6);
    });
  });
});
