/**
 * @file mcp-server/src/__tests__/repairTinyShellsTool.test.ts
 * @description `kura_repair_mesh` por MCP, sin la app, con un letrero de 200 mm y 60 puntos cerrados de 1,5 mm:
 * `kura_diagnose_mesh` cuenta 60 diminutos; sin `removeTinyShells` no cambia nada; con `true` quita exactamente los 60.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { boxesMesh, signBoxes } from '../../../src/engine/__tests__/repairFixtures';
import { session, text } from './mcpSessionTestUtils.js';

async function call(client: Awaited<ReturnType<typeof session>>['client'], name: string, args: Record<string, unknown>) {
  const res = await client.callTool({ name, arguments: args });
  expect(res.isError, text(res)).toBeFalsy();
  return JSON.parse(text(res));
}

describe('MCP sin la app: partes diminutas', () => {
  it('sin removeTinyShells se conservan los 60 puntos; con true se quitan', async () => {
    const { client, headless } = await session();
    headless.addObject(makeObject('letrero', boxesMesh(signBoxes(1.5))));
    const diag = await call(client, 'kura_diagnose_mesh', { objectId: 'letrero' });
    expect(diag.diagnosis.tinyShells).toBe(60);
    const plain = await call(client, 'kura_repair_mesh', { objectId: 'letrero' });
    expect(plain.changed).toBe(false);
    expect(headless.getObject('letrero').mesh.indices.length).toBe(61 * 36);
    const tiny = await call(client, 'kura_repair_mesh', { objectId: 'letrero', removeTinyShells: true });
    expect(tiny.changed).toBe(true);
    expect(tiny.actions.removedShells).toBe(60);
    expect(tiny.actions.removedTinyShells).toBe(60);
    expect(headless.getObject('letrero').mesh.indices.length).toBe(36);
  }, 60_000);
});
