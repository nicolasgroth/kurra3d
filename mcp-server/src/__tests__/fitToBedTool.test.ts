/**
 * @file mcp-server/src/__tests__/fitToBedTool.test.ts
 * @description `kura_fit_to_bed` en modo headless: `dryRun` no cambia la escena y devuelve las cuatro
 * alternativas en ejes del usuario; aplicar "scale" deja el objeto dentro de la cama con el factor
 * calculado a mano; una alternativa no disponible se rechaza con código estable.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { createKuraMcpServer } from '../index.js';

const open: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (open.length) await open.pop()?.();
});

async function connect(modules?: string) {
  const { server, bridge } = createKuraMcpServer({ bridgePort: 0, ...(modules ? { modules } : {}) });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'qa', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  open.push(async () => { await client.close(); await server.close(); await bridge.close(); });
  return client;
}

describe('MCP: kura_fit_to_bed', () => {
  it('analiza sin cambiar la escena y aplica escalar en un paso', async () => {
    const client = await connect();
    const raw = async (name: string, args: Record<string, unknown>) => {
      const r = await client.callTool({ name, arguments: args });
      return { error: Boolean(r.isError), text: (r.content as Array<{ text?: string }>).map((c) => c.text ?? '').join('') };
    };
    const call = async (name: string, args: Record<string, unknown>) => {
      const r = await raw(name, args);
      expect(r.error, r.text).toBe(false);
      return JSON.parse(r.text);
    };
    // Caja 300 × 40 × 40 (X, Y, Z del usuario: `depth` es el fondo Y).
    const box = await call('kura_create_primitive', { primitiveType: 'box', params: { width: 300, height: 40, depth: 40 } });
    const bed = { bedWidthMm: 256, bedDepthMm: 256, bedHeightMm: 256, marginMm: 5 };
    const dry = await call('kura_fit_to_bed', { objectIds: [box.id], ...bed });
    expect(dry.dryRun).toBe(true);
    expect(dry.fitsAsIs).toBe(false);
    expect(dry.sizeMm).toEqual([300, 40, 40]);
    expect(dry.alternatives.map((a: { kind: string }) => a.kind)).toEqual(['scale', 'rotate', 'rotateScale', 'split']);
    const scale = dry.alternatives[0];
    expect(scale.factor).toBeCloseTo(0.82, 4);
    // 300 en diagonal no cabe; girar 90° sobre Z tampoco (la cama es cuadrada): no hay giro que quepa.
    expect(dry.alternatives[1].available).toBe(false);
    expect(dry.alternatives[3]).toMatchObject({ available: true, next: 'kura_split_for_bed' });
    const stateBefore = await call('kura_get_scene_state', {});
    expect(stateBefore.objects[0].stats.dimensionsMm[0]).toBeCloseTo(300, 3);

    const applied = await call('kura_fit_to_bed', { objectIds: [box.id], alternative: 'scale', dryRun: false, ...bed });
    expect(applied).toMatchObject({ dryRun: false, applied: 'scale' });
    const after = (await call('kura_get_scene_state', {})).objects[0];
    // El resumen headless da medidas locales; la escala aplicada es el factor.
    expect(after.scale).toEqual([applied.factor, applied.factor, applied.factor]);
    expect(300 * applied.factor).toBeLessThanOrEqual(246 + 1e-6);
    expect(after.position[2]).toBeCloseTo(0, 6);

    const none = await raw('kura_fit_to_bed', { objectIds: [box.id], alternative: 'rotate', dryRun: false, ...bed });
    expect(none.error).toBe(true);
    // Mensaje con el nombre visible y el motivo; los identificadores, solo en los datos.
    expect(none.text).toContain('"Rotate without scaling" is not available. It already fits.');
    expect(none.text).toContain('"alternative":"rotate","reason":"alreadyFits"');
  });

  it('pedir «split»: el rechazo dice dónde se hace; si ya cabe, que no hace falta; con Dividir apagado, module-disabled', async () => {
    const bed = { bedWidthMm: 256, bedDepthMm: 256, bedHeightMm: 256, marginMm: 5 };
    const ask = async (width: number, modules?: string) => {
      const client = await connect(modules);
      const made = await client.callTool({ name: 'kura_create_primitive', arguments: { primitiveType: 'box', params: { width, height: 40, depth: 40 } } });
      const { id } = JSON.parse((made.content as Array<{ text: string }>)[0].text);
      const r = await client.callTool({ name: 'kura_fit_to_bed', arguments: { objectIds: [id], alternative: 'split', ...bed } });
      expect(r.isError).toBe(true);
      return (r.content as Array<{ text: string }>).map((c) => c.text);
    };
    const [message, data] = await ask(900);
    expect(message).toMatch(/^\[FIT_ALTERNATIVE_UNAVAILABLE\] Splitting is done with the ".+" tool\.$/);
    expect(JSON.parse(data).params).toEqual({ alternative: 'split', reason: 'useSplit' });
    expect((await ask(50))[0]).toBe('[FIT_ALTERNATIVE_UNAVAILABLE] "Split into pieces" is not available. It already fits.');
    expect((await ask(900, 'kura.split=off'))[0]).toMatch(/^\[module-disabled\]/);
  });
});
