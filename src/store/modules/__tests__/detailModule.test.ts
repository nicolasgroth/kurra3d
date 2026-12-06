/**
 * @file src/store/modules/__tests__/detailModule.test.ts
 * @description `detail_mesh` en la app (módulo `kura.detail`, lote 1 de «Detallar», `docs/diseno/DETALLAR.md` §7).
 * Nace apagado (`module-disabled`). Criterio 4: cubo, placa y prisma de 8 lados dan `applied: false`,
 * `DETAIL_NO_CHANGE` y ningún paso de historial. Criterio 7: `dryRun` da el mismo informe que la ejecución real y
 * `get_scene_state` queda idéntico; la respuesta trae el texto fijo. Criterio 8: un objeto con escala (2, 1, 1) da lo
 * mismo que la malla con la escala aplicada (1e-4 mm) y una esfera pintada a dos colores los conserva. Criterio 9:
 * el bus y el motor sin app (`KuraHeadlessEngine.detailMesh`, el camino de `kura_detail_mesh`) dan el mismo informe;
 * fuera de rango es `invalid-params`; malla abierta, `MESH_INVALID`; un deshacer devuelve la malla. Además, el informe
 * que sale por el bus es el del motor (esfera 24×12 y caja con chaflán con `DETAIL_REGION_PROTECTED`), y apagar el
 * módulo mientras calcula responde `module-disabled` sin tocar la escena (con `dryRun` además cancela la tarea).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { detailResponse, type DetailMeshResponse } from '../../../core/bus/detailSchema';
import { getEngineClient, isEngineCancelled } from '../../../core/operations/engineClient';
import { detailMesh } from '../../../engine/detail';
import { box, chamferBox, cylinder, scaled, uvSphere } from '../../../engine/__tests__/detailFixtures';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { t } from '../../../i18n';
import type { MeshData, SceneObject } from '../../../types/kura';
import { useKuraStore } from '../../useKuraStore';
import { store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { runCommand, useModuleTestEnvironment } from './moduleTestUtils';

const ID = 'kura.detail';
const R = 20;

useModuleTestEnvironment();

interface HeadlessLike {
  addObject(obj: SceneObject): unknown;
  detailMesh(params: Record<string, unknown>): Promise<DetailMeshResponse>;
}
// El motor sin app vive en el servidor MCP (módulos de Node): se carga por ruta armada, como `splitZonesWrite.test.ts`.
const HEADLESS_PATH = ['..', '..', '..', '..', 'mcp-server', 'src', 'headlessEngine'].join('/');
async function headlessWith(obj: SceneObject): Promise<HeadlessLike> {
  const mod = (await import(/* @vite-ignore */ HEADLESS_PATH)) as { KuraHeadlessEngine: new () => HeadlessLike };
  const engine = new mod.KuraHeadlessEngine();
  engine.addObject(obj);
  return engine;
}

function place(mesh: MeshData, overrides: Partial<SceneObject> = {}): SceneObject {
  const obj = { ...makeObject('pieza', mesh, overrides), name: 'Pieza' };
  useKuraStore.setState({ objects: [obj] });
  return obj;
}

const sceneState = async () => (await runCommand('get_scene_state', {})).result;
const body = (res: { result?: unknown }) => res.result as DetailMeshResponse;
const codes = (r: DetailMeshResponse) => r.warnings.map((w) => w.code);
const withoutDryRun = ({ dryRun: _d, ...rest }: DetailMeshResponse) => rest;

/** Dos colores por altura (Y local del motor): arriba rojo, abajo azul. */
function paintedSphere(): MeshData {
  const sphere = uvSphere(R, 24, 12);
  const I = sphere.indices, P = sphere.positions;
  const faceColors: string[] = [];
  for (let k = 0; k < I.length; k += 3) {
    const y = (P[I[k] * 3 + 1] + P[I[k + 1] * 3 + 1] + P[I[k + 2] * 3 + 1]) / 3;
    faceColors.push(y > 0 ? '#ff0000' : '#0000ff');
  }
  return { ...sphere, faceColors };
}

