/**
 * @file src/store/__tests__/hollowDrainParity.test.ts
 * @description El drenaje del ahuecado sale hacia la cama según la pose de impresión, y la app (Command Bus), el MCP sin
 * interfaz y una receta sobre la misma pieza dan la misma malla: en Imprimir, en Armado con la pieza girada solo ahí y
 * con los valores por defecto. En la app es un solo paso de deshacer.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { applyTransformToMesh } from '../../engine';
import type { KuraCommandRequest, MeshData, SceneObject, Vec3 } from '../../types/kura';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

interface HeadlessLike {
  addObject(o: SceneObject): { id: string };
  getObject(id: string): SceneObject;
  hollowObject(id: string, o: { wallThickness: number; drainHole?: boolean; drainHoleRadius?: number }): Promise<{ id: string }>;
  runRecipe(i: { recipe: unknown; answers: unknown }): Promise<{ ok: boolean; change?: { added: SceneObject[] } }>;
  plates: { setLayout(p: Record<string, unknown>): unknown };
}
const HEADLESS_PATH = ['..', '..', '..', 'mcp-server', 'src', 'headlessEngine'].join('/');
const newHeadless = async (): Promise<HeadlessLike> => {
  const mod = (await import(/* @vite-ignore */ HEADLESS_PATH)) as { KuraHeadlessEngine: new () => HeadlessLike };
  return new mod.KuraHeadlessEngine();
};

const run = async (command: string, params: Record<string, unknown>) => {
  const res = await store().executeCommand({ id: 'drenaje', command: command as KuraCommandRequest['command'], params }, 'mcp');
  expect(res.ok, JSON.stringify(res)).toBe(true);
};

const recipe = (args: Record<string, unknown>) => ({
  format: 'kura.recipe/1', id: 'agente.ahuecar', version: '1.0.0', title: 'Ahuecar', author: 'Agente', license: 'MIT',
  params: [{ id: 'pieza', type: 'object', label: 'Pieza' }],
  steps: [{ id: 'h', op: 'hollow_object', args: { target: '=p.pieza', ...args } }],
  outputs: [{ ref: '@h', name: 'Hueca' }],
});

/** Área que falta en las caras de abajo y de arriba de la pieza con el giro `rotation`. */
function missing(mesh: MeshData, rotation: Vec3): { bottom: number; top: number } {
  const p = applyTransformToMesh(mesh, [0, 0, 0], rotation, [1, 1, 1]);
  let min = Infinity, max = -Infinity;
  for (let i = 1; i < p.positions.length; i += 3) { min = Math.min(min, p.positions[i]); max = Math.max(max, p.positions[i]); }
  const area = (y: number) => {
    let a = 0;
    for (let t = 0; t < p.indices.length; t += 3) {
      const [A, B, C] = [0, 1, 2].map((k) => p.indices[t + k] * 3);
      if (![A, B, C].every((v) => Math.abs(p.positions[v + 1] - y) < 0.01)) continue;
      const q = p.positions;
      a += Math.abs((q[B] - q[A]) * (q[C + 2] - q[A + 2]) - (q[C] - q[A]) * (q[B + 2] - q[A + 2])) / 2;
    }
    return a;
  };
  return { bottom: 900 - area(min), top: 900 - area(max) };
}

const FLIP: Vec3 = [Math.PI, 0, 0];
const NONE: Vec3 = [0, 0, 0];
const CASES: Array<[string, { print: Vec3; assembly?: Vec3 }]> = [
  ['en Imprimir, sin giro', { print: NONE }],
  ['en Imprimir, girada 180°', { print: FLIP }],
  ['en Armado, girada solo para armar', { print: NONE, assembly: FLIP }],
  ['en Armado, girada solo para imprimir', { print: FLIP, assembly: NONE }],
];

describe('drenaje hacia la cama: app, MCP sin interfaz y receta', () => {
  beforeEach(() => {
    resetStore();
    useKuraStore.setState({ layout: 'print' });
  });

  it.each(CASES)('%s: la misma malla, con el orificio en la cara de abajo al imprimir', async (_name, pose) => {
    const box = await addBox(30);
    store().setObjectTransform(box.id, { rotation: pose.print }, true);
    const head = await newHeadless();
    if (pose.assembly) {
      await run('set_layout', { layout: 'assembly' });
      store().setObjectTransform(box.id, { rotation: pose.assembly }, true);
      head.plates.setLayout({ layout: 'assembly' });
    }
    const source = structuredClone(byId(box.id)!);
    expect(Boolean(source.restPose)).toBe(Boolean(pose.assembly));
    head.addObject(source);

    // Sin radio: el valor por defecto también es el mismo.
    const args = { wallThickness: 2, drainHole: true };
    const answers = { pieza: { objectId: box.id, box: { min: [-15, -15, 0], max: [15, 15, 30] } } };
    const viaRecipe = await store().runRecipe({ recipe: recipe(args), answers });
    const headRecipe = await head.runRecipe({ recipe: recipe(args), answers });
    const steps = store().past.length;
    await run('hollow_object', { id: box.id, ...args });
    expect(store().past.length).toBe(steps + 1);
    await head.hollowObject(box.id, args);

    const app = byId(box.id)!.mesh;
    const lost = missing(app, pose.print);
    expect(lost.bottom).toBeGreaterThan(Math.PI * 16 * 0.95);
    expect(lost.bottom).toBeLessThan(Math.PI * 16 * 1.05);
    expect(Math.abs(lost.top)).toBeLessThan(0.5);
    if (!viaRecipe?.ok || !headRecipe.ok) throw new Error(JSON.stringify([viaRecipe, headRecipe]).slice(0, 600));
    for (const other of [head.getObject(box.id).mesh, viaRecipe.change.added[0].mesh, headRecipe.change!.added[0].mesh]) {
      expect(other.indices).toEqual(app.indices);
      expect(other.positions).toEqual(app.positions);
    }
    store().undo();
    expect(byId(box.id)!.mesh.indices.length).toBe(source.mesh.indices.length);
  }, 60_000);
});
