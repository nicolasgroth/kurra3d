/**
 * @file src/store/__tests__/hollowDrainNote.store.test.ts
 * @description Un orificio de drenaje que cortaría un tallo macizo no se hace y se dice en todos lados: queda anotado
 * para el panel Ahuecar hasta deshacer, y también sale en el resultado del comando `hollow_object`. La pieza conserva su
 * altura.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { initManifoldEngine, manifoldToMeshData } from '../../engine/manifoldKernel';
import type { SceneObject } from '../../types/kura';
import { hollowDrainNotes } from '../hollowDrainNotes';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

/** Hongo de punta: sombrero cónico de 40 mm sobre un tallo macizo de `stemMm`; el hueco termina justo encima del tallo. */
async function addMushroom(stemMm: number): Promise<SceneObject> {
  const box = await addBox(10);
  const W = await initManifoldEngine();
  const cap = W.Manifold.cylinder(20, stemMm / 2, 20, 96).translate([0, 0, 25]), stem = W.Manifold.cylinder(25.5, stemMm / 2, stemMm / 2, 48);
  const whole = W.Manifold.union([cap, stem]), up = whole.rotate([-90, 0, 0]);
  const mesh = manifoldToMeshData(up);
  for (const m of [cap, stem, whole, up]) m.delete();
  useKuraStore.setState((s) => ({ objects: s.objects.map((o) => (o.id === box.id ? { ...o, mesh } : o)) }));
  return byId(box.id)!;
}

/** Lo que lee el panel Ahuecar. */
const notes = (id: string) => hollowDrainNotes(byId(id)!.mesh).map((w) => w.code);

const height = (id: string) => {
  const ys = byId(id)!.mesh.positions.filter((_, i) => i % 3 === 1);
  return ys.reduce((m, y) => Math.max(m, y), -Infinity) - ys.reduce((m, y) => Math.min(m, y), Infinity);
};

describe('Ahuecar: el aviso del orificio de drenaje', () => {
  beforeEach(() => {
    resetStore();
    useKuraStore.setState({ language: 'es', layout: 'print' });
  });

  it('desde el panel: queda escrito hasta deshacer, y la pieza no pierde altura', async () => {
    const { id } = await addMushroom(4);
    const before = height(id);
    expect(notes(id)).toEqual([]);
    expect(await store().hollowObject(id, { enabled: true, wallThickness: 2, drainHole: true, drainHoleRadius: 4 })).toBe(true);
    expect(height(id)).toBeCloseTo(before, 1);
    expect(notes(id)).toEqual(['HOLLOW_DRAIN_ABOVE']);
    store().undo();
    expect(notes(id)).toEqual([]);
  });

  it('sin lugar para el orificio, la pieza queda anotada sin él', async () => {
    const box = await addBox(10);
    const W = await initManifoldEngine();
    // Alfiler: bola sobre un tallo macizo casi tan ancho como su hueco.
    const ball = W.Manifold.sphere(6, 64).translate([0, 0, 30]), stem = W.Manifold.cylinder(28, 4, 4, 48), whole = W.Manifold.union([ball, stem]), up = whole.rotate([-90, 0, 0]);
    const mesh = manifoldToMeshData(up);
    for (const m of [ball, stem, whole, up]) m.delete();
    useKuraStore.setState((s) => ({ objects: s.objects.map((o) => (o.id === box.id ? { ...o, mesh } : o)) }));
    expect(await store().hollowObject(box.id, { enabled: true, wallThickness: 2.2, drainHole: true, drainHoleRadius: 4 })).toBe(true);
    expect(notes(box.id)).toEqual(['HOLLOW_DRAIN_SKIPPED']);
    expect(byId(box.id)!.hollow?.drainHole).toBe(false);
  });

  it('desde el comando: el aviso viene en el resultado', async () => {
    const { id } = await addMushroom(4);
    const res = await store().executeCommand({ id: 'c', command: 'hollow_object', params: { id, wallThickness: 2, drainHole: true, drainHoleRadius: 4 } }, 'mcp');
    expect(res.ok).toBe(true);
    expect(JSON.stringify(res)).toMatch(/HOLLOW_DRAIN_ABOVE.*maxRadius/);
  });

  it('una caja normal: con su orificio y sin aviso', async () => {
    const { id } = await addBox(30);
    await store().hollowObject(id, { enabled: true, wallThickness: 2, drainHole: true, drainHoleRadius: 4 });
    expect(notes(id)).toEqual([]);
  });
});
