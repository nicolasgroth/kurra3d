/**
 * @file mcp-server/src/__tests__/detailTools.test.ts
 * @description `kura_detail_mesh` sin la app (módulo `kura.detail`, lote 1 de «Detallar»). Nace apagada: no se lista y
 * llamarla da `module-disabled`. Encendida: la descripción y la respuesta traen el texto fijo; `dryRun` da el mismo
 * informe que la ejecución real y `kura_get_scene_state` queda idéntico; nada que detallar no cambia la escena; un
 * valor fuera de rango es un error; una malla abierta, `MESH_INVALID`. Criterio 10: con el crecimiento de memoria
 * rechazado da `[ENGINE_OUT_OF_MEMORY]`, la escena queda igual y la llamada siguiente funciona.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import { installGrowRefusal, setGrowRefusal } from '../../../src/engine/devGrowLimit';
import { box, uvSphere } from '../../../src/engine/__tests__/detailFixtures';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { discardManifoldModule } from '../../../src/engine/manifoldKernel';
import { t } from '../../../src/i18n/index';
import type { MeshData } from '../../../src/types/kura';
import { names, session, text } from './mcpSessionTestUtils.js';

// Antes de que el motor envuelva `grow`: el rechazo llega como uno de la plataforma.
installGrowRefusal();

const TOOL = 'kura_detail_mesh';
const INITIAL_HEAP = 16 * 1024 * 1024;

async function sessionWith(mesh: MeshData) {
  const s = await session({ modules: 'kura.detail=on' });
  s.headless.addObject({ ...makeObject('pieza', mesh), name: 'Part' });
  const call = (args: Record<string, unknown>) => s.client.callTool({ name: TOOL, arguments: { objectId: 'pieza', ...args } });
  const state = async () => JSON.parse(text(await s.client.callTool({ name: 'kura_get_scene_state', arguments: {} })));
  return { ...s, call, state };
}

describe('kura_detail_mesh sin la app', () => {
  afterEach(() => setGrowRefusal(null));

  it('nace apagada: no se lista y llamarla da module-disabled', async () => {
    const { client } = await session();
    expect(await names(client)).not.toContain(TOOL);
    const res = await client.callTool({ name: TOOL, arguments: { objectId: 'pieza' } });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain('[module-disabled]');
  });

  it('encendida se lista y su descripción trae el texto fijo', async () => {
    const { client } = await session({ modules: 'kura.detail=on' });
    const tool = (await client.listTools()).tools.find((x) => x.name === TOOL);
    expect(tool?.description).toContain(t('en', 'detail.notice'));
    expect(tool?.annotations?.readOnlyHint).toBe(false);
  });

  it('dryRun da el mismo informe que la ejecución real sin cambiar la escena; la respuesta trae el texto fijo', async () => {
    const { call, state } = await sessionWith(uvSphere(20, 24, 12));
    const before = await state();
    const dry = await call({ dryRun: true });
    expect(dry.isError, text(dry)).toBeFalsy();
    expect(await state()).toEqual(before);
    const dryBody = JSON.parse(text(dry));
    expect(dryBody.notice).toBe(t('en', 'detail.notice'));
    expect(dryBody.applied).toBe(true);

    const real = await call({});
    expect(real.isError, text(real)).toBeFalsy();
    const realBody = JSON.parse(text(real));
    expect({ ...realBody, dryRun: true }).toEqual(dryBody);
    const after = await state();
    expect(after.objects[0].stats.triangles).toBe(realBody.trianglesAfter);
    expect(realBody.trianglesAfter).toBeGreaterThan(realBody.trianglesBefore);
  }, 60_000);

  it('nada que detallar: applied false, DETAIL_NO_CHANGE y la escena igual', async () => {
    const { call, state } = await sessionWith(await box([30, 30, 30]));
    const before = await state();
    const body = JSON.parse(text(await call({})));
    expect(body.applied).toBe(false);
    expect(body.warnings.map((w: { code: string }) => w.code)).toContain('DETAIL_NO_CHANGE');
    expect(body.warnings[0].message).toBeTruthy();
    expect(await state()).toEqual(before);
  }, 60_000);

  it('fuera de rango es un error y una malla abierta da MESH_INVALID', async () => {
    const sphere = uvSphere(20, 24, 12);
    const { call, state } = await sessionWith({ positions: sphere.positions, indices: sphere.indices.slice(3) });
    const before = await state();
    expect((await call({ toleranceMm: 5 })).isError).toBe(true);
    expect((await call({ maxTriangles: 10 })).isError).toBe(true);
    const open = await call({});
    expect(open.isError).toBe(true);
    expect(text(open)).toMatch(/^\[MESH_INVALID\]/);
    expect(await state()).toEqual(before);
  }, 60_000);

  it('criterio 10: con la memoria agotada da [ENGINE_OUT_OF_MEMORY], la escena queda igual y la siguiente funciona', async () => {
    const { call, state } = await sessionWith(uvSphere(60, 24, 12));
    const heavy = { toleranceMm: 0.005, maxTriangles: 400_000 };
    const before = await state();
    discardManifoldModule();
    setGrowRefusal({ aboveBytes: INITIAL_HEAP });
    const failed = await call(heavy);
    expect(failed.isError).toBe(true);
    expect(text(failed)).toMatch(/^\[ENGINE_OUT_OF_MEMORY\]/);
    expect(await state()).toEqual(before);

    setGrowRefusal(null);
    const ok = await call(heavy);
    expect(ok.isError, text(ok)).toBeFalsy();
    expect(JSON.parse(text(ok)).applied).toBe(true);
  }, 120_000);
});
