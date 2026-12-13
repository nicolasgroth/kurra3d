/**
 * @file mcp-server/src/__tests__/splitPaintTool.test.ts
 * @description «Dividir conserva la pintura por cara» por MCP, sin la app (`docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`,
 * criterios 1, 3 y 4): `kura_split_for_bed` (por cama y con cortes a mano) y `kura_split_by_zones` dejan en la escena
 * piezas con el color base del objeto en `color` y la pintura de sus caras originales en `faceColors`; tapas y
 * conectores en el color base. Usa los modelos generados de las pruebas del motor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import * as engine from '../../../src/engine/index';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import {
  areaByColor, BASE, DUMBBELL_CENTERS, dumbbellColorAt, nearSphereBorder, paintedDumbbell, paintedSphere, readPieceColors, sphereColorAt,
  worstAreaError,
} from '../../../src/engine/split/__tests__/paintFixtures';
import type { MeshData, Vec3 } from '../../../src/types/kura';
import { session, text } from './mcpSessionTestUtils.js';

type Scene = Awaited<ReturnType<typeof session>>['headless'];

/** Piezas de la escena tras dividir, con su malla de mundo (posición) y su color. */
function scenePieces(headless: Scene, ids: string[]) {
  return ids.map((id) => {
    const o = headless.getObject(id)!;
    return { mesh: o.mesh, offset: o.position as Vec3, color: o.color, rotation: o.rotation };
  });
}

async function splitThroughMcp(mesh: MeshData, tool: string, args: Record<string, unknown>, modules?: string) {
  const { client, headless } = await session(modules ? { modules } : {});
  headless.addObject(makeObject('m', mesh, { color: BASE }));
  const res = await client.callTool({ name: tool, arguments: { objectId: 'm', ...args } });
  expect(res.isError, text(res)).toBeFalsy();
  const body = JSON.parse(text(res));
  const ids: string[] = body.parts.map((p: { id: string }) => p.id);
  return { headless, body, pieces: scenePieces(headless, ids) };
}

function expectPainted(mesh: MeshData, pieces: ReturnType<typeof scenePieces>, centers: Vec3[], expected: (c: Vec3) => string, near: (c: Vec3) => boolean) {
  for (const p of pieces) {
    expect(p.color).toBe(BASE);
    expect(p.rotation).toEqual([0, 0, 0]);
  }
  const r = readPieceColors(pieces, BASE, centers, expected, near);
  expect(r.checkedOriginal).toBeGreaterThan(500);
  expect(r.wrongOriginal).toBe(0);
  expect(r.wrongNew).toBe(0);
  expect(worstAreaError(areaByColor(mesh, BASE), r.originalArea)).toBeLessThan(0.005);
  expect(pieces.some((p) => p.mesh.faceColors?.some((c) => c !== BASE))).toBe(true);
}

describe('MCP sin la app: Dividir conserva la pintura', () => {
  it('kura_split_for_bed por cama de 40³ (con espigas)', async () => {
    const w = await engine.initManifoldEngine();
    const mesh = paintedSphere(w);
    const { pieces } = await splitThroughMcp(mesh, 'kura_split_for_bed', { bedWidthMm: 40, bedDepthMm: 40, bedHeightMm: 40, connectorType: 'dowel' });
    expect(pieces.length).toBeGreaterThan(1);
    expectPainted(mesh, pieces, [[0, 0, 0]], sphereColorAt, nearSphereBorder);
  }, 240_000);

  it('kura_split_for_bed con un corte a mano', async () => {
    const w = await engine.initManifoldEngine();
    const mesh = paintedSphere(w);
    const { pieces } = await splitThroughMcp(mesh, 'kura_split_for_bed', {
      bedWidthMm: 200, bedDepthMm: 200, bedHeightMm: 200, connectorType: 'none', cuts: [{ axis: 'x', positionMm: 5 }],
    }, 'kura.split-manual=on');
    expect(pieces).toHaveLength(2);
    expectPainted(mesh, pieces, [[0, 0, 0]], sphereColorAt, nearSphereBorder);
  }, 240_000);

  it('kura_split_by_zones con la pesa', async () => {
    const w = await engine.initManifoldEngine();
    const mesh = paintedDumbbell(w);
    const { pieces } = await splitThroughMcp(mesh, 'kura_split_by_zones', { connectorType: 'none' }, 'kura.split-zones=on');
    expect(pieces.length).toBeGreaterThanOrEqual(2);
    expectPainted(mesh, pieces, DUMBBELL_CENTERS, dumbbellColorAt, (c) => nearSphereBorder(c) || Math.abs(c[0]) < 6);
  }, 240_000);
});
