/**
 * @file mcp-server/src/__tests__/keptHalfParity.test.ts
 * @description `kura_plane_cut` con `keptHalfPlacement`: el esquema anuncia el parámetro con `inPlace` por
 * defecto (contrato anterior) y el motor sin interfaz deja la mitad conservada en el mismo sitio que la app
 * (función compartida `resolveKeptHalf`): inPlace flota, dropToBed toca la cama en el mismo X/Y y freeSpot
 * la apoya sin pisar a otro objeto. Y cada combinación de eje, mitades y colocación deja las cajas donde las deja la app,
 * por el puente real, con la cama libre y con otra pieza en el camino.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { KEPT_HALF_PLACEMENTS } from '../../../src/core/scene/keptHalf';
import { exactWorldBounds } from '../../../src/core/scene/meshBox';
import { KuraHeadlessEngine } from '../headlessEngine.js';
import { createKuraMcpServer } from '../index.js';
import { MODES, openSide, type Mode } from './liveParityTestUtils.js';

const open: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (open.length) await open.pop()?.();
});

const cut = { axis: 'z' as const, offset: 0, connectorType: 'none' as const, connectorSize: 4, connectorDepth: 5, tolerance: 0.25, connectorCount: 2, keepMode: 'positive' as const };

/** Altura de la base (Z del usuario) de un resumen de objeto: posición Z menos la mitad de la altura si está centrada. */
async function keptBase(placement: 'inPlace' | 'dropToBed' | 'freeSpot') {
  const h = new KuraHeadlessEngine();
  const box = await h.createPrimitive({ primitiveType: 'box', params: { width: 30, height: 30, depth: 30 }, position: [0, 0, 15] });
  const res = await h.planeCut(box.id, { ...cut, keptHalfPlacement: placement });
  expect(res.parts).toHaveLength(1);
  const half = h.getObject(res.parts[0].id);
  const ys = [];
  for (let i = 1; i < half.mesh.positions.length; i += 3) ys.push(half.mesh.positions[i]);
  return { base: half.position[1] + Math.min(...ys), x: half.position[0] };
}

describe('mitad conservada: MCP sin interfaz', () => {
  it('kura_plane_cut anuncia keptHalfPlacement con inPlace por defecto', async () => {
    const { server, bridge } = createKuraMcpServer({ bridgePort: 0 });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'qa', version: '1' });
    await Promise.all([server.connect(a), client.connect(b)]);
    open.push(async () => { await client.close(); await server.close(); await bridge.close(); });
    const tool = (await client.listTools()).tools.find((t) => t.name === 'kura_plane_cut')!;
    const props = (tool.inputSchema as { properties: Record<string, { default?: unknown; enum?: string[] }> }).properties;
    expect(props.keptHalfPlacement.default).toBe('inPlace');
    expect(props.keptHalfPlacement.enum).toEqual([...KEPT_HALF_PLACEMENTS]);
  }, 30_000);

  it('inPlace la deja flotando; dropToBed y freeSpot la apoyan en la cama', async () => {
    expect((await keptBase('inPlace')).base).toBeGreaterThan(14);
    expect(Math.abs((await keptBase('dropToBed')).base)).toBeLessThan(1e-6);
    expect(Math.abs((await keptBase('freeSpot')).base)).toBeLessThan(1e-6);
  }, 60_000);
});

type Box = [number, number, number, number, number, number];

/** Corta un cubo de 20 mm apoyado en la cama en [30, 10] y mide lo que queda, en ejes del usuario (Z = altura). */
async function boxesAfterCut(mode: Mode, args: Record<string, unknown>, extra: { neighbor?: boolean; pose?: Record<string, unknown> } = {}): Promise<Box[]> {
  const side = await openSide(mode);
  const id = await side.box(20, { position: [30, 10, 0] });
  if (extra.pose) await side.call('kura_transform_object', { objectId: id, ...extra.pose });
  const neighbor = extra.neighbor ? await side.box(20, { position: [47, 10, 0] }) : null;
  const res = await side.call('kura_plane_cut', { objectId: id, connectorType: 'none', ...args });
  expect(res.isError, res.text).toBe(false);
  return side.objects().filter((o) => o.id !== neighbor).map((o) => {
    const b = exactWorldBounds(o);
    return [b.minX, b.maxX, -b.maxZ, -b.minZ, b.minY, b.maxY] as Box;
  });
}

const near = (box: Box) => box.map((n) => expect.closeTo(n, 2));

describe('lo que queda de un corte, en el mismo lugar con la app y sin ella', () => {
  it.each(MODES)('%s: una mitad que ya apoya en la cama no se mueve', async (mode) => {
    expect(await boxesAfterCut(mode, { axis: 'x', offset: 4, keepMode: 'positive', keptHalfPlacement: 'inPlace' })).toEqual([near([34, 40, 0, 20, 0, 20])]);
  });

  it.each(MODES)('%s: con las dos mitades de un corte horizontal, ninguna flota', async (mode) => {
    const [upper, lower] = await boxesAfterCut(mode, { axis: 'z', offset: 0, keepMode: 'both' });
    expect(lower).toEqual(near([20, 40, 0, 20, 0, 10]));
    expect(upper.slice(4)).toEqual([expect.closeTo(0, 2), expect.closeTo(10, 2)]);
  });

  const table = (['x', 'y', 'z'] as const).flatMap((axis) => (['both', 'positive', 'negative'] as const).flatMap((keepMode) =>
    KEPT_HALF_PLACEMENTS.map((keptHalfPlacement) => ({ axis, keepMode, keptHalfPlacement }))));

  it.each(table)('$axis, $keepMode, $keptHalfPlacement', async (args) => {
    const variants = [{}, { neighbor: true }, { pose: { rotation: [0.3, 0, 0.5], scale: [1, 1.5, 1], position: [30, 10, 18] } }];
    for (const extra of variants) {
      const [live, headless] = [await boxesAfterCut('con la app', { offset: 4, ...args }, extra), await boxesAfterCut('sin la app', { offset: 4, ...args }, extra)];
      expect(headless).toHaveLength(args.keepMode === 'both' ? 2 : 1);
      expect(headless, JSON.stringify(extra)).toEqual(live.map(near));
    }
  });

  it('con pasadores, tampoco cambia', async () => {
    const args = { axis: 'x', offset: 0, connectorType: 'peg', connectorSize: 3 };
    expect(await boxesAfterCut('sin la app', args)).toEqual((await boxesAfterCut('con la app', args)).map(near));
  });
});