describe('detail_mesh en la app', () => {
  it('nace apagado: responde module-disabled sin tocar la escena', async () => {
    place(uvSphere(R, 24, 12));
    const before = store().objects;
    expect(await runCommand('detail_mesh', { objectId: 'pieza' })).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(store().objects).toBe(before);
  });

  it('apagar el módulo durante el dryRun cancela la tarea del motor y responde module-disabled', async () => {
    place(uvSphere(R, 24, 12));
    setModuleEnabled(ID, true);
    const run = vi.spyOn(getEngineClient(), 'run');
    try {
      const pending = runCommand('detail_mesh', { objectId: 'pieza', dryRun: true });
      await vi.waitFor(() => expect(run).toHaveBeenCalled());
      setModuleEnabled(ID, false);
      expect(await pending).toMatchObject({ ok: false, errorCode: 'module-disabled' });
      const job = run.mock.results[0].value as { promise: Promise<unknown> };
      const outcome = await job.promise.then(() => 'ok', (e: unknown) => (isEngineCancelled(e) ? 'cancelled' : 'error'));
      expect(outcome).toBe('cancelled');
    } finally {
      run.mockRestore();
    }
  }, 60_000);

  it('apagar el módulo mientras escribe responde module-disabled, sin cambio ni paso de historial', async () => {
    place(uvSphere(R, 24, 12));
    setModuleEnabled(ID, true);
    const before = store().objects;
    const run = vi.spyOn(getEngineClient(), 'run');
    try {
      const pending = runCommand('detail_mesh', { objectId: 'pieza' });
      await vi.waitFor(() => expect(run).toHaveBeenCalled());
      setModuleEnabled(ID, false);
      expect(await pending).toMatchObject({ ok: false, errorCode: 'module-disabled' });
      expect(store().objects).toBe(before);
      expect(store().past).toHaveLength(0);
    } finally {
      run.mockRestore();
    }
  }, 60_000);

  it.each([
    ['cubo 30', () => box([30, 30, 30])],
    ['placa 30×30×2', () => box([30, 30, 2])],
    ['prisma de 8 lados', () => cylinder(R, 40, 8)],
  ])('criterio 4, %s: applied false, DETAIL_NO_CHANGE y sin paso de historial', async (_name, make) => {
    place(await make());
    setModuleEnabled(ID, true);
    const before = store().objects;
    const depth = store().past.length;
    const res = await runCommand('detail_mesh', { objectId: 'pieza' });
    expect(res.ok, res.error).toBe(true);
    expect(body(res).applied).toBe(false);
    expect(codes(body(res))).toContain('DETAIL_NO_CHANGE');
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(depth);
  }, 60_000);

  it('criterio 7: dryRun da el mismo informe que la ejecución real, sin cambiar la escena; trae el texto fijo', async () => {
    place(uvSphere(R, 24, 12));
    setModuleEnabled(ID, true);
    const state = await sceneState();
    const dry = await runCommand('detail_mesh', { objectId: 'pieza', dryRun: true });
    expect(dry.ok, dry.error).toBe(true);
    expect(await sceneState()).toEqual(state);
    expect(store().past).toHaveLength(0);
    expect(body(dry).dryRun).toBe(true);
    expect(body(dry).notice).toBe(t('en', 'detail.notice'));
    expect(body(dry).notice).toMatch(/does not create new detail/);

    const real = await runCommand('detail_mesh', { objectId: 'pieza' });
    expect(real.ok, real.error).toBe(true);
    expect(body(real).dryRun).toBe(false);
    expect(withoutDryRun(body(real))).toEqual(withoutDryRun(body(dry)));
    expect(store().past).toHaveLength(1);
  }, 60_000);

  it('el informe del bus es el del motor: esfera 24×12 y caja con chaflán con DETAIL_REGION_PROTECTED', async () => {
    setModuleEnabled(ID, true);
    for (const mesh of [uvSphere(R, 24, 12), await chamferBox()]) {
      place(mesh);
      const res = await runCommand('detail_mesh', { objectId: 'pieza', dryRun: true });
      expect(res.ok, res.error).toBe(true);
      const engine = await detailMesh(mesh);
      expect(body(res)).toEqual(JSON.parse(JSON.stringify(detailResponse('pieza', true, engine.report))));
    }
    const before = store().objects;
    const chamfer = body(await runCommand('detail_mesh', { objectId: 'pieza' }));
    expect(codes(chamfer)).toContain('DETAIL_REGION_PROTECTED');
    // Protegida entera: sale como entró, sin paso de historial.
    expect(chamfer.applied).toBe(false);
    expect(codes(chamfer)).toContain('DETAIL_NO_CHANGE');
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(0);
    expect(chamfer.protectedRegions).toBeGreaterThan(0);
    for (const d of chamfer.sizeChangeMm) expect(Math.abs(d)).toBeLessThanOrEqual(1e-4);
  }, 120_000);

  it('criterio 8: la escala (2, 1, 1) del objeto da lo mismo que la malla con la escala aplicada (1e-4 mm)', async () => {
    const sphere = uvSphere(R, 24, 12);
    place(sphere, { scale: [2, 1, 1] });
    setModuleEnabled(ID, true);
    const res = await runCommand('detail_mesh', { objectId: 'pieza' });
    expect(res.ok, res.error).toBe(true);
    expect(body(res).applied).toBe(true);
    const out = store().objects[0];
    expect(out.scale).toEqual([2, 1, 1]);
    const expected = (await detailMesh(scaled(sphere, [2, 1, 1]))).mesh;
    expect(Array.from(out.mesh.indices)).toEqual(Array.from(expected.indices));
    let drift = 0;
    for (let i = 0; i < expected.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) drift = Math.max(drift, Math.abs(out.mesh.positions[i + k] * out.scale[k] - expected.positions[i + k]));
    }
    expect(drift).toBeLessThanOrEqual(1e-4);
  }, 60_000);

  it('criterio 8: una esfera pintada a dos colores conserva cada color por el comando', async () => {
    place(paintedSphere());
    setModuleEnabled(ID, true);
    const res = await runCommand('detail_mesh', { objectId: 'pieza' });
    expect(res.ok, res.error).toBe(true);
    const out = store().objects[0].mesh;
    expect(out.indices.length).toBeGreaterThan(paintedSphere().indices.length);
    expect(out.faceColors?.length).toBe(out.indices.length / 3);
    let red = 0;
    for (let k = 0; k < out.indices.length; k += 3) {
      const y = (out.positions[out.indices[k] * 3 + 1] + out.positions[out.indices[k + 1] * 3 + 1] + out.positions[out.indices[k + 2] * 3 + 1]) / 3;
      expect(out.faceColors![k / 3]).toBe(y > 0 ? '#ff0000' : '#0000ff');
      if (y > 0) red++;
    }
    expect(red).toBeGreaterThan(0);
  }, 60_000);

  it('criterio 9: el bus y el motor sin app dan el mismo informe; un deshacer devuelve la malla original', async () => {
    const obj = place(uvSphere(R, 24, 12), { scale: [1.5, 1, 1] });
    setModuleEnabled(ID, true);
    const params = { objectId: 'pieza', toleranceMm: 0.05, sharpAngleDeg: 35 };
    const app = await runCommand('detail_mesh', params);
    expect(app.ok, app.error).toBe(true);
    const headless = await headlessWith(obj);
    const fromHeadless = await headless.detailMesh(params);
    expect(JSON.parse(JSON.stringify(fromHeadless))).toEqual(JSON.parse(JSON.stringify(body(app))));

    expect(store().objects[0].mesh.indices.length).toBeGreaterThan(obj.mesh.indices.length);
    store().undo();
    expect(store().objects[0].mesh.positions).toEqual(obj.mesh.positions);
    expect(store().objects[0].mesh.indices).toEqual(obj.mesh.indices);
  }, 120_000);

  it('criterio 9: fuera de rango da invalid-params y una malla abierta MESH_INVALID, sin cambiar la escena', async () => {
    const sphere = uvSphere(R, 24, 12);
    place(sphere);
    setModuleEnabled(ID, true);
    for (const bad of [{ toleranceMm: 0.001 }, { toleranceMm: 2 }, { sharpAngleDeg: 0 }, { maxTriangles: 999 }, { maxTriangles: 1500.5 }, { maxDeviationMm: 20 }, { extra: 1 }]) {
      const res = await runCommand('detail_mesh', { objectId: 'pieza', ...bad });
      expect(res, JSON.stringify(bad)).toMatchObject({ ok: false, errorCode: 'invalid-params' });
    }
    place({ positions: sphere.positions, indices: sphere.indices.slice(3) });
    const before = store().objects;
    const res = await runCommand('detail_mesh', { objectId: 'pieza' });
    expect(res).toMatchObject({ ok: false, errorCode: 'MESH_INVALID' });
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(0);
  }, 60_000);
});
