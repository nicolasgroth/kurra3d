/**
 * @file mcp-server/src/__tests__/repairHoleWarningsHeadless.test.ts
 * @description `kura_repair_mesh` sin la app (criterios 1 y 8 de `docs/diseno/REPARAR_REMATE.md`): un cubo de 100 mm con
 * un cuadrado abierto suelto se repara quitando el cuadrado, sin informar agujeros cerrados ni avisar de un agujero grande;
 * el mismo cubo sin una cara entrega el aviso de agujero grande una sola vez, con 100 mm.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { buildSceneObject, HEADLESS_BUILD_POLICY } from '../../../src/core/scene/sceneObjects';
import { boxesMesh } from '../../../src/engine/__tests__/repairFixtures';
import type { MeshData } from '../../../src/types/kura';
import { createKuraMcpServer } from '../index.js';

const open: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (open.length) await open.pop()?.();
});

async function connect() {
  const created = createKuraMcpServer({ bridgePort: 0 });
  const { server, bridge } = created;
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'qa', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  open.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content as Array<{ text?: string }>).map((c) => c.text ?? '').join('');
    expect(Boolean(r.isError), text).toBe(false);
    return JSON.parse(text);
  };
  const headless = (created as unknown as { headless: { objects: Map<string, unknown> } }).headless;
  const add = (id: string, mesh: MeshData) => {
    const obj = buildSceneObject({ id, name: id, source: 'import', mesh, position: [0, 0, 0], color: '#38bdf8' } as never, HEADLESS_BUILD_POLICY);
    headless.objects.set(obj.id, obj);
    return obj.id;
  };
  return { call, add };
}

/** El cubo de 100 mm (sin la cara de arriba si `openTop`) y un cuadrado abierto suelto de 60 mm (2 triángulos). */
function cubeAndSquare(openTop: boolean): MeshData {
  const c = boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]);
  const cubeIdx = Array.from(c.indices).filter((_, i) => !openTop || (((i / 3) | 0) !== 2 && ((i / 3) | 0) !== 3));
  const positions = new Float32Array([...c.positions, 200, 0, 0, 260, 0, 0, 260, 60, 0, 200, 60, 0]);
  const indices = new Uint32Array([...cubeIdx, 8, 9, 10, 8, 10, 11]);
  return { positions, indices, normals: new Float32Array(positions.length) };
}

type Warning = { code: string; params?: Record<string, number> };
const large = (res: { warnings?: Warning[] }) => (res.warnings ?? []).filter((w) => w.code === 'REPAIR_LARGE_HOLES_FILLED');

describe('kura_repair_mesh sin la app: agujeros cerrados y su aviso', () => {
  it('cubo + cuadrado suelto: la parte se quita, sin agujeros cerrados ni aviso', async () => {
    const { call, add } = await connect();
    const r = await call('kura_repair_mesh', { objectId: add('cube_square', cubeAndSquare(false)) });
    expect(r.actions.filledHoles).toBe(0);
    expect(r.actions.addedTriangles).toBe(0);
    expect(r.actions.removedShells).toBe(1);
    expect(large(r)).toEqual([]);
    expect(r.object.stats.isManifold).toBe(true);
  });

  it('cubo sin una cara + cuadrado suelto: el aviso de agujero grande llega una vez, con 100 mm', async () => {
    const { call, add } = await connect();
    const r = await call('kura_repair_mesh', { objectId: add('open_cube_square', cubeAndSquare(true)) });
    expect(r.actions.filledHoles).toBe(1);
    expect(r.actions.removedShells).toBe(1);
    const w = large(r);
    expect(w).toHaveLength(1);
    expect(w[0].params?.count).toBe(1);
    expect(w[0].params?.sizeMm).toBeCloseTo(100, 3);
    expect(r.object.stats.volumeMm3).toBeCloseTo(1e6, -1);
  });
});
