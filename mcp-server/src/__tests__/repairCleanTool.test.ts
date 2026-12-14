/**
 * @file mcp-server/src/__tests__/repairCleanTool.test.ts
 * @description Reparar por MCP, sin la app: una malla limpia sale de `kura_repair_mesh` con los mismos vértices e índices
 * y `changed: false`; una con aristas de más de dos caras (partes que se tocan) ya no es limpia en `kura_diagnose_mesh`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { boxesMesh, touchingCubesMesh } from '../../../src/engine/__tests__/repairFixtures';
import { splitEdge } from '../../../src/engine/__tests__/repairEdgeFixtures';
import { session, text } from './mcpSessionTestUtils.js';

async function call(client: Awaited<ReturnType<typeof session>>['client'], name: string, args: Record<string, unknown>) {
  const res = await client.callTool({ name, arguments: args });
  expect(res.isError, text(res)).toBeFalsy();
  return JSON.parse(text(res));
}

describe('MCP sin la app: Reparar no toca una malla limpia', () => {
  it('kura_repair_mesh devuelve la malla limpia idéntica y changed: false', async () => {
    // Cubo de 100 mm con una arista válida de 0,0001 mm (antes la soldadura la colapsaba)
    const mesh = splitEdge(boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]), 0, [1e-6], [1e-6]);
    const { client, headless } = await session();
    headless.addObject(makeObject('cubo', mesh));
    const pos = Array.from(headless.getObject('cubo').mesh.positions);
    const idx = Array.from(headless.getObject('cubo').mesh.indices);
    const diag = await call(client, 'kura_diagnose_mesh', { objectId: 'cubo' });
    expect(diag.diagnosis.clean).toBe(true);
    const repaired = await call(client, 'kura_repair_mesh', { objectId: 'cubo' });
    expect(repaired.changed).toBe(false);
    expect(Array.from(headless.getObject('cubo').mesh.positions)).toEqual(pos);
    expect(Array.from(headless.getObject('cubo').mesh.indices)).toEqual(idx);
  }, 120_000);

  it('kura_diagnose_mesh: con aristas de más de dos caras la malla no es limpia', async () => {
    const { client, headless } = await session();
    headless.addObject(makeObject('cubos', touchingCubesMesh(2, 1, 1, 10)));
    const diag = await call(client, 'kura_diagnose_mesh', { objectId: 'cubos' });
    expect(diag.diagnosis.closed).toBe(true);
    expect(diag.diagnosis.nonManifoldEdges).toBeGreaterThan(0);
    expect(diag.diagnosis.clean).toBe(false);
  }, 120_000);
});
