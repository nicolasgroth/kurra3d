/**
 * @file mcp-server/src/__tests__/splitZonesWrite.test.ts
 * @description `kura_split_by_zones` sin la app (lote 2 de «Dividir por zonas»). Criterio 8: un cortador inyectado que
 * devuelve un volumen erróneo da `ZONES_CUT_FAILED` y `get_scene_state` queda idéntico; con zonas en ciclo,
 * `ZONES_CYCLE` y la escena sin cambios. La herramienta nace apagada; encendida, `dryRun` devuelve solo el plan (el
 * mismo de `kura_detect_zones`) sin tocar la escena, y sin `dryRun` reemplaza el muñeco por sus 6 piezas con nombre
 * de zona (en inglés, como todo nombre sin app), en resumen o con `detail`. Los objetos entran a la escena por el
 * camino público `addObject`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { parseSplitByZones } from '../../../src/core/bus/splitZonesSchema';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { isEngineError } from '../../../src/engine/engineErrors';
import { splitByZonePlane, type ZoneCutter } from '../../../src/engine/zones';
import { handleOnBoxMesh, mannequinMesh } from '../../../src/engine/zones/__tests__/zoneFixtures';
import type { MeshData, SceneObject } from '../../../src/types/kura';
import { KuraHeadlessEngine } from '../headlessEngine.js';
import { names, session, text } from './mcpSessionTestUtils.js';

const TOOL = 'kura_split_by_zones';

/** Pone `obj` en la escena del motor sin app (como lo dejaría una importación). */
function place(headless: KuraHeadlessEngine, obj: SceneObject): void {
  headless.addObject(obj);
}
const object = (id: string, mesh: MeshData, name: string): SceneObject => ({ ...makeObject(id, mesh), name });

/** Cortador que devuelve la mitad de arriba dos veces: los volúmenes no cuadran. */
const wrongVolume: ZoneCutter = (body, normal, offset) => {
  const [above, below] = splitByZonePlane(body, normal, offset);
  below.delete();
  return [above, above.translate([0, 0, 0])];
};

async function failure(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (err) {
    if (isEngineError(err)) return err.code;
    throw err;
  }
  return 'ok';
}

describe('addObject (camino público para poner un objeto en la escena sin app)', () => {
  it('guarda una copia y rechaza un id repetido', async () => {
    const headless = new KuraHeadlessEngine();
    const obj = object('asa', await handleOnBoxMesh(4), 'Handle');
    expect(headless.addObject(obj)).toMatchObject({ id: 'asa', name: 'Handle' });
    obj.mesh.positions[0] += 100;
    expect(headless.getObject('asa').mesh.positions[0]).not.toBe(obj.mesh.positions[0]);
    expect(() => headless.addObject(obj)).toThrow(/already/);
    expect(headless.getSceneState().objectCount).toBe(1);
  });
});

describe('kura_split_by_zones sin la app: fallos sin cambios (criterio 8)', () => {
  it('un corte con volumen erróneo da ZONES_CUT_FAILED y get_scene_state queda idéntico', async () => {
    const headless = new KuraHeadlessEngine();
    place(headless, object('muneco', await mannequinMesh(), 'Mannequin'));
    const before = JSON.stringify(headless.getSceneState());
    const request = parseSplitByZones({ objectId: 'muneco', connectorType: 'none' });
    expect(await failure(() => headless.splitByZones(request, { cutter: wrongVolume }))).toBe('ZONES_CUT_FAILED');
    expect(JSON.stringify(headless.getSceneState())).toBe(before);
    expect(headless.getObject('muneco').mesh.indices.length).toBeGreaterThan(0);
  }, 60_000);

  it('con zonas en ciclo da ZONES_CYCLE y la escena no cambia', async () => {
    const headless = new KuraHeadlessEngine();
    place(headless, object('asa', await handleOnBoxMesh(), 'Handle'));
    const before = JSON.stringify(headless.getSceneState());
    expect(await failure(() => headless.splitByZones(parseSplitByZones({ objectId: 'asa' })))).toBe('ZONES_CYCLE');
    expect(JSON.stringify(headless.getSceneState())).toBe(before);
  }, 60_000);
});

