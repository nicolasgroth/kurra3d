/**
 * @file src/store/modules/__tests__/splitZonesOpenPieces.test.ts
 * @description `split_by_zones` con una pieza que sigue abierta tras la reparación (lote zonas-reparar-o-preguntar,
 * criterios 5 y 11). La pieza de `z2` se fuerza abierta con el mismo gancho que usa el Worker de desarrollo
 * (`setZoneCloseOverride(devOpenPieceCloser('z2'))`). Con `onOpenPieces` por omisión ('ask') la app responde
 * `applied: false` y la pregunta, sin tocar la escena ni el historial; con 'cut' entrega las piezas con el aviso de la
 * abierta; con 'cancel' responde `ZONES_CUT_FAILED` y nada cambia. En los tres casos el motor sin app
 * (`KuraHeadlessEngine.splitByZones`, el camino de `kura_split_by_zones`) da lo mismo que la app.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseSplitByZones, splitByZonesResponse, type SplitByZonesRequest, type SplitByZonesResponse } from '../../../core/bus/splitZonesSchema';
import type { SplitByZonesAsked, SplitByZonesResult } from '../../../core/operations/splitZonesOperations';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { isEngineError } from '../../../engine/engineErrors';
import { setZoneCloseOverride } from '../../../engine/zones';
import { devOpenPieceCloser } from '../../../engine/zones/devOpenPiece';
import { mechanicalMesh } from '../../../engine/zones/__tests__/zoneFixtures';
import type { SceneObject } from '../../../types/kura';
import { useKuraStore } from '../../useKuraStore';
import { store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { prepareCut, takeCut, type HeldCut } from '../splitZones/splitZonesSession';
import { runCommand, useModuleTestEnvironment } from './moduleTestUtils';

const BED = { widthMm: 220, depthMm: 220, heightMm: 250 };

useModuleTestEnvironment();

interface HeadlessLike {
  addObject(obj: SceneObject): unknown;
  splitByZones(request: SplitByZonesRequest): Promise<SplitByZonesResult | SplitByZonesAsked>;
  getSceneState(): { objectCount: number };
}
// Como `splitZonesWrite.test.ts`: el motor sin app se carga por ruta armada (el `tsc` de la app no tiene los tipos de Node).
const HEADLESS_PATH = ['..', '..', '..', '..', 'mcp-server', 'src', 'headlessEngine'].join('/');
async function headlessWith(obj: SceneObject): Promise<HeadlessLike> {
  const mod = (await import(/* @vite-ignore */ HEADLESS_PATH)) as { KuraHeadlessEngine: new () => HeadlessLike };
  const engine = new mod.KuraHeadlessEngine();
  engine.addObject(obj);
  return engine;
}

/** Respuesta del motor sin app para `params` (o el código del error tipado), con su escena después. */
async function headlessAnswer(obj: SceneObject, params: Record<string, unknown>) {
  const headless = await headlessWith(obj);
  const request = parseSplitByZones(params);
  try {
    const result = await headless.splitByZones(request);
    const body = JSON.parse(JSON.stringify(splitByZonesResponse(request, { plan: result.plan, split: result }))) as SplitByZonesResponse;
    return { body, objects: headless.getSceneState().objectCount };
  } catch (err) {
    if (isEngineError(err)) return { error: err.code, params: err.params, objects: headless.getSceneState().objectCount };
    throw err;
  }
}

async function setup(): Promise<SceneObject> {
  const obj = { ...makeObject('pieza', await mechanicalMesh()), name: 'Part' };
  useKuraStore.setState({ objects: [obj], language: 'en' });
  setModuleEnabled('kura.split-zones', true);
  return obj;
}

