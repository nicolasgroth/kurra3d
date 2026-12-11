/**
 * @file mcp-server/src/__tests__/pieceLinkArrange.test.ts
 * @description Vínculo de partes por MCP sin interfaz (criterio 11 del lote fix/repartir-partes-juntas): con la escena
 * que deja importar el 3MF fijo (3 objetos de 2 partes y 2 de 1), `kura_arrange_on_plates` mueve cada logo con su base
 * (3 de 3) y da exactamente el mismo resultado que la ruta de la app (`arrangeOnPlatesTask` + `applyArrangePlan`, las
 * mismas funciones del store); `kura_get_scene_state` devuelve `pieceId`. Con `keepPartsTogether: false` (lote
 * feat/repartir-separar-partes) cada parte se reparte suelta y pierde el vínculo; `dryRun` solo cuenta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { arrangeOnPlatesTask } from '../../../src/core/operations/plateArrangeOperations';
import { applyArrangePlan } from '../../../src/core/scene/arrangeApply';
import { APP_BUILD_POLICY, buildSceneObject } from '../../../src/core/scene/sceneObjects';
import * as engine from '../../../src/engine/index';
import { keptPairs, logoPairs, multiPart3mf, relativeOffsets } from '../../../src/engine/__tests__/pieceFixtures';
import { importedPieceRefs } from '../../../src/store/importGrouping';
import type { SceneObject } from '../../../src/types/kura';
import { createKuraMcpServer } from '../index.js';

const TOKEN = 'p'.repeat(16) + '0123456789abcdef';
const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()?.();
});

/** Objetos de escena como los deja la importación de la app (mismo lector, colocación y vínculo). */
function importedScene(): SceneObject[] {
  const model = engine.parseModelFile('piezas.3mf', multiPart3mf());
  const placed = engine.placeImportedModels([model], 'bed', null);
  const refs = importedPieceRefs([model], placed);
  return placed.map((p, i) => {
    const obj = buildSceneObject({ id: `kura_${i + 1}_part`, name: p.part.name, mesh: p.mesh, position: p.position, color: p.part.color ?? '#808080', role: 'solid' }, APP_BUILD_POLICY);
    return refs[i] !== undefined ? { ...obj, pieceRef: refs[i] } : obj;
  });
}

async function setup() {
  const exportDir = await mkdtemp(join(tmpdir(), 'kura3d-piece-'));
  const { server, bridge, headless } = createKuraMcpServer({ bridgePort: 0, authToken: TOKEN, exportDir });
  const client = new Client({ name: 'kura3d-piece-test', version: '1.0.0' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  cleanup.push(async () => {
    await client.close();
    await server.close();
    await bridge.close();
    await rm(exportDir, { recursive: true, force: true });
  });
  const ok = async (name: string, args: Record<string, unknown> = {}): Promise<any> => {
    const res = await client.callTool({ name, arguments: args });
    const text = (res.content as Array<{ text?: string }>)[0]?.text ?? '';
    expect(res.isError, `${name}: ${text}`).not.toBe(true);
    return JSON.parse(text);
  };
  return { headless, ok };
}

describe('vínculo de partes por MCP', () => {
  it('kura_arrange_on_plates mueve cada logo con su base y coincide con la ruta de la app', async () => {
    const { headless, ok } = await setup();
    const scene = importedScene();
    expect(new Set(scene.map((o) => o.pieceRef).filter(Boolean)).size).toBe(3);
    for (const o of scene) headless.addObject(o);
    const state = await ok('kura_get_scene_state');
    expect(state.objects.filter((o: { pieceId: string | null }) => o.pieceId !== null)).toHaveLength(6);

    const pairs = logoPairs(scene);
    const before = relativeOffsets(scene, pairs);
    const applied = await ok('kura_arrange_on_plates', {});
    expect(applied.placed).toHaveLength(5);
    const after = scene.map((o) => headless.getObject(o.id));
    expect(keptPairs(before, relativeOffsets(after, pairs))).toBe(3);

    // La app aplica el mismo plan con las mismas funciones: mismas poses finales.
    const plan = arrangeOnPlatesTask({ objects: scene, plates: [], groups: [], projectBed: headless.plates.projectBed(), options: {} });
    const app = applyArrangePlan({ objects: scene, plates: [], layout: 'print' }, plan, { makeId: (() => { let n = 0; return () => `p${++n}`; })(), nameFor: (n) => `Placa ${n}` });
    for (const o of app.scene.objects) {
      const h = after.find((x) => x.id === o.id)!;
      expect(h.position).toEqual(o.position);
      expect(h.rotation).toEqual(o.rotation);
    }
  });

  it('kura_spread_one_plate_per_object: cada pieza de varias partes cuenta como una', async () => {
    const { headless, ok } = await setup();
    const scene = importedScene();
    for (const o of scene) headless.addObject(o);
    const pairs = logoPairs(scene);
    const before = relativeOffsets(scene, pairs);
    const spread = await ok('kura_spread_one_plate_per_object', {});
    expect(spread.pieces).toBe(5);
    const after = scene.map((o) => headless.getObject(o.id));
    expect(keptPairs(before, relativeOffsets(after, pairs))).toBe(3);
    for (const p of pairs) expect(after.find((o) => o.id === p.logo)!.plateRef).toBe(after.find((o) => o.id === p.base)!.plateRef);
  });

  it('keepPartsTogether: false con byColor: cada placa de un color, sin vínculos y separated 3; dryRun no suelta nada', async () => {
    const { headless, ok } = await setup();
    const scene = importedScene();
    for (const o of scene) headless.addObject(o);
    const linked = async () => (await ok('kura_get_scene_state')).objects.filter((o: { pieceId: string | null }) => o.pieceId !== null).length;

    const dry = await ok('kura_arrange_on_plates', { criterion: 'byColor', keepPartsTogether: false, dryRun: true });
    expect(dry.separated).toBe(3);
    expect(await linked()).toBe(6);

    const applied = await ok('kura_arrange_on_plates', { criterion: 'byColor', keepPartsTogether: false });
    expect(applied.separated).toBe(3);
    expect(applied.placed).toHaveLength(8);
    expect(await linked()).toBe(0);
    const colors = new Map<string | undefined, Set<string>>();
    for (const o of scene.map((x) => headless.getObject(x.id))) colors.set(o.plateRef, (colors.get(o.plateRef) ?? new Set()).add(o.color.toLowerCase()));
    for (const set of colors.values()) expect(set.size).toBe(1);
  });

  it('por defecto (y con true) separated es 0 y nada pierde el vínculo', async () => {
    const { headless, ok } = await setup();
    for (const o of importedScene()) headless.addObject(o);
    expect((await ok('kura_arrange_on_plates', { keepPartsTogether: true, dryRun: true })).separated).toBe(0);
    expect((await ok('kura_arrange_on_plates', {})).separated).toBe(0);
    expect((await ok('kura_get_scene_state')).objects.filter((o: { pieceId: string | null }) => o.pieceId !== null)).toHaveLength(6);
  });
});
