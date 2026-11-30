/**
 * @file mcp-server/src/__tests__/sectionViewTools.test.ts
 * @description Herramientas MCP de la Vista de corte (criterios 10 y 11 del lote 2). Sin la app,
 * `kura_measure_section` mide con el motor (cubo 400 mm² y 1 contorno, cubo ahuecado con pared de 2 mm 144 mm² y 2
 * contornos, esfera y cilindro a 45° dentro del 1 %) y `kura_set_section_view` responde un error claro; con la app,
 * las dos van por el puente con sus campos nuevos; con el módulo apagado ninguna se lista y llamarlas da
 * `module-disabled`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createKuraMcpServer } from '../index.js';
import type { KuraCommandRequest } from '../types.js';

const TOKEN = 'kura-test-token-0123456789abcdef';
const cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()?.();
});

async function session(options: Parameters<typeof createKuraMcpServer>[0] = {}) {
  const { server, bridge } = createKuraMcpServer({ bridgePort: 0, authToken: TOKEN, ...options });
  const client = new Client({ name: 'qa', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  cleanup.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  return { client, bridge };
}

const text = (res: Awaited<ReturnType<Client['callTool']>>) => (res.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');
const json = <T>(res: Awaited<ReturnType<Client['callTool']>>): T => JSON.parse(text(res)) as T;

interface Box { min: [number, number, number]; max: [number, number, number] }
interface Report { objects: Array<{ id: string; areaMm2: number; contours: number; closed: boolean }>; totalAreaMm2: number }

async function create(client: Client, primitiveType: string, params: Record<string, number>, position: [number, number, number]) {
  const res = await client.callTool({ name: 'kura_create_primitive', arguments: { primitiveType, params, position } });
  expect(res.isError, text(res)).toBeFalsy();
  const out = json<{ result?: { id: string }; id?: string; object?: { id: string } }>(res);
  return (out.result?.id ?? out.object?.id ?? out.id)!;
}

async function center(client: Client, id: string): Promise<[number, number, number]> {
  const res = await client.callTool({ name: 'kura_measure_object', arguments: { objectId: id } });
  const out = json<{ result?: { box: Box }; box?: Box }>(res);
  const box = (out.result?.box ?? out.box)!;
  return [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
}

const measure = async (client: Client, args: Record<string, unknown>) => {
  const res = await client.callTool({ name: 'kura_measure_section', arguments: args });
  expect(res.isError, text(res)).toBeFalsy();
  const out = json<{ result?: Report } & Partial<Report>>(res);
  return (out.result ?? out) as Report;
};

describe('kura_measure_section sin la app (criterio 10)', () => {
  it('devuelve los números del criterio 5', async () => {
    const { client } = await session();
    const cube = await create(client, 'box', { width: 20, height: 20, depth: 20 }, [0, 0, 0]);
    const [, , cubeZ] = await center(client, cube);
    expect((await measure(client, { positionMm: cubeZ, objectIds: [cube] })).objects[0]).toMatchObject({ areaMm2: 400, contours: 1, closed: true });

    // Cubo de 20 menos un cubo de 16 metido dentro: cavidad cerrada con pared de 2 mm.
    const outer = await create(client, 'box', { width: 20, height: 20, depth: 20 }, [60, 0, 0]);
    const inner = await create(client, 'box', { width: 16, height: 16, depth: 16 }, [60, 0, 2]);
    const sub = await client.callTool({ name: 'kura_boolean_operation', arguments: { targetId: outer, toolIds: [inner], operation: 'subtract' } });
    expect(sub.isError, text(sub)).toBeFalsy();
    const hollow = await measure(client, { positionMm: 10 });
    const hollowRow = hollow.objects.find((o) => o.id !== cube)!;
    expect(hollowRow).toMatchObject({ areaMm2: 144, contours: 2, closed: true });

    const sphere = await create(client, 'sphere', { radius: 10, segments: 64 }, [120, 0, 0]);
    const [, , sphereZ] = await center(client, sphere);
    const s = (await measure(client, { positionMm: sphereZ, objectIds: [sphere] })).objects[0];
    expect(Math.abs(s.areaMm2 - 314.16) / 314.16).toBeLessThan(0.01);

    const cylinder = await create(client, 'cylinder', { radius: 10, height: 40, segments: 64 }, [180, 0, 0]);
    const [cx, , cz] = await center(client, cylinder);
    const c = (await measure(client, { orientation: 'tilted', tiltDeg: 45, turnDeg: 0, positionMm: Math.SQRT1_2 * (cx + cz), objectIds: [cylinder] })).objects[0];
    expect(Math.abs(c.areaMm2 - 444.29) / 444.29).toBeLessThan(0.01);
  });

  it('kura_set_section_view sin la app responde un error claro', async () => {
    const { client } = await session();
    const res = await client.callTool({ name: 'kura_set_section_view', arguments: { orientation: 'front', positionMm: 3 } });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/not supported in headless.*Kurra Studio UI/);
  });
});

describe('con la app conectada', () => {
  it('las dos herramientas van por el puente con sus campos', async () => {
    const { client, bridge } = await session();
    await bridge.start();
    const ws = new WebSocket(`ws://127.0.0.1:${bridge.getPort()}/?token=${TOKEN}`, { headers: { origin: 'http://localhost:5173' } });
    cleanup.push(() => ws.close());
    const requests: KuraCommandRequest[] = [];
    await new Promise<void>((resolve) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg.type === 'hello') resolve();
        if ('type' in msg) return;
        requests.push(msg);
        ws.send(JSON.stringify({ id: msg.id, ok: true, result: { echo: msg.params } }));
      });
    });
    const set = await client.callTool({ name: 'kura_set_section_view', arguments: { enabled: true, orientation: 'tilted', tiltDeg: 30, turnDeg: 45, flipped: true, fill: false } });
    expect(set.isError, text(set)).toBeFalsy();
    const read = await client.callTool({ name: 'kura_measure_section', arguments: { positionMm: 10, orientation: 'side' } });
    expect(read.isError, text(read)).toBeFalsy();
    expect(requests.map((r) => [r.command, r.params])).toEqual([
      ['set_section_view', { enabled: true, orientation: 'tilted', tiltDeg: 30, turnDeg: 45, flipped: true, fill: false }],
      ['measure_section', { positionMm: 10, orientation: 'side' }],
    ]);
  });
});

describe('módulo apagado (criterio 11)', () => {
  it('ninguna de las dos se lista y llamarlas da module-disabled', async () => {
    const { client } = await session({ modules: 'kura.section-view=off' });
    const names = (await client.listTools()).tools.map((t) => t.name);
    expect(names).not.toContain('kura_measure_section');
    expect(names).not.toContain('kura_set_section_view');
    const res = await client.callTool({ name: 'kura_measure_section', arguments: { positionMm: 1 } });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain('[module-disabled]');
  });
});
