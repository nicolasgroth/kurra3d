/**
 * @file src/store/__tests__/duplicateInAssembly.store.test.ts
 * @description Duplicar en Armado (M3 del QA de Clásico): la copia recibe su propia pose de impresión, desplazada como
 * al duplicar en Imprimir, y al volver a Imprimir original y copia no se solapan (una pieza, un grupo y una pieza
 * dividida en partes). En Armado la copia queda donde siempre, y duplicar en Imprimir no cambia.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { footprintOf } from '../../core/scene/freeSpot';
import type { SceneObject, SplitPartMetadata, Vec3 } from '../../types/kura';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

const box = (o: SceneObject) => footprintOf(o.mesh, o.position, o.rotation, o.scale)!;
const overlaps = (a: SceneObject, b: SceneObject) => {
  const p = box(a), q = box(b);
  return p.minX < q.maxX - 1e-6 && q.minX < p.maxX - 1e-6 && p.minZ < q.maxZ - 1e-6 && q.minZ < p.maxZ - 1e-6;
};
const noOverlaps = (objects: SceneObject[]) => {
  for (let i = 0; i < objects.length; i++) for (let j = i + 1; j < objects.length; j++) {
    expect(overlaps(objects[i], objects[j]), `${objects[i].name} / ${objects[j].name}`).toBe(false);
  }
};

const splitMeta = (code: string, assembly: Vec3, print: Vec3): SplitPartMetadata => ({
  groupId: 'g', code, cell: [0, 0, 0], jointLabels: [],
  assembly: { position: assembly, rotation: [0, 0, 0] },
  print: { position: print, rotation: [0, 0, 0], plate: 0, downFace: '-y' },
});

describe('duplicar en Armado', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print' });
  });

  it('una pieza: en Armado la copia queda donde siempre; al volver a Imprimir no pisa al original', async () => {
    const a = await addBox(30, [0, 0, 0], { name: 'A' });
    const b = await addBox(30, [60, 0, 0], { name: 'B' });
    expect(store().setLayout('assembly')).toBe(true);
    store().setSelection([b.id]);
    const [copy] = store().duplicateObjects();
    // Lo de siempre en Armado: +15 mm o, si así pisa algo, el primer hueco libre.
    const assemblyPose = [...byId(copy.id)!.position];
    expect(overlaps(byId(copy.id)!, byId(b.id)!)).toBe(false);
    expect(byId(copy.id)!.restPose).toBeDefined();
    expect(byId(copy.id)!.restPose!.position).not.toEqual(byId(b.id)!.restPose!.position);
    store().setLayout('print');
    noOverlaps(store().objects);
    expect(byId(a.id)!.position).toEqual(a.position);
    expect(byId(b.id)!.position).toEqual(b.position);
    // Ida y vuelta: en Armado la copia sigue donde quedó al duplicar.
    store().setLayout('assembly');
    expect(byId(copy.id)!.position).toEqual(assemblyPose);
  });

  it('un grupo: las copias no pisan nada en Imprimir y conservan su disposición relativa', async () => {
    const a = await addBox(20, [0, 0, 0], { name: 'G1' });
    const b = await addBox(20, [25, 0, 0], { name: 'G2' });
    store().groupObjects([a.id, b.id], 'Grupo');
    store().setLayout('assembly');
    store().setSelection([a.id, b.id]);
    const copies = store().duplicateObjects();
    expect(copies).toHaveLength(2);
    store().setLayout('print');
    noOverlaps(store().objects);
    const [c1, c2] = copies.map((c) => byId(c.id)!);
    expect(c2.position[0] - c1.position[0]).toBeCloseTo(25, 6);
    expect(c2.position[2] - c1.position[2]).toBeCloseTo(0, 6);
  });

  it('una pieza dividida en partes: las copias de las partes no pisan a las originales en Imprimir', async () => {
    const p1 = await addBox(20, [0, 0, 0], { name: 'A1' });
    const p2 = await addBox(20, [30, 0, 0], { name: 'A2' });
    useKuraStore.setState({
      objects: store().objects.map((o) => o.id === p1.id
        ? { ...o, metadata: { split: splitMeta('A1', [0, 0, 0], [0, 0, 0]) } }
        : { ...o, metadata: { split: splitMeta('A2', [20, 0, 0], [30, 0, 0]) } }),
    });
    store().setLayout('assembly');
    expect(byId(p2.id)!.position[0]).toBeCloseTo(20, 6);
    store().setSelection([p1.id, p2.id]);
    store().duplicateObjects();
    store().setLayout('print');
    noOverlaps(store().objects);
    expect(byId(p1.id)!.position).toEqual(p1.position);
    expect(byId(p2.id)!.position).toEqual(p2.position);
  });

  it('en Imprimir, duplicar da lo de siempre (+15 mm en X y Z, o el primer hueco libre)', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().setSelection([a.id]);
    const [copy] = store().duplicateObjects();
    expect(copy.position).toEqual([15, a.position[1], 15]);
    expect(byId(copy.id)!.restPose).toBeUndefined();
  });
});
