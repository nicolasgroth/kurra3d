/**
 * @file mcp-server/src/__tests__/liveExportStlAscii.test.ts
 * @description `kura_export_stl` con la app conectada (puente simulado): `objectIds` llega por el puente, a la app se le
 * pide siempre el STL binario (el texto ocupa unas 5 veces más y pasaría el tope de mensaje del puente con modelos
 * grandes) y, con `binary: false`, el servidor lo transcribe a texto: el archivo es idéntico al que escribe el MCP sin
 * la app con los mismos objetos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createKuraMcpServer } from '../index.js';
import type { KuraCommandRequest, KuraCommandResponse } from '../types.js';

const TOKEN = 'kura-test-token-0123456789abcdef';
const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanup.length > 0) await cleanup.pop()!();
});

const json = (res: unknown) => JSON.parse(((res as { content: Array<{ text: string }> }).content[0]).text);

describe('kura_export_stl con la app conectada', () => {
  it('pide el binario a la app y escribe el texto en el servidor, igual que sin la app', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'kura-live-ascii-'));
    const { server, bridge } = createKuraMcpServer({ bridgePort: 0, authToken: TOKEN, exportDir: dir });
    const client = new Client({ name: 'kura-live-ascii', version: '1.0.0' });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(st), client.connect(ct)]);
    let ws: WebSocket | null = null;
    cleanup.push(async () => {
      ws?.close();
      await client.close();
      await server.close();
      await bridge.close();
      await rm(dir, { recursive: true, force: true });
    });

    // Sin la app: tres piezas, se exportan dos en binario y en texto.
    const ids: string[] = [];
    for (const [i, width] of [10, 20, 30].entries()) {
      const res = await client.callTool({
        name: 'kura_create_primitive',
        arguments: { primitiveType: 'box', params: { width, height: width, depth: width }, position: [i * 50, 0, 0] },
      });
      ids.push(json(res).id);
    }
    const wanted = [ids[0], ids[2]];
    const binHeadless = json(await client.callTool({ name: 'kura_export_stl', arguments: { outputPath: 'sin-app.stl', objectIds: wanted } }));
    const txtHeadless = json(await client.callTool({ name: 'kura_export_stl', arguments: { outputPath: 'sin-app-texto.stl', objectIds: wanted, binary: false } }));
    expect(txtHeadless.format).toBe('stl-ascii');
    const binaryBytes = await readFile(binHeadless.path);

    // Con la app: el puente simulado responde con el STL binario de esas mismas dos piezas.
    expect(await bridge.start()).toBe(true);
    ws = new WebSocket(`ws://127.0.0.1:${bridge.getPort()}/?token=${TOKEN}`, { headers: { origin: 'http://localhost:5173' } });
    await new Promise<void>((resolve, reject) => {
      ws!.once('open', () => resolve());
      ws!.once('error', reject);
    });
    const received: KuraCommandRequest[] = [];
    ws.on('message', (raw) => {
      const req = JSON.parse(raw.toString('utf8')) as KuraCommandRequest;
      if ('type' in req) return;
      received.push(req);
      const resp: KuraCommandResponse = { id: req.id, ok: true, result: { format: 'stl', bytesBase64: binaryBytes.toString('base64') } };
      ws!.send(JSON.stringify(resp));
    });

    const live = json(await client.callTool({ name: 'kura_export_stl', arguments: { outputPath: 'con-app-texto.stl', objectIds: wanted, binary: false } }));
    expect(live.mode).toBe('live-bridge');
    expect(received).toHaveLength(1);
    expect(received[0].command).toBe('export_stl');
    expect(received[0].params.objectIds).toEqual(wanted);
    expect(received[0].params.binary).toBe(true);
    expect(received[0].params.returnBytes).toBe(true);
    const liveText = await readFile(join(dir, 'con-app-texto.stl'), 'utf8');
    expect(liveText.startsWith('solid ')).toBe(true);
    expect(liveText).toBe(await readFile(txtHeadless.path, 'utf8'));

    // En binario, el archivo es el binario tal cual.
    const liveBin = json(await client.callTool({ name: 'kura_export_stl', arguments: { outputPath: 'con-app.stl', objectIds: wanted } }));
    expect(liveBin.mode).toBe('live-bridge');
    expect(received[1].params.binary).toBe(true);
    expect(Buffer.compare(await readFile(join(dir, 'con-app.stl')), binaryBytes)).toBe(0);
  });
});
