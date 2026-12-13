/**
 * @file mcp-server/src/__tests__/splitCrossedShellsTool.test.ts
 * @description Criterio 11 del volumen con cáscaras que se cruzan, lado del servidor MCP sin la app: con dos esferas
 * solapadas (caso a), `kura_split_for_bed` (cama de 40³) y `kura_split_by_zones` dan lo mismo que el motor de la app
 * (comparten motor), devuelven el aviso `SPLIT_SHELLS_UNITED` en `warnings` y el volumen real en `volumes.solid` (por
 * zonas, `solidVolumeMm3`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import * as engine from '../../../src/engine/index';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { disposeShells, meshOfShells, realVolume, twoSpheres } from '../../../src/engine/split/__tests__/crossedShellsFixtures';
import { session, text } from './mcpSessionTestUtils.js';

/** Dos esferas solapadas como una malla de dos cáscaras sin unir, y su volumen real. */
async function spheres() {
  const w = await engine.initManifoldEngine();
  const shells = twoSpheres(w);
  try {
    return { mesh: meshOfShells(shells), real: realVolume(w, shells) };
  } finally {
    disposeShells(shells);
  }
}

const codes = (warnings: Array<{ code: string }>) => warnings.map((x) => x.code);
const rel = (a: number, b: number) => Math.abs(a - b) / b;

describe('MCP sin la app: dividir dos esferas solapadas', () => {
  it('kura_split_for_bed une las cáscaras, avisa y da las mismas piezas que el motor de la app', async () => {
    const { mesh, real } = await spheres();
    const { client, headless } = await session();
    headless.addObject(makeObject('esferas', mesh));
    const bed = { widthMm: 40, depthMm: 40, heightMm: 40 };
    const res = await client.callTool({
      name: 'kura_split_for_bed', arguments: { objectId: 'esferas', bedWidthMm: 40, bedDepthMm: 40, bedHeightMm: 40, connectorType: 'none', detail: true },
    });
    expect(res.isError, text(res)).toBeFalsy();
    const body = JSON.parse(text(res));
    expect(codes(body.warnings)).toContain('SPLIT_SHELLS_UNITED');
    expect(body.warnings.find((x: { code: string }) => x.code === 'SPLIT_SHELLS_UNITED').params.count).toBe(2);
    expect(rel(body.volumes.solid, real)).toBeLessThan(1e-6);

    // El motor de la app con el mismo modelo y la misma cama
    const obj = makeObject('esferas', mesh);
    const plan = await engine.planBedSplit(obj, bed, { connector: null, allowRotation: body.plan.allowRotation ?? true });
    const ref = await engine.executeBedSplitGeometry(obj, plan, { labels: 'none' });
    expect(body.parts).toHaveLength(ref.parts.length);
    expect(codes(ref.warnings)).toContain('SPLIT_SHELLS_UNITED');
    expect(body.volumes.solid).toBeCloseTo(ref.solidVolumeMm3!, 3);
    expect(body.volumes.source).toBeCloseTo(ref.sourceVolumeMm3, 3);
  }, 240_000);

  it('kura_split_by_zones une las cáscaras y devuelve el aviso', async () => {
    const { mesh, real } = await spheres();
    const { client, headless } = await session({ modules: 'kura.split-zones=on' });
    headless.addObject(makeObject('esferas', mesh));
    const res = await client.callTool({ name: 'kura_split_by_zones', arguments: { objectId: 'esferas', connectorType: 'none', detail: true } });
    expect(res.isError, text(res)).toBeFalsy();
    const body = JSON.parse(text(res));
    expect(codes(body.warnings)).toContain('SPLIT_SHELLS_UNITED');
    expect(rel(body.solidVolumeMm3, real)).toBeLessThan(1e-6);
    // Las piezas suman el volumen real (sin conector)
    expect(rel(body.parts.reduce((s: number, p: { volumeMm3: number }) => s + p.volumeMm3, 0), real)).toBeLessThan(1e-4);
  }, 240_000);
});
