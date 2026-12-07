/**
 * @file mcp-server/src/__tests__/splitHollowTool.test.ts
 * @description `kura_split_for_bed` sin la app (motor headless) con un modelo ahuecado: el mismo modelo del recorrido
 * `e2e/dividir-hueco.spec.ts` (caja de 100 mm ahuecada con pared de 5 mm y cavidad cerrada, unida a una barra maciza de
 * 300 mm) se parte en dos por la barra. Las piezas suman el volumen del modelo ahuecado, la de la caja lleva el hueco
 * y no hay aviso `ASSEMBLY_VOLUME_MISMATCH`; y las piezas son las mismas que da el motor de la app con el mismo plan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import * as engine from '../../../src/engine/index';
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
  return { call, created };
}

describe('MCP sin la app: dividir un modelo ahuecado', () => {
  it('cada pieza conserva su parte del hueco y coincide con el motor de la app', async () => {
    const { call, created } = await connect();
    const volumeOf = (id: string) => {
      const o = created.headless.getObject(id);
      return engine.computeMeshStats(engine.applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale)).volumeMm3;
    };
    const box = await call('kura_create_primitive', { primitiveType: 'box', params: { width: 100, height: 60, depth: 60 }, position: [-150, 0, 0] });
    const solid = volumeOf(box.id);
    await call('kura_hollow_object', { objectId: box.id, wallThickness: 5, drainHole: false });
    const hollow = volumeOf(box.id);
    const cavity = solid - hollow;
    expect(cavity).toBeGreaterThan(150_000);
    const bar = await call('kura_create_primitive', { primitiveType: 'box', params: { width: 301, height: 60, depth: 60 }, position: [49.5, 0, 0] });
    const union = await call('kura_boolean_operation', { targetId: box.id, toolIds: [bar.id], operation: 'union' });
    const modelId = union.resultId as string;
    const model = volumeOf(modelId);
    const source = created.headless.getObject(modelId);
    const sourceCopy = { ...source, mesh: { ...source.mesh, positions: source.mesh.positions.slice(), indices: source.mesh.indices.slice() } };

    const bed = { bedWidthMm: 220, bedDepthMm: 220, bedHeightMm: 160 };
    const res = await call('kura_split_for_bed', { objectId: modelId, ...bed, allowRotation: false, detail: true });
    expect(res.parts).toHaveLength(2);
    const volumes = res.parts.map((p: { id: string }) => volumeOf(p.id)).sort((p: number, q: number) => p - q);
    const total = volumes[0] + volumes[1];
    expect(Math.abs(total + res.volumes.clearance + res.volumes.engraved - model)).toBeLessThan(0.005 * model);
    expect(JSON.stringify(res.warnings)).not.toContain('ASSEMBLY_VOLUME_MISMATCH');
    // La pieza de la caja va de X = −200 al plano: maciza pesaría (plano + 200) · 60 · 60.
    const plane = res.plan.planes[0].position as number;
    expect(plane).toBeGreaterThan(-95);
    expect(Math.abs((plane + 200) * 3600 - cavity - volumes[0])).toBeLessThan(0.01 * (plane + 200) * 3600);

    // El motor de la app, con el mismo plan, da las mismas piezas
    const plan = await engine.planBedSplit(sourceCopy, { widthMm: 220, depthMm: 220, heightMm: 160 }, {
      allowRotation: false, manualCuts: [{ axis: 'x', positionMm: plane }], connector: res.plan.connector ?? null,
    });
    const ref = await engine.executeBedSplitGeometry(sourceCopy, plan, { labels: 'none' });
    const refVolumes = ref.parts.map((p) => p.volumeMm3).sort((p, q) => p - q);
    expect(refVolumes[0]).toBeCloseTo(volumes[0], 0);
    expect(refVolumes[1]).toBeCloseTo(volumes[1], 0);
  }, 180_000);
});
