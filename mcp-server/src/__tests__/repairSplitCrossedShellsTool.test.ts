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
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { concat, damagedSpheres, disposeShells, meshOfShells, realVolume, twoSpheres } from '../../../src/engine/split/__tests__/crossedShellsFixtures';
import { session, text } from './mcpSessionTestUtils.js';

/** Dos esferas cruzadas como una malla de dos cáscaras sin unir, la misma con la segunda al revés, el volumen real y el de una esfera. */
async function spheres() {
  const w = await engine.initManifoldEngine();
  const shells = twoSpheres(w);
  try {
    return { mesh: meshOfShells(shells), damaged: damagedSpheres(w), real: realVolume(w, shells), one: shells[0].solid.volume() };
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

  it('criterio 9 y C1: con una parte al revés, aviso con la cantidad y piezas que suman la esfera buena entera', async () => {
    const { damaged, one } = await spheres();
    const { client, headless } = await session();
    headless.addObject(makeObject('esferas', damaged));
    const body: Body = await call(client, 'kura_split_for_bed', splitArgs);
    expect(body.warnings.find((x) => x.code === 'SPLIT_SHELLS_INVERTED')?.params.count).toBe(1);
    expect(body.warnings.map((x) => x.code)).not.toContain('ASSEMBLY_VOLUME_MISMATCH');
    expect(rel(partsVolume(body), one)).toBeLessThan(0.005);
  }, 240_000);

  it('D1: un cubo de 20 entero dentro de uno de 40 sigue siendo sólido: ni invertido, ni dado vuelta, y Dividir suma 64 000 mm³', async () => {
    const w = await engine.initManifoldEngine();
    const outer = w.Manifold.cube([40, 40, 40], true);
    const inner = w.Manifold.cube([20, 20, 20], true);
    const mesh = concat([{ m: outer }, { m: inner }]);
    outer.delete();
    inner.delete();
    const { client, headless } = await session();
    headless.addObject(makeObject('cubos', mesh));
    const diag = await call(client, 'kura_diagnose_mesh', { objectId: 'cubos' });
    expect(diag.diagnosis.invertedShells).toBe(0);
    const repaired = await call(client, 'kura_repair_mesh', { objectId: 'cubos' });
    expect(repaired.actions.reorientedShells).toBe(0);
    const body: Body = await call(client, 'kura_split_for_bed', { ...splitArgs, objectId: 'cubos', bedWidthMm: 30, bedDepthMm: 30, bedHeightMm: 30 });
    expect(rel(partsVolume(body), 64_000)).toBeLessThan(0.005);
  }, 240_000);
});
