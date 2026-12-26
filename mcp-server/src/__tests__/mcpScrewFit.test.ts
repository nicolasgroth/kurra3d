/**
 * @file mcp-server/src/__tests__/mcpScrewFit.test.ts
 * @description Herramientas MCP de roscas que enroscan, sin interfaz: `kura_create_screw_container` crea cuerpo y tapa
 * y responde «enrosca» con la holgura mínima; `kura_check_screw_fit` mide dos objetos de la escena (la tapa armada sobre
 * el cuerpo enrosca; corrida de lado interfiere); `kura_create_thread_pair` crea perno + tuerca con su verificación; y
 * la validación estricta rechaza valores fuera de rango, enteros con decimales y el mismo objeto como macho y hembra. Con
 * piezas modificadas o mal puestas, la respuesta es la misma con la app conectada y sin ella, y ninguna dice que enrosca.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { modifiedPairs, uncheckedPairs } from '../../../src/engine/__tests__/screwFitCases';
import { useKuraStore } from '../../../src/store/useKuraStore';
import { createKuraMcpServer } from '../index.js';
import { connectApp, session as bridgeSession, text as textOf } from './mcpSessionTestUtils.js';

const cleanup: Array<() => Promise<void>> = [];
let tempDir = '';
beforeAll(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'kura3d-screwfit-'));
});
afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true });
});
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()?.();
});

async function session() {
  const { server, bridge } = createKuraMcpServer({ bridgePort: 0, exportDir: tempDir });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'screwfit', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  cleanup.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  const raw = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });
  const text = (r: Awaited<ReturnType<typeof raw>>) => (r.content as Array<{ text?: string }>).map((c) => c.text ?? '').join('\n');
  const call = async <T = Record<string, unknown>>(name: string, args: Record<string, unknown>): Promise<T> => {
    const r = await raw(name, args);
    if (r.isError) throw new Error(text(r));
    return JSON.parse(text(r)) as T;
  };
  return { raw, call };
}

interface Fit { status: string; fits: boolean; minClearanceMm: number; maxInterferenceMm3: number }

describe('MCP: recipiente con tapa roscada y comprobación de enroscado', () => {
  it('kura_create_screw_container crea cuerpo y tapa y responde que enrosca', async () => {
    const { call } = await session();
    const r = await call<{ objects: Array<{ id: string; name: string }>; screwFit: Fit }>('kura_create_screw_container', { innerDiameterMm: 40, innerHeightMm: 30, language: 'en' });
    expect(r.objects.map((o) => o.name)).toEqual(['Container', 'Screw lid']);
    expect(r.screwFit.status).toBe('ok');
    expect(r.screwFit.minClearanceMm).toBeGreaterThan(0.25);
  });

  it('valida estrictamente: fuera de rango, entradas con decimales, alto que no alcanza', async () => {
    const { raw } = await session();
    expect((await raw('kura_create_screw_container', { pitchMm: 20 })).isError).toBe(true);
    expect((await raw('kura_create_screw_container', { starts: 1.5 })).isError).toBe(true);
    expect((await raw('kura_create_screw_container', { grip: 'spikes' })).isError).toBe(true);
    expect((await raw('kura_create_screw_container', { innerHeightMm: 10, turns: 4, pitchMm: 4 })).isError).toBe(true);
  });

  it('kura_check_screw_fit: la tapa armada sobre el cuerpo enrosca; corrida 1 mm, interfiere', async () => {
    const { call, raw } = await session();
    const r = await call<{ objects: Array<{ id: string }> }>('kura_create_screw_container', { grip: 'none', language: 'en' });
    const [body, lid] = r.objects.map((o) => o.id);
    const scene = await call<{ objects: Array<{ id: string; position: number[] }> }>('kura_get_scene_state', {});
    const bodyPos = scene.objects.find((o) => o.id === body)!.position;
    // Tapa armada: girada 180° (boca abajo) con su borde en el hombro del cuerpo (Z = 42 − 8 = 34 mm); su origen es el
    // techo, a 34 + alto de la tapa (8 de rosca + 0,6 de luz + 2 de techo).
    const z = 34 + 10.6;
    await call('kura_transform_object', { objectId: lid, rotation: [Math.PI, 0, 0], position: [bodyPos[0], bodyPos[1], z] });
    const ok = await call<Fit>('kura_check_screw_fit', { maleId: body, femaleId: lid, leadMm: 4, samples: 4 });
    expect(ok.status).toBe('ok');
    await call('kura_transform_object', { objectId: lid, position: [bodyPos[0] + 1, bodyPos[1], z] });
    const bad = await call<Fit>('kura_check_screw_fit', { maleId: body, femaleId: lid, leadMm: 4, samples: 3 });
    expect(bad.status).toBe('interference');
    expect((await raw('kura_check_screw_fit', { maleId: body, femaleId: body, leadMm: 4 })).isError).toBe(true);
    expect((await raw('kura_check_screw_fit', { maleId: body, femaleId: lid, leadMm: 0 })).isError).toBe(true);
  });

  it('kura_create_thread_pair: perno + tuerca M8 lado a lado, enroscan', async () => {
    const { call } = await session();
    const r = await call<{ objects: Array<{ id: string }>; screwFit: Fit }>('kura_create_thread_pair', { pair: 'bolt-nut', diameterMm: 8 });
    expect(r.objects).toHaveLength(2);
    expect(r.screwFit.status).toBe('ok');
  });

  it('con holgura que casi no agarra avisa con código, y la pareja no enrosca', async () => {
    type Warned = { warnings?: Array<{ code: string; params: Record<string, unknown> }>; screwFit?: Fit };
    const { call } = await session();
    const pair = await call<Warned>('kura_create_thread_pair', { pair: 'hole-bolt', diameterMm: 8, clearanceMm: 1 });
    expect(pair.screwFit).toMatchObject({ status: 'loose', fits: false });
    expect(pair.warnings?.map((w) => w.code)).toEqual(['THREAD_LOW_GRIP']);
    const nut = await call<Warned & { id: string }>('kura_create_thread', { kind: 'nut', diameterMm: 3, clearanceMm: 1.3 });
    expect(nut.warnings?.map((w) => [w.code, w.params.reason])).toEqual([['THREAD_LOW_GRIP', 'pierced']]);
    const changed = await call<Warned>('kura_update_primitive_params', { objectId: nut.id, params: { clearanceMm: 0.6 } });
    expect(changed.warnings?.map((w) => w.code)).toEqual(['THREAD_LOW_GRIP']);
    expect((await call<Warned>('kura_create_thread', { kind: 'nut', diameterMm: 3 })).warnings ?? []).toEqual([]);
  });
});

describe('comprobar enroscado con piezas modificadas o mal puestas', () => {
  type Checked = Fit & { checked: string; reason?: string; message: string; warnings?: Array<{ code: string }> };
  const check = async ({ client }: Awaited<ReturnType<typeof bridgeSession>>, args: Record<string, unknown> = {}) => {
    const res = await client.callTool({ name: 'kura_check_screw_fit', arguments: { maleId: 'macho', femaleId: 'hembra', leadMm: 1.25, language: 'es', ...args } });
    if (res.isError) throw new Error(textOf(res));
    const body = JSON.parse(textOf(res));
    return (body.mode === 'live-bridge' ? body.result : body) as Checked;
  };

  it('M8 con 1 mm de holgura: con la app y sin ella responde lo mismo, qué comprobó, y nunca que enrosca', async () => {
    const live = await bridgeSession();
    useKuraStore.setState({ objects: [], selectedIds: [], plates: [], engineReady: true, busyOperation: null, language: 'en' });
    await connectApp(live.bridge);
    for (const { name, male, female, status, checked } of await modifiedPairs(1)) {
      const pieces = [{ ...male, id: 'macho' }, { ...female, id: 'hembra' }];
      useKuraStore.setState({ objects: pieces });
      const alone = await bridgeSession();
      for (const piece of pieces) alone.headless.addObject(piece);
      const [viaApp, without] = [await check(live), await check(alone)];
      expect(without, name).toMatchObject({ status, checked, fits: false });
      const data = ({ status: s, checked: c, message, warnings }: Checked) => ({ s, c, message, codes: (warnings ?? []).map((w) => w.code) });
      expect(data(viaApp), name).toEqual(data(without));
      expect(without.message, name).not.toMatch(/^Enrosca|son compatibles/);
    }
  }, 60_000);

  it('lo que no se pudo comprobar trae el mismo motivo con la app y sin ella', async () => {
    const live = await bridgeSession();
    useKuraStore.setState({ objects: [], selectedIds: [], plates: [], engineReady: true, busyOperation: null, language: 'en' });
    await connectApp(live.bridge);
    for (const { reason, male, female, leadMm } of await uncheckedPairs()) {
      const pieces = [{ ...male, id: 'macho' }, { ...female, id: 'hembra' }];
      useKuraStore.setState({ objects: pieces });
      const alone = await bridgeSession();
      for (const piece of pieces) alone.headless.addObject(piece);
      const [viaApp, without] = [await check(live, { leadMm }), await check(alone, { leadMm })];
      expect(without, reason).toMatchObject({ status: 'unchecked', reason, checked: 'none', fits: false, message: expect.stringMatching(/^Sin comprobar: /) });
      expect({ status: viaApp.status, reason: viaApp.reason, checked: viaApp.checked, message: viaApp.message }, reason)
        .toEqual({ status: without.status, reason: without.reason, checked: without.checked, message: without.message });
    }
  }, 60_000);

  it('el mensaje sale en el idioma pedido; sin pedirlo, en español sin la app y en el de la app con ella', async () => {
    const [{ male, female }] = (await modifiedPairs(1)).filter((c) => c.status === 'unchecked');
    const pieces = [{ ...male, id: 'macho' }, { ...female, id: 'hembra' }];
    const alone = await bridgeSession();
    for (const piece of pieces) alone.headless.addObject(piece);
    expect((await check(alone, { language: undefined })).message).toMatch(/^Sin comprobar/);
    expect((await check(alone, { language: 'de' })).message).toMatch(/^Nicht geprüft/);
    useKuraStore.setState({ objects: pieces, engineReady: true, busyOperation: null, language: 'en' });
    const live = await bridgeSession();
    await connectApp(live.bridge);
    expect((await check(live, { language: undefined })).message).toMatch(/^Not checked/);
  }, 60_000);
});
