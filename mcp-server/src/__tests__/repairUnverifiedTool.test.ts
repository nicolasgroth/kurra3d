/**
 * @file mcp-server/src/__tests__/repairUnverifiedTool.test.ts
 * @description Reparar por MCP, sin la app, con el presupuesto del anidamiento agotado (se reemplaza en la prueba el
 * módulo de valores por omisión, `nestingDefaults.ts`, por uno sin presupuesto): `kura_diagnose_mesh` trae
 * `unverifiedShells` mayor que 0 y `clean` en falso, `kura_repair_mesh` lo trae en la respuesta y en `before` y `after`,
 * no da vuelta nada y la malla queda intacta (el hueco sigue siendo hueco).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { cubesMesh, holedCube, looseCubes } from '../../../src/engine/__tests__/manyShellsFixtures';
import { volumesByShell } from '../../../src/engine/__tests__/shellOrderUtils';
import { session, text } from './mcpSessionTestUtils.js';

vi.mock('../../../src/engine/repair/nestingDefaults', () => ({ NESTING_DEFAULTS: { workBudget: 0, workPerTriangle: 0 } }));

async function call(client: Awaited<ReturnType<typeof session>>['client'], name: string, args: Record<string, unknown>) {
  const res = await client.callTool({ name, arguments: args });
  expect(res.isError, text(res)).toBeFalsy();
  return JSON.parse(text(res));
}

describe('MCP sin la app: partes con la orientación sin verificar', () => {
  it('el diagnóstico y Reparar las cuentan, clean queda en falso y la malla no cambia', async () => {
    const mesh = cubesMesh([...holedCube([0, 0, 0]), ...looseCubes(10)]);
    const { client, headless } = await session();
    headless.addObject(makeObject('cubos', mesh));
    const before = volumesByShell(headless.getObject('cubos').mesh);
    const diag = await call(client, 'kura_diagnose_mesh', { objectId: 'cubos' });
    expect(diag.diagnosis.closed).toBe(true);
    expect(diag.diagnosis.unverifiedShells).toBe(1);
    expect(diag.diagnosis.invertedShells).toBe(0);
    expect(diag.diagnosis.clean).toBe(false);
    const repaired = await call(client, 'kura_repair_mesh', { objectId: 'cubos' });
    expect(repaired.unverifiedShells).toBe(1);
    expect(repaired.before.unverifiedShells).toBe(1);
    expect(repaired.after.unverifiedShells).toBe(1);
    expect(repaired.after.clean).toBe(false);
    expect(repaired.actions.reorientedShells).toBe(0);
    const after = volumesByShell(headless.getObject('cubos').mesh);
    expect(after).toEqual(before);
    expect(after.filter((v) => v < 0)).toHaveLength(1);
  }, 120_000);
});
