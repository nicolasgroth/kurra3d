/**
 * @file mcp-server/src/__tests__/headlessArrangeLocked.test.ts
 * @description Distribuir en la cama sin la app (`kura_align_objects` con `arrange_grid` en el motor headless) con una
 * pieza bloqueada: la bloqueada no se mueve, nada queda encima de ella y lo que no cabe se queda donde estaba con
 * `fitsBed: false`, igual que en la app.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { footprintOf } from '../../../src/core/scene/freeSpot';
import { KuraHeadlessEngine } from '../headlessEngine.js';

type Obj = ReturnType<KuraHeadlessEngine['getObject']>;
const fp = (o: Obj) => footprintOf(o.mesh, o.position, o.rotation, o.scale)!;
const overlaps = (a: Obj, b: Obj) => {
  const p = fp(a), q = fp(b);
  return p.minX < q.maxX - 1e-6 && q.minX < p.maxX - 1e-6 && p.minZ < q.maxZ - 1e-6 && q.minZ < p.maxZ - 1e-6;
};
const box = (h: KuraHeadlessEngine, size: number) => h.createPrimitive({ primitiveType: 'box', params: { width: size, height: size, depth: size } });

describe('distribuir sin la app con una pieza bloqueada', () => {
  it('la bloqueada no se mueve y nada queda encima de ella', async () => {
    const h = new KuraHeadlessEngine();
    const locked = await box(h, 40);
    const others = [await box(h, 20), await box(h, 20), await box(h, 20), await box(h, 20)];
    h.transformObject(locked.id, { locked: true });
    const before = [...h.getObject(locked.id).position];
    const res = h.alignObjects([locked.id, ...others.map((o) => o.id)], 'arrange_grid');
    expect(res.fitsBed).toBe(true);
    expect(h.getObject(locked.id).position).toEqual(before);
    for (const o of others) expect(overlaps(h.getObject(o.id), h.getObject(locked.id))).toBe(false);
    for (let i = 0; i < others.length; i++) for (let j = i + 1; j < others.length; j++) {
      expect(overlaps(h.getObject(others[i].id), h.getObject(others[j].id))).toBe(false);
    }
  });

  it('lo que no cabe se queda donde estaba y se informa con fitsBed: false', async () => {
    const h = new KuraHeadlessEngine();
    const locked = await box(h, 196);
    const big = await box(h, 60);
    const small = await box(h, 8);
    h.transformObject(locked.id, { locked: true });
    const bigBefore = [...h.getObject(big.id).position];
    const res = h.alignObjects([big.id, small.id], 'arrange_grid');
    expect(res.fitsBed).toBe(false);
    expect(h.getObject(big.id).position).toEqual(bigBefore);
    expect(overlaps(h.getObject(small.id), h.getObject(locked.id))).toBe(false);
  });

  it('sin bloqueadas cabe y se informa fitsBed: true', async () => {
    const h = new KuraHeadlessEngine();
    const a = await box(h, 20);
    const b = await box(h, 20);
    expect(h.alignObjects([a.id, b.id], 'arrange_grid').fitsBed).toBe(true);
    expect(overlaps(h.getObject(a.id), h.getObject(b.id))).toBe(false);
  });
});