describe('kura_split_by_zones por el servidor MCP sin la app', () => {
  it('nace apagada: no se lista', async () => {
    const { client } = await session();
    expect(await names(client)).not.toContain(TOOL);
  });

  it('dryRun devuelve el plan de kura_detect_zones sin tocar la escena; sin dryRun, 6 piezas con nombre de zona', async () => {
    const { client, headless } = await session({ modules: 'kura.split-zones=on' });
    place(headless, object('muneco', await mannequinMesh(), 'Mannequin'));
    const before = JSON.stringify(headless.getSceneState());
    const args = { objectId: 'muneco', names: { z2: 'Head' } };
    const dry = await client.callTool({ name: TOOL, arguments: { ...args, dryRun: true, detail: true } });
    expect(dry.isError, text(dry)).toBeFalsy();
    const detected = await client.callTool({ name: 'kura_detect_zones', arguments: args });
    const dryBody = JSON.parse(text(dry));
    expect(dryBody.dryRun).toBe(true);
    expect(dryBody.plan).toEqual(JSON.parse(text(detected)));
    expect(JSON.stringify(headless.getSceneState())).toBe(before);

    // Sin detail, el resumen del dryRun trae las fronteras y los avisos del plan, y no dice «0 piezas».
    const summary = JSON.parse(text(await client.callTool({ name: TOOL, arguments: { ...args, dryRun: true } })));
    expect(summary.dryRun).toBe(true);
    expect(summary.pieces).toBeUndefined();
    expect(summary.planned).toEqual({ pieces: 6, joints: 5, upperBound: true });
    expect(summary.boundaries).toHaveLength(5);
    for (const b of summary.boundaries) {
      expect(Object.keys(b).sort()).toEqual(['completeness', 'cutStep', 'piece', 'purity', 'status', 'zones']);
    }
    expect(summary.planWarnings).toEqual(dryBody.plan.warnings);
    expect(summary.canCut).toBe(true);

    const res = await client.callTool({ name: TOOL, arguments: { ...args, connectorType: 'none', meshFingerprint: dryBody.plan.meshFingerprint } });
    expect(res.isError, text(res)).toBeFalsy();
    const body = JSON.parse(text(res));
    expect(body.pieces).toBe(6);
    expect(body.joints.total).toBe(5);
    // El resumen del corte también trae las fronteras (estado, pureza, completitud) y los avisos del plan.
    expect(body.boundaries.map((b: { status: string }) => b.status)).toEqual(summary.boundaries.map((b: { status: string }) => b.status));
    expect(body.planWarnings).toEqual(summary.planWarnings);
    expect(body.planned).toBeUndefined();
    expect(body.parts.map((p: { name: string }) => p.name)).toEqual(expect.arrayContaining(['Mannequin · Zone 1', 'Mannequin · Head']));
    expect(body.parts.find((p: { zone: string }) => p.zone === 'z2').name).toBe('Mannequin · Head');
    const state = headless.getSceneState();
    expect(state.objectCount).toBe(6);
    expect(state.objects.some((o) => o.id === 'muneco')).toBe(false);
  }, 120_000);

  it('con detail da el plan completo y las uniones en ejes del usuario', async () => {
    const { client, headless } = await session({ modules: 'kura.split-zones=on' });
    place(headless, object('muneco', await mannequinMesh(), 'Mannequin'));
    const res = await client.callTool({ name: TOOL, arguments: { objectId: 'muneco', connectorType: 'none', detail: true } });
    expect(res.isError, text(res)).toBeFalsy();
    const body = JSON.parse(text(res));
    expect(body.plan.boundaries).toHaveLength(5);
    expect(body.joints).toHaveLength(5);
    for (const j of body.joints) expect(j.normal).toHaveLength(3);
    expect(body.parts).toHaveLength(6);
    expect(body.parts.every((p: { volumeMm3: number }) => p.volumeMm3 > 0)).toBe(true);
  }, 120_000);
});
