/**
 * @file mcp-server/src/__tests__/liveBridgeResponse.test.ts
 * @description Lo que llega al agente con la app conectada, por el WebSocket real del puente (loopback con token): los
 * avisos del motor (`PARTS_OVERLAP`, el orificio de drenaje) y el código y el mensaje de un error, con la app de verdad al otro lado; y los
 * topes con que el servidor valida esos campos, con un cliente que responde lo que se le pida.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { initManifoldEngine, manifoldToMeshData } from '../../../src/engine/manifoldKernel';
import { boxTriangles, cubesAt, weldedMesh } from '../../../src/engine/measure/__tests__/sharedCubesFixtures';
import { useKuraStore } from '../../../src/store/useKuraStore';
import { UI_RESPONSE_LIMITS } from '../schemas.js';
import { connectApp, onCleanup, session, TEST_TOKEN, text } from './mcpSessionTestUtils.js';

type Session = Awaited<ReturnType<typeof session>>;
const call = async (s: Session, name: string, args: Record<string, unknown> = {}) => {
  const res = await s.client.callTool({ name, arguments: args });
  return { isError: Boolean(res.isError), text: text(res), parts: (res.content as Array<{ text: string }>).map((c) => c.text) };
};

describe('con la app de verdad por el WebSocket del puente', () => {
  beforeEach(() => {
    const mesh = weldedMesh(boxTriangles(cubesAt([[0, 0, 0], [20, 5, 5]])));
    useKuraStore.setState({
      objects: [{ ...makeObject('cubos', mesh), name: 'Cubes' }], selectedIds: [], past: [], future: [], plates: [],
      engineReady: true, busyOperation: null, language: 'en',
    });
  });
  const live = async (options: Parameters<typeof session>[0] = {}) => {
    const s = await session(options);
    await connectApp(s.bridge);
    return s;
  };

  it.each(['kura_separate_bodies', 'kura_split_disconnected'])('%s: PARTS_OVERLAP con sus datos y su mensaje', async (tool) => {
    const res = await call(await live(), tool, { objectId: 'cubos' });
    expect(res.isError, res.text).toBe(false);
    const body = JSON.parse(res.text);
    expect(body.mode).toBe('live-bridge');
    expect(body.warnings).toEqual([{ code: 'PARTS_OVERLAP', params: { count: 2, extraMm3: expect.any(Number) }, message: expect.stringMatching(/^2 parts intersect: .* mm³ more/) }]);
  });

  it('ahuecar y dejar el hueco sin orificio: HOLLOW_DRAIN_SKIPPED con el radio que sí sirve, y con ese radio ya no avisa que falta', async () => {
    const W = await initManifoldEngine();
    const mushroom = W.Manifold.union([W.Manifold.cylinder(15, 10, 10, 96).translate([0, 0, 30]), W.Manifold.cylinder(30.5, 2, 2, 48)]).rotate([-90, 0, 0]);
    const piece = { ...makeObject('hongo', manifoldToMeshData(mushroom)), name: 'Mushroom' };
    mushroom.delete();
    useKuraStore.setState({ objects: [piece], layout: 'print' });
    const s = await live();
    const hollow = async (drainHoleRadius: number) => {
      useKuraStore.setState({ objects: [piece] });
      const res = await call(s, 'kura_hollow_object', { objectId: 'hongo', wallThickness: 2, drainHole: true, drainHoleRadius });
      expect(res.isError, res.text).toBe(false);
      return JSON.parse(res.text).result.warnings as Array<{ code: string; params: Record<string, unknown>; message: string }>;
    };
    const [skipped, ...rest] = await hollow(4);
    expect(rest).toEqual([]);
    expect(skipped).toMatchObject({ code: 'HOLLOW_DRAIN_SKIPPED', params: { count: 1, radius: 4, reason: 'smaller' } });
    expect(skipped.message).toMatch(/^1 cavity was left without a drain hole.*try a radius of \d(\.\d)? mm\.$/);
    expect((await hollow(Number(skipped.params.maxRadius))).map((w) => w.code)).toEqual(['HOLLOW_DRAIN_MOVED']);
  }, 30_000);

  it('copa inclinada con una rendija en la base: el mismo aviso con la app y sin ella', async () => {
    const W = await initManifoldEngine();
    const rod = (r: number, tall: number, z: number, top = r) => W.Manifold.cylinder(tall, r, top, 48).translate([0, 0, z]);
    const cup = W.Manifold.union([rod(28, 5, 0), rod(4, 44, 4), rod(10, 40, 46, 30)]).rotate([-90, 0, 0]);
    const piece = { ...makeObject('copa', manifoldToMeshData(cup)), rotation: [(25 * Math.PI) / 180, 0, 0] as [number, number, number] };
    cup.delete();
    useKuraStore.setState({ objects: [piece], layout: 'print' });
    const args = { objectId: 'copa', wallThickness: 2.3, drainHole: true, drainHoleRadius: 4 };
    const viaApp = JSON.parse((await call(await live(), 'kura_hollow_object', args)).text).result.warnings;
    const alone = await session();
    alone.headless.addObject(piece);
    const without = JSON.parse((await call(alone, 'kura_hollow_object', args)).text).warnings;
    const data = (list: Array<{ code: string; params: unknown }>) => list.filter(({ code }) => code.startsWith('HOLLOW')).map(({ code, params }) => ({ code, params }));
    expect(data(viaApp)).toEqual(data(without));
    expect(data(viaApp)).toEqual([{ code: 'HOLLOW_DRAIN_POOLS', params: { count: 1, pooledMm3: expect.any(Number) } }]);
    expect(viaApp[0].params.pooledMm3).toBeGreaterThan(35_000);
    expect(viaApp[0].message).toContain('0.8 mm');
  }, 60_000);

  it('un rechazo del Command Bus llega con su código y su mensaje', async () => {
    const res = await call(await live(), 'kura_delete_object', { objectId: 'no-existe' });
    expect(res.isError).toBe(true);
    expect(res.text).toMatch(/^\[not-found\] .*no-existe/);
    expect(JSON.parse(res.parts[1])).toEqual({ code: 'not-found', params: {} });
  });

  it('un error del motor llega con su código y el mismo mensaje que muestra la app', async () => {
    const res = await call(await live(), 'kura_fit_to_bed', { objectIds: ['cubos'], dryRun: false, alternative: 'scale' });
    expect(res.isError).toBe(true);
    expect(res.parts[0]).toBe('[FIT_ALTERNATIVE_UNAVAILABLE] "Scale" is not available. It already fits.');
  });

  it.each(['subtract', 'intersect'])('%s de piezas que no se tocan: BOOLEAN_NO_EFFECT con el motivo que muestra la app', async (operation) => {
    const s = await live();
    const [cubes] = useKuraStore.getState().objects;
    useKuraStore.setState({ objects: [cubes, { ...cubes, id: 'lejos', position: [500, 0, 0] }] });
    const res = await call(s, 'kura_boolean_operation', { operation, targetId: 'cubos', toolIds: ['lejos'] });
    expect(res.isError).toBe(true);
    expect(res.parts[0]).toMatch(/^\[BOOLEAN_NO_EFFECT\] The parts do not touch/);
    expect(useKuraStore.getState().objects).toHaveLength(2);
  });

  it('pedir «split» con la app da el mismo mensaje que sin ella', async () => {
    const res = await call(await live(), 'kura_fit_to_bed', { objectIds: ['cubos'], alternative: 'split', bedWidthMm: 20, bedDepthMm: 20, bedHeightMm: 20, marginMm: 0 });
    expect(res.parts[0]).toMatch(/^\[FIT_ALTERNATIVE_UNAVAILABLE\] Splitting is done with the ".+" tool\.$/);
  });

  it('exportar también conserva el código, y no escribe nada', async () => {
    const exportDir = await mkdtemp(join(tmpdir(), 'kura-live-'));
    onCleanup(() => rm(exportDir, { recursive: true, force: true }));
    const res = await call(await live({ exportDir }), 'kura_export_stl', { outputPath: 'a.stl', objectIds: ['no-existe'] });
    expect(res.isError).toBe(true);
    expect(res.text).toMatch(/^\[[a-z-]+\] ./);
    expect(await readdir(exportDir)).toEqual([]);
  });
});

describe('lo que la app agrega se valida acotado', () => {
  /** App simulada al otro lado del WebSocket: responde `reply` a todo comando. */
  async function withReply(reply: Record<string, unknown>, options: Parameters<typeof session>[0] = {}) {
    const s = await session(options);
    expect(await s.bridge.start()).toBe(true);
    const ws = new WebSocket(`ws://127.0.0.1:${s.bridge.getPort()}/?token=${TEST_TOKEN}`);
    onCleanup(() => ws.terminate());
    await new Promise<void>((resolve, reject) => { ws.once('open', () => resolve()); ws.once('error', reject); });
    ws.on('message', (raw) => {
      const req = JSON.parse(raw.toString('utf8'));
      if (!('type' in req)) ws.send(JSON.stringify({ id: req.id, ...reply }));
    });
    await vi.waitFor(() => expect(s.bridge.isConnected()).toBe(true));
    return s;
  }
  const measured = async (warnings: unknown) => {
    const res = await call(await withReply({ ok: true, result: { volumeMm3: 1 }, warnings }), 'kura_measure_object', { objectId: 'a' });
    expect(res.isError, res.text).toBe(false);
    return JSON.parse(res.text).result as { volumeMm3: number; warnings?: Array<{ code: string; params: Record<string, unknown>; message: string }> };
  };
  const warning = (over: Record<string, unknown> = {}) => ({ code: 'PARTS_OVERLAP', params: { count: 2 }, message: 'Two parts.', ...over });

  it('pasa los válidos y cuenta los que no: nunca se pierden en silencio ni tumban la respuesta', async () => {
    const { volumeMm3, warnings } = await measured([warning(), warning({ code: 'con espacios' }), 'texto', null, warning({ message: 7 })]);
    expect(volumeMm3).toBe(1);
    expect(warnings).toEqual([warning(), { code: 'WARNINGS_OMITTED', params: { count: 4 }, message: expect.stringContaining('4') }]);
  });

  it('recorta cantidad y largo, quita caracteres de control y deja `params` vacío si no calza', async () => {
    const many = Array.from({ length: UI_RESPONSE_LIMITS.warnings + 7 }, (_, i) => warning({ params: { count: i } }));
    const cut = (await measured(many)).warnings!;
    expect(cut).toHaveLength(UI_RESPONSE_LIMITS.warnings + 1);
    expect(cut.at(-1)).toMatchObject({ code: 'WARNINGS_OMITTED', params: { count: 7 } });

    const [long] = (await measured([warning({ message: `a\u0000\u001b${'b'.repeat(9000)}`, params: { reason: 'c'.repeat(9000) } })])).warnings!;
    expect(long.message).toMatch(/^ab+…$/);
    expect(long.message.length).toBeLessThanOrEqual(UI_RESPONSE_LIMITS.messageChars);
    expect(String(long.params.reason)).toHaveLength(UI_RESPONSE_LIMITS.paramChars);

    const tooMany = Object.fromEntries(Array.from({ length: UI_RESPONSE_LIMITS.params + 1 }, (_, i) => [`p${i}`, i]));
    for (const params of [tooMany, { nested: { a: 1 } }, 'texto', undefined]) {
      expect((await measured([warning({ params })])).warnings).toEqual([warning({ params: {} })]);
    }
  });

  it('exportar entrega los avisos de la app junto al archivo escrito', async () => {
    const exportDir = await mkdtemp(join(tmpdir(), 'kura-live-'));
    onCleanup(() => rm(exportDir, { recursive: true, force: true }));
    const stl = 'solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid a\n';
    const s = await withReply({ ok: true, result: { text: stl, triangleCount: 1 }, warnings: [warning()] }, { exportDir });
    const res = await call(s, 'kura_export_stl', { outputPath: 'a.stl', objectIds: ['a'] });
    expect(res.isError, res.text).toBe(false);
    expect(JSON.parse(res.text).warnings).toContainEqual(warning());
    expect(await readdir(exportDir)).toEqual(['a.stl']);
  });

  it('sin avisos, o con algo que no es una lista, la respuesta es la de siempre', async () => {
    for (const warnings of [undefined, [], null, 'x', {}]) expect(await measured(warnings)).toEqual({ volumeMm3: 1 });
  });

  it('un error enorme o con un código raro sigue siendo ese error: no espera el timeout ni se vuelve éxito', async () => {
    const long = await call(await withReply({ ok: false, error: 'x'.repeat(50_000), errorCode: 'MESH_INVALID' }), 'kura_measure_object', { objectId: 'a' });
    expect(long.isError).toBe(true);
    expect(long.parts[0]).toMatch(/^\[MESH_INVALID\] x+…$/);
    expect(long.parts[0].length).toBeLessThan(UI_RESPONSE_LIMITS.errorChars + 40);

    const odd = await call(await withReply({ ok: false, error: 'Se rompió', errorCode: 'no válido\n' }), 'kura_measure_object', { objectId: 'a' });
    expect(odd).toMatchObject({ isError: true, text: 'Se rompió' });

    const noText = await call(await withReply({ ok: false, error: { x: 1 }, errorCode: 'failed' }), 'kura_measure_object', { objectId: 'a' });
    expect(noText.parts[0]).toMatch(/^\[failed\] The command 'measure_object' failed/);

    const silent = await call(await withReply({ ok: false, error: ' ', errorCode: 'failed' }), 'kura_measure_object', { objectId: 'a' });
    expect(silent.parts[0]).toMatch(/^\[failed\] The command 'measure_object' failed/);
  });
});