describe('split_by_zones con una pieza abierta tras reparar', () => {
  beforeEach(() => setZoneCloseOverride(devOpenPieceCloser('z2')));
  afterEach(() => setZoneCloseOverride(null));

  it("'ask' (por omisión): pregunta sin tocar la escena ni el historial, igual que sin app", async () => {
    const obj = await setup();
    const before = store().objects;
    const depth = store().past.length;
    const params = { objectId: 'pieza', bed: BED };
    const app = await runCommand('split_by_zones', params);
    expect(app.ok, app.error).toBe(true);
    const body = app.result as SplitByZonesResponse;
    expect(body.applied).toBe(false);
    expect(body.parts).toBeUndefined();
    expect(body.question).toMatchObject({ reason: 'open-pieces', param: 'onOpenPieces', answers: ['cut', 'cancel'] });
    expect(body.question!.pieces).toHaveLength(1);
    const [piece] = body.question!.pieces;
    expect(piece).toMatchObject({ zone: { id: 'z2' }, problem: 'open' });
    expect(piece.openEdges).toBeGreaterThan(0);
    expect(piece.holeSizeMm).toBeGreaterThan(1);
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(depth);

    const headless = await headlessAnswer(obj, params);
    expect(headless.objects).toBe(1);
    expect(headless.body).toEqual(JSON.parse(JSON.stringify(body)));
  }, 180_000);

  it("'cut': entrega todas las piezas con el aviso de la abierta, igual que sin app", async () => {
    const obj = await setup();
    const params = { objectId: 'pieza', bed: BED, onOpenPieces: 'cut' };
    const app = await runCommand('split_by_zones', params);
    expect(app.ok, app.error).toBe(true);
    const body = app.result as SplitByZonesResponse;
    expect(body.applied).toBe(true);
    expect(body.question).toBeUndefined();
    expect(body.parts!.length).toBe(body.plan.zones.length);
    expect(app.warnings?.map((w) => w.code)).toContain('SPLIT_PART_NOT_CLOSED');
    expect(store().objects).toHaveLength(body.parts!.length);

    const headless = await headlessAnswer(obj, params);
    const strip = (r: SplitByZonesResponse) => r.parts!.map(({ id: _id, volumeMm3: _v, ...rest }) => rest);
    expect(strip(headless.body!)).toEqual(strip(JSON.parse(JSON.stringify(body)) as SplitByZonesResponse));
    expect(headless.body!.joints).toEqual(JSON.parse(JSON.stringify(body.joints)));
    headless.body!.parts!.forEach((p, i) => expect(Math.abs(p.volumeMm3 - body.parts![i].volumeMm3) / p.volumeMm3).toBeLessThan(1e-6));
  }, 180_000);

  it("'cancel': ZONES_CUT_FAILED (motivo open) y la escena no cambia, igual que sin app", async () => {
    const obj = await setup();
    const before = store().objects;
    const depth = store().past.length;
    const params = { objectId: 'pieza', bed: BED, onOpenPieces: 'cancel' };
    const app = await runCommand('split_by_zones', params);
    expect(app).toMatchObject({ ok: false, errorCode: 'ZONES_CUT_FAILED' });
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(depth);

    const headless = await headlessAnswer(obj, params);
    expect(headless).toMatchObject({ error: 'ZONES_CUT_FAILED', params: { zones: 'z2', reason: 'open' }, objects: 1 });
  }, 180_000);
});

describe('corte calculado sin aplicar (lo pide el panel para preguntar antes)', () => {
  const cut = (id: string) => store().executeCommand({ id, command: 'split_by_zones', params: { objectId: 'pieza', bed: BED } } as never, 'ui');

  it('no cambia nada hasta que otra petición lo aplica, con las mismas piezas y sin repetir el cálculo', async () => {
    await setup();
    const before = store().objects;
    prepareCut('calcular', 'hold');
    const first = await cut('calcular');
    expect(first.ok, first.error).toBe(true);
    expect((first.result as SplitByZonesResponse).applied).toBe(false);
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(0);

    const held = takeCut('calcular') as HeldCut;
    prepareCut('aplicar', held);
    const second = await cut('aplicar');
    const body = second.result as SplitByZonesResponse;
    expect(body.applied).toBe(true);
    // Las piezas son los mismos objetos que se calcularon la primera vez.
    expect(store().objects.map((o) => o.mesh)).toEqual(held.result.change!.added!.map((o) => o.mesh));
    expect(store().objects.map((o) => o.id)).toEqual(body.parts!.map((o) => o.id));
    expect(store().past).toHaveLength(1);
    expect(takeCut('aplicar')).toBeUndefined();
  }, 180_000);

  it('si la pieza cambió entre medio, lo calculado no se usa', async () => {
    const obj = await setup();
    prepareCut('aplicar', { obj: { ...obj }, result: {} as never });
    const res = await cut('aplicar');
    expect(res.ok, res.error).toBe(true);
    expect(store().objects.length).toBeGreaterThan(1);
  }, 180_000);

  it('apagar el módulo olvida lo que estuviera esperando', () => {
    prepareCut('x', 'hold');
    setModuleEnabled('kura.split-zones', true);
    setModuleEnabled('kura.split-zones', false);
    expect(takeCut('x')).toBeUndefined();
  });
});
