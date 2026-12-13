/**
 * @file mcp-server/src/__tests__/repairManyPartsTool.test.ts
 * @description Reparar por MCP, sin la app, un modelo con 100 partes cerradas (un cubo con hueco y 98 cubos sueltos):
 * `kura_diagnose_mesh` no marca invertidas ni partes sin verificar, `kura_repair_mesh` no da vuelta ninguna y el hueco
 * sigue siendo hueco (una sola cáscara de volumen negativo y el volumen total igual).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { cubesMesh, expectedVolume, holeAmongLoose } from '../../../src/engine/__tests__/manyShellsFixtures';
import { volumesByShell } from '../../../src/engine/__tests__/shellOrderUtils';
import { session, text } from './mcpSessionTestUtils.js';

async function call(client: Awaited<ReturnType<typeof session>>['client'], name: string, args: Record<string, unknown>) {
  const res = await client.callTool({ name, arguments: args });
  expect(res.isError, text(res)).toBeFalsy();
  return JSON.parse(text(res));
}

describe('MCP sin la app: reparar un modelo con 100 partes', () => {
  it('el hueco del cubo se conserva y no queda nada sin verificar', async () => {
    const cubes = holeAmongLoose(100);
    const { client, headless } = await session();
    headless.addObject(makeObject('cubos', cubesMesh(cubes)));
    const diag = await call(client, 'kura_diagnose_mesh', { objectId: 'cubos' });
    expect(diag.diagnosis.invertedShells).toBe(0);
    expect(diag.diagnosis.unverifiedShells).toBe(0);
    expect(diag.diagnosis.clean).toBe(true);
    const repaired = await call(client, 'kura_repair_mesh', { objectId: 'cubos' });
    expect(repaired.actions.reorientedShells).toBe(0);
    expect(repaired.unverifiedShells).toBe(0);
    expect(repaired.after.invertedShells).toBe(0);
    expect(repaired.after.unverifiedShells).toBe(0);
    const vols = volumesByShell(headless.getObject('cubos').mesh);
    expect(vols.filter((v) => v < 0)).toHaveLength(1);
    const total = vols.reduce((a, b) => a + b, 0);
    expect(Math.abs(total - expectedVolume(cubes)) / expectedVolume(cubes)).toBeLessThan(1e-4);
  }, 120_000);
});
