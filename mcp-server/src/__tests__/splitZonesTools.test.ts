/**
 * @file mcp-server/src/__tests__/splitZonesTools.test.ts
 * @description Criterio 10 de «Dividir por zonas» (lote 1), lado del servidor MCP: `kura_detect_zones` nace apagado
 * (`module-disabled`, como el bus); encendido con `KURA_MODULES`, sin la app da para el muñeco lo mismo que el camino
 * del bus (`detectZonesInProcess`, que la prueba del módulo en la app compara con el comando), también con dos cuerpos
 * sueltos (la base queda entera con `ZONES_BODIES_KEPT_WHOLE` hasta volver a dividirla), rechaza un valor
 * fuera de rango con un error tipado y una huella vieja con `ZONES_STALE`. Con la app conectada manda `detect_zones`
 * al bus con los mismos parámetros.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { detectZonesInProcess } from '../../../src/core/bus/splitZonesSchema';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { coarseMannequinMesh, concatMeshes, mannequinMesh, reliefBaseMesh } from '../../../src/engine/zones/__tests__/zoneFixtures';
import type { SceneObject } from '../../../src/types/kura';
import { registerSplitZonesTools } from '../modules/splitZonesTools.js';
import type { KuraToolContext } from '../toolDispatch.js';
import { names, session, text } from './mcpSessionTestUtils.js';

const TOOL = 'kura_detect_zones';

/** Sesión sin app con el muñeco en la escena (id `muneco`). */
async function withMannequin(modules?: string) {
  const s = await session(modules ? { modules } : {});
  const obj: SceneObject = makeObject('muneco', await mannequinMesh());
  const original = s.headless.getObject.bind(s.headless);
  vi.spyOn(s.headless, 'getObject').mockImplementation((id: string) => (id === obj.id ? obj : original(id)) as never);
  return { ...s, obj };
}

type ToolResult = Awaited<ReturnType<Awaited<ReturnType<typeof session>>['client']['callTool']>>;
/** Código del error tipado (segundo bloque: `{ code, params }`). */
const codeOf = (res: ToolResult) => JSON.parse((res.content as Array<{ text: string }>)[1].text).code as string;

describe('kura_detect_zones sin la app', () => {
  it('nace apagado (experimental): no se lista y responde module-disabled', async () => {
    const { client } = await withMannequin();
    expect(await names(client)).not.toContain(TOOL);
    const res = await client.callTool({ name: TOOL, arguments: { objectId: 'muneco' } });
    expect(res.isError).toBe(true);
    expect(codeOf(res)).toBe('module-disabled');
  });

  it('encendido: da lo mismo que el camino del bus para el muñeco', async () => {
    const { client, obj } = await withMannequin('kura.split-zones=on');
    expect(await names(client)).toContain(TOOL);
    const args = { objectId: 'muneco', bed: { widthMm: 50, depthMm: 50, heightMm: 50 }, edits: [{ type: 'rename', zone: 'z2', name: 'Cabeza' }] };
    const res = await client.callTool({ name: TOOL, arguments: args });
    expect(res.isError, text(res)).toBeFalsy();
    const body = JSON.parse(text(res));
    const reference = JSON.parse(JSON.stringify(await detectZonesInProcess(args, () => obj)));
    expect(body).toEqual(reference);
    expect(body.zones).toHaveLength(6);
    expect(body.zones.find((z: { id: string }) => z.id === 'z2').name).toBe('Cabeza');
  }, 60_000);

  it('con dos cuerpos sueltos da lo mismo que el bus: la base entera con su aviso, y al volver a dividirla sin aviso', async () => {
    const s = await session({ modules: 'kura.split-zones=on' });
    const obj: SceneObject = makeObject('dos', concatMeshes(await coarseMannequinMesh(), await reliefBaseMesh()));
    const original = s.headless.getObject.bind(s.headless);
    vi.spyOn(s.headless, 'getObject').mockImplementation((id: string) => (id === obj.id ? obj : original(id)) as never);
    const first = JSON.parse(text(await s.client.callTool({ name: TOOL, arguments: { objectId: 'dos' } })));
    expect(first).toEqual(JSON.parse(JSON.stringify(await detectZonesInProcess({ objectId: 'dos' }, () => obj))));
    expect(first.zones).toHaveLength(7);
    const kept = first.warnings.find((w: { code: string }) => w.code === 'ZONES_BODIES_KEPT_WHOLE');
    expect(kept.params).toEqual({ count: 1 });
    const args = { objectId: 'dos', edits: [{ type: 'redivide', zone: kept.zones[0] }] };
    const again = JSON.parse(text(await s.client.callTool({ name: TOOL, arguments: args })));
    expect(again).toEqual(JSON.parse(JSON.stringify(await detectZonesInProcess(args, () => obj))));
    expect(again.zones.length).toBeGreaterThan(7);
    expect(again.warnings.some((w: { code: string }) => w.code === 'ZONES_BODIES_KEPT_WHOLE')).toBe(false);
  }, 60_000);

  it('fuera de rango y huella vieja son errores tipados', async () => {
    const { client } = await withMannequin('kura.split-zones=on');
    const out = await client.callTool({ name: TOOL, arguments: { objectId: 'muneco', sensitivity: 2 } });
    expect(out.isError).toBe(true);
    // El esquema zod lo rechaza antes del motor: error JSON-RPC -32602 (parámetros inválidos) que nombra el campo.
    expect(text(out)).toMatch(/-32602/);
    expect(text(out)).toMatch(/sensitivity/);
    // Estricto como el bus: un campo desconocido también es -32602.
    const extra = await client.callTool({ name: TOOL, arguments: { objectId: 'muneco', bogus: 1 } });
    expect(extra.isError).toBe(true);
    expect(text(extra)).toMatch(/-32602/);
    const stale = await client.callTool({ name: TOOL, arguments: { objectId: 'muneco', meshFingerprint: 'deadbeef' } });
    expect(stale.isError).toBe(true);
    expect(codeOf(stale)).toBe('ZONES_STALE');
    const unknown = await client.callTool({ name: TOOL, arguments: { objectId: 'muneco', edits: [{ type: 'merge', zones: ['z1', 'z9'] }] } });
    expect(unknown.isError).toBe(true);
    expect(codeOf(unknown)).toBe('ZONES_UNKNOWN_ZONE');
  }, 60_000);
});

describe('kura_detect_zones con la app', () => {
  it('manda detect_zones al bus con los mismos parámetros', async () => {
    const tools: Record<string, (args: Record<string, unknown>) => Promise<{ content: Array<{ text: string }> }>> = {};
    const server = { registerTool: (name: string, _def: unknown, handler: (args: Record<string, unknown>) => Promise<never>) => { tools[name] = handler; } };
    const sendCommand = vi.fn(async () => ({ ok: true, result: { zones: [] } }));
    const ctx = {
      bridge: { isConnected: () => true, isReadOnly: () => true, consumeRateLimit: () => undefined, sendCommand },
      headless: {},
    } as unknown as KuraToolContext;
    registerSplitZonesTools(server as never, ctx);
    const args = { objectId: 'muneco', method: 'seams', sensitivity: 0.2 };
    const res = await tools[TOOL](args);
    expect(sendCommand).toHaveBeenCalledWith('detect_zones', args, undefined, expect.anything());
    expect(JSON.parse(res.content[0].text)).toMatchObject({ mode: 'live-bridge', command: 'detect_zones', result: { zones: [] } });
  });
});
