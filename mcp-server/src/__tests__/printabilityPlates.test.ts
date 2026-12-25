/**
 * @file mcp-server/src/__tests__/printabilityPlates.test.ts
 * @description `kura_analyze_printability` sin interfaz mide cada pieza contra SU placa: una pieza centrada en la placa
 * 2 o en una placa con cama propia no «excede» la cama del origen, una que se sale de la suya sí lo dice con las medidas
 * de esa cama, y en Armado el informe usa la pose de impresión. Sin placas el informe es el de siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { createKuraMcpServer } from '../index.js';

const open: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (open.length) await open.pop()?.();
});

async function setup() {
  const { server, bridge } = createKuraMcpServer({ bridgePort: 0 });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'qa', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  open.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<any> => {
    const res = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ text: string }> };
    expect(res.isError, `${name}: ${res.content[0]?.text}`).not.toBe(true);
    return JSON.parse(res.content[0].text);
  };
  // Por la herramienta (no por el motor directo): así la pieza queda asignada a la placa activa.
  const box = async (size: number): Promise<string> =>
    (await call('kura_create_primitive', { primitiveType: 'box', params: { width: size, height: size, depth: size } })).id;
  return { call, box };
}

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('kura_analyze_printability: la cama de la placa de la pieza', () => {
  it('cubo en la placa 2: 100 sin EXCEEDS_BED; el mismo en la placa del origen da lo mismo', async () => {
    const { call, box } = await setup();
    const first = await box(20);
    const before = await call('kura_analyze_printability', { objectId: first });
    expect(before).toMatchObject({ score: 100, fitsInBed: true, issues: [] });
    expect(before.bed).toMatchObject({ profileId: before.printerProfileId, name: expect.stringMatching(/./), widthMm: expect.any(Number) });
    const { plate } = await call('kura_create_plate');
    const id = await box(20);
    const state = await call('kura_get_scene_state');
    expect(state.objects.find((o: { id: string }) => o.id === id).plateId).toBe(plate.id);
    const { objectId: _a, ...onSecond } = await call('kura_analyze_printability', { objectId: id });
    const { objectId: _b, ...onFirst } = await call('kura_analyze_printability', { objectId: first });
    expect(codes(onSecond)).toEqual([]);
    expect(onSecond).toMatchObject({ score: 100, fitsInBed: true });
    expect(onSecond).toEqual(onFirst);
    expect(onFirst.score).toBe(before.score);
  });

  it('«free-studio» no tiene cama: medidas en null y ningún EXCEEDS_BED', async () => {
    const { call, box } = await setup();
    await call('kura_set_printer_profile', { profileId: 'free-studio' });
    const r = await call('kura_analyze_printability', { objectId: await box(500) });
    expect(r).toMatchObject({ fitsInBed: true, bed: { profileId: 'free-studio', widthMm: null, depthMm: null, heightMm: null } });
    expect(codes(r)).not.toContain('EXCEEDS_BED');
  });

  it('placa con cama propia: una más grande acepta la pieza y una más chica la marca con sus medidas', async () => {
    const { call, box } = await setup();
    await call('kura_create_plate');
    const { plate } = await call('kura_create_plate');
    const id = await box(90);
    await call('kura_set_plate_bed', { plateId: plate.id, widthMm: 100, depthMm: 100, heightMm: 120 });
    expect(codes(await call('kura_analyze_printability', { objectId: id }))).toEqual([]);
    await call('kura_set_plate_bed', { plateId: plate.id, widthMm: 80, depthMm: 70, heightMm: 120 });
    const small = await call('kura_analyze_printability', { objectId: id });
    expect(small.fitsInBed).toBe(false);
    expect(small.bed).toMatchObject({ profileId: null, widthMm: 80, depthMm: 70, heightMm: 120 });
    expect(small.issues).toContainEqual({ code: 'EXCEEDS_BED', params: { width: 80, depth: 70, height: 120 } });
  });

  it('en Armado mide la pose de impresión: armada lejos y en alto no flota ni excede', async () => {
    const { call, box } = await setup();
    await call('kura_create_plate');
    const id = await box(20);
    await call('kura_set_layout', { layout: 'assembly' });
    await call('kura_transform_object', { objectId: id, position: [-500, 900, 60] });
    const r = await call('kura_analyze_printability', { objectId: id });
    expect(r).toMatchObject({ score: 100, fitsInBed: true, isFloating: false, issues: [] });
  });
});
