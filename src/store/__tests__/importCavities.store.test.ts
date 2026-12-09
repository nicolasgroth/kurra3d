/**
 * @file src/store/__tests__/importCavities.store.test.ts
 * @description «Una cavidad no es un cuerpo» en la app y en MCP (criterios 5, 6 y 8 del lote
 * fix/flujo-principal-defectos): importar un sólido con cavidades cerradas no avisa de cuerpos separados ni ofrece
 * «Separar cuerpos» (ni en el catálogo de acciones ni por el comando); un archivo con dos cuerpos sueltos, uno hueco,
 * avisa 2 cuerpos y al separarlos quedan 2 piezas, la hueca con su cavidad y el volumen neto igual; sin interfaz
 * (MCP) separa igual.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cachedMeshBodies, countMeshShells } from '../../core/scene/meshBodies';
import { computeMeshStats } from '../../engine';
import type { KuraCommandRequest, SceneObject } from '../../types/kura';
import { actionAvailability } from '../actionsCatalog';
import type { CommandBusResponse } from '../commandBus';
import { resetStore, store } from './storeTestUtils';

type Box = [[number, number, number], [number, number, number]];
const TRIS = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

/** STL ASCII con cajas; las marcadas `inward` van invertidas (cavidades). */
function boxesStl(boxes: Array<{ box: Box; inward?: boolean }>): ArrayBuffer {
  const lines = ['solid c'];
  for (const { box: [a, b], inward } of boxes) {
    const v = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
    for (const [i, j, k] of TRIS) {
      const t = inward ? [i, k, j] : [i, j, k];
      lines.push('facet normal 0 0 0', 'outer loop', ...t.map((n) => `vertex ${v[n].join(' ')}`), 'endloop', 'endfacet');
    }
  }
  lines.push('endsolid c');
  return new TextEncoder().encode(lines.join('\n')).buffer as ArrayBuffer;
}

const OUTER: Box = [[0, 0, 0], [60, 60, 40]];
const CAV1: Box = [[5, 5, 5], [25, 25, 25]];
const CAV2: Box = [[35, 35, 5], [55, 55, 15]];
const LOOSE: Box = [[100, 0, 0], [120, 20, 20]];
const vol = ([a, b]: Box) => (b[0] - a[0]) * (b[1] - a[1]) * (b[2] - a[2]);
const multiBodyToast = () => store().toasts.find((t) => t.text.includes('cuerpos separados'));

async function importStl(name: string, data: ArrayBuffer): Promise<SceneObject> {
  await store().importModelFiles([{ name, read: async () => data }]);
  expect(store().objects).toHaveLength(1);
  return store().objects[0];
}

async function bus(command: string, params: Record<string, unknown>): Promise<CommandBusResponse> {
  return (await store().executeCommand({ id: 'c', command: command as KuraCommandRequest['command'], params }, 'mcp')) as CommandBusResponse;
}

describe('una cavidad no es un cuerpo', () => {
  beforeEach(() => resetStore());

  it('un sólido con dos cavidades cerradas: sin aviso, sin «Separar cuerpos» y el comando no lo parte', async () => {
    const obj = await importStl('hueca.stl', boxesStl([{ box: OUTER }, { box: CAV1, inward: true }, { box: CAV2, inward: true }]));
    expect(countMeshShells(obj.mesh)).toBe(3);
    expect(cachedMeshBodies(obj.mesh)).toBe(1);
    expect(computeMeshStats(obj.mesh).volumeMm3).toBeCloseTo(vol(OUTER) - vol(CAV1) - vol(CAV2), 3);
    expect(multiBodyToast()).toBeUndefined();
    store().setSelection([obj.id]);
    expect(actionAvailability(store(), 'splitParts')).toEqual({ enabled: false, reason: 'rediseno.reason.singleBody' });
    const res = await bus('separate_bodies', { id: obj.id });
    expect(res.ok).toBe(true);
    expect(store().objects).toHaveLength(1);
    expect(countMeshShells(store().objects[0].mesh)).toBe(3);
  });

  it('dos cuerpos sueltos, uno hueco: avisa 2 y «Separar cuerpos» deja 2 piezas con el mismo volumen neto', async () => {
    const obj = await importStl('dos.stl', boxesStl([{ box: OUTER }, { box: CAV1, inward: true }, { box: LOOSE }]));
    const before = computeMeshStats(obj.mesh).volumeMm3;
    const toast = multiBodyToast();
    expect(toast?.text).toContain('trae 2 cuerpos separados');
    expect(toast?.action?.label).toBe('Separar cuerpos');
    toast!.action!.run();
    await vi.waitFor(() => expect(store().objects).toHaveLength(2));
    const volumes = store().objects.map((o) => computeMeshStats(o.mesh).volumeMm3).sort((a, b) => b - a);
    expect(volumes[0]).toBeCloseTo(vol(OUTER) - vol(CAV1), 3);
    expect(volumes[1]).toBeCloseTo(vol(LOOSE), 3);
    expect(Math.abs(volumes[0] + volumes[1] - before) / before).toBeLessThan(1e-6);
    const hollow = store().objects.find((o) => countMeshShells(o.mesh) === 2);
    expect(hollow && cachedMeshBodies(hollow.mesh)).toBe(1);
  });

  it('sin interfaz (MCP) separa igual: 2 piezas, la hueca con su cavidad', async () => {
    const obj = await importStl('dos.stl', boxesStl([{ box: OUTER }, { box: CAV1, inward: true }, { box: LOOSE }]));
    const path = ['..', '..', '..', 'mcp-server', 'src', 'headlessEngine'].join('/');
    const mod = (await import(/* @vite-ignore */ path)) as {
      KuraHeadlessEngine: new () => {
        addObject(o: SceneObject): { id: string };
        splitDisconnected(id: string): Promise<{ parts: Array<{ id: string }> }>;
        readonlyObjects(): readonly SceneObject[];
      };
    };
    const h = new mod.KuraHeadlessEngine();
    const { id } = h.addObject({ ...obj });
    const { parts } = await h.splitDisconnected(id);
    expect(parts).toHaveLength(2);
    const head = h.readonlyObjects().map((o) => computeMeshStats(o.mesh).volumeMm3).sort((a, b) => b - a);
    const app = await store().separateBodies(obj.id);
    const appVolumes = app.map((o) => computeMeshStats(o.mesh).volumeMm3).sort((a, b) => b - a);
    head.forEach((v, i) => expect(v).toBeCloseTo(appVolumes[i], 6));
    expect(h.readonlyObjects().map((o) => countMeshShells(o.mesh)).sort()).toEqual([1, 2]);
  });
});
