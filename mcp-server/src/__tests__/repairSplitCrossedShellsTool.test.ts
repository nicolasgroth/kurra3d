/**
 * @file mcp-server/src/__tests__/repairSplitCrossedShellsTool.test.ts
 * @description Reparar y dividir por MCP un modelo con dos partes cerradas que se cruzan (consulta 39), sin la app:
 * `kura_diagnose_mesh` (diagnóstico de `repairMesh` con `dryRun`) no las marca invertidas, `kura_repair_mesh` no da
 * vuelta ninguna, y después `kura_split_for_bed` (cama de 40³) entrega piezas que suman el volumen real de la unión. Con
 * un triángulo menos, reparar y dividir sigue dando el volumen real. Con una parte al revés, Dividir lo avisa
 * (`SPLIT_SHELLS_INVERTED`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import * as engine from '../../../src/engine/index';
import type { MeshData } from '../../../src/types/kura';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { disposeShells, meshOfShells, realVolume, twoSpheres } from '../../../src/engine/split/__tests__/crossedShellsFixtures';
import { session, text } from './mcpSessionTestUtils.js';

/** Dos esferas cruzadas como una malla de dos cáscaras sin unir, el triángulo donde empieza la segunda y el volumen real. */
async function spheres() {
  const w = await engine.initManifoldEngine();
  const shells = twoSpheres(w);
  try {
    const first = meshOfShells(shells.slice(0, 1)).indices.length;
    return { mesh: meshOfShells(shells), first, real: realVolume(w, shells) };
  } finally {
    disposeShells(shells);
  }
}

const rel = (a: number, b: number) => Math.abs(a - b) / b;
type Body = { warnings: Array<{ code: string; params: Record<string, unknown> }>; parts: Array<{ stats: { volumeMm3: number } }> };

async function call(client: Awaited<ReturnType<typeof session>>['client'], name: string, args: Record<string, unknown>) {
  const res = await client.callTool({ name, arguments: args });
  expect(res.isError, text(res)).toBeFalsy();
  return JSON.parse(text(res));
}

const splitArgs = { objectId: 'esferas', bedWidthMm: 40, bedDepthMm: 40, bedHeightMm: 40, connectorType: 'none', detail: true };
const partsVolume = (body: Body) => body.parts.reduce((s, p) => s + p.stats.volumeMm3, 0);

describe('MCP sin la app: reparar y dividir dos partes que se cruzan', () => {
  it('criterio 10: válidas, ni el diagnóstico ni Reparar las dan vuelta y Dividir suma el volumen real', async () => {
    const { mesh, real } = await spheres();
    const { client, headless } = await session();
    headless.addObject(makeObject('esferas', mesh));
    const diag = await call(client, 'kura_diagnose_mesh', { objectId: 'esferas' });
    expect(diag.diagnosis.invertedShells).toBe(0);
    expect(diag.diagnosis.clean).toBe(true);
    const repaired = await call(client, 'kura_repair_mesh', { objectId: 'esferas' });
    expect(repaired.actions.reorientedShells).toBe(0);
    expect(repaired.after.invertedShells).toBe(0);
    const body: Body = await call(client, 'kura_split_for_bed', splitArgs);
    expect(body.warnings.map((x) => x.code)).toContain('SPLIT_SHELLS_UNITED');
    expect(body.warnings.map((x) => x.code)).not.toContain('SPLIT_SHELLS_INVERTED');
    expect(rel(partsVolume(body), real)).toBeLessThan(0.005);
  }, 240_000);

  it('criterio 10: sin el primer triángulo, reparar y dividir queda a menos de 1 % del volumen real', async () => {
    const { mesh, real } = await spheres();
    const { client, headless } = await session();
    headless.addObject(makeObject('esferas', { positions: mesh.positions, indices: mesh.indices.slice(3) }));
    const repaired = await call(client, 'kura_repair_mesh', { objectId: 'esferas' });
    expect(repaired.actions.reorientedShells).toBe(0);
    expect(repaired.after.closed).toBe(true);
    const body: Body = await call(client, 'kura_split_for_bed', splitArgs);
    expect(rel(partsVolume(body), real)).toBeLessThan(0.01);
  }, 240_000);

  it('criterio 9: con una parte al revés, kura_split_for_bed devuelve SPLIT_SHELLS_INVERTED con la cantidad', async () => {
    const { mesh, first } = await spheres();
    const idx = Uint32Array.from(mesh.indices);
    for (let i = first; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    const damaged: MeshData = { positions: mesh.positions, indices: idx };
    const { client, headless } = await session();
    headless.addObject(makeObject('esferas', damaged));
    const body: Body = await call(client, 'kura_split_for_bed', splitArgs);
    expect(body.warnings.find((x) => x.code === 'SPLIT_SHELLS_INVERTED')?.params.count).toBe(1);
  }, 240_000);
});
