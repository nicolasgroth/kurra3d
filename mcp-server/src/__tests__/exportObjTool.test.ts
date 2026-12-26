/**
 * @file mcp-server/src/__tests__/exportObjTool.test.ts
 * @description `kura_export_obj`: escribe el OBJ y su MTL con el eje hacia arriba pedido (Z por defecto), rechaza un eje
 * inválido sin escribir nada, confina también el MTL, pide `plateId` con dos placas y, con la app conectada (puente
 * simulado), manda el eje y el nombre del MTL y reenvía las cifras de la app. En los dos modos el MTL no pisa el de otro
 * OBJ (tampoco con dos exportaciones a la vez) y se guardan los dos archivos o ninguno, también si el OBJ no se puede
 * reemplazar. Una respuesta de la app sin contenido, o con algo que no es de ese formato, es un error en STL, 3MF y OBJ,
 * y no deja archivos ni toca el que había.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { WebSocket } from 'ws';
import { createKuraMcpServer } from '../index.js';
import { freeMaterialFileName, reserveMaterialFileName, writeObjPair } from '../objFiles.js';
import type { KuraCommandRequest } from '../types.js';
import { objMaterialBase } from '../../../src/utils/exportNaming';
import { threeMf, threeMfModel } from './threeMfTestUtils.js';

const TOKEN = 'kura-test-token-0123456789abcdef';
/** Lo mínimo que se acepta como OBJ y como MTL. */
/** Un triángulo rojo que nombra su `.mtl`, como los escribe la app. */
const objOf = (mtlFileName: string) => `mtllib ${mtlFileName}\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl rojo\nf 1 2 3\n`;
const OBJ = objOf('a.mtl');
const MTL = 'newmtl rojo\nKd 1 0 0\n';
let dir: string;
let client: Client;
let session: ReturnType<typeof createKuraMcpServer>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'kura-obj-tool-'));
  session = createKuraMcpServer({ bridgePort: 0, authToken: TOKEN, exportDir: dir });
  client = new Client({ name: 'kura-obj-tool', version: '1.0.0' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([session.server.connect(st), client.connect(ct)]);
});
afterEach(async () => {
  await client.close();
  await session.server.close();
  await session.bridge.close();
  await rm(dir, { recursive: true, force: true });
});

async function call(name: string, args: Record<string, unknown>) {
  const res = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ text: string }> };
  return { isError: Boolean(res.isError), text: res.content[0].text };
}
const ok = async (name: string, args: Record<string, unknown>) => {
  const res = await call(name, args);
  expect(res.isError, res.text).toBe(false);
  return JSON.parse(res.text);
};
/** Caja de 10 (X) × 20 (fondo) × 30 (altura). */
const addSlab = () => ok('kura_create_primitive', { primitiveType: 'box', params: { width: 10, depth: 20, height: 30 }, color: '#ff8000' });
const sizeOf = (text: string) => {
  const rows = text.split('\n').filter((l) => l.startsWith('v ')).map((l) => l.slice(2).split(' ').map(Number));
  return [0, 1, 2].map((k) => Math.max(...rows.map((r) => r[k])) - Math.min(...rows.map((r) => r[k])));
};

/** Cada OBJ nombra su propio MTL, distinto del de los demás, y ese archivo existe. */
async function expectOwnMaterials(results: Array<{ path: string; mtlPath: string }>) {
  expect(new Set(results.map((r) => r.mtlPath.toLowerCase())).size).toBe(results.length);
  for (const { path, mtlPath } of results) {
    expect(await readFile(path, 'utf8')).toContain(`mtllib ${basename(mtlPath)}`);
    expect((await readFile(mtlPath, 'utf8')).length).toBeGreaterThan(0);
  }
}

describe('kura_export_obj sin la app', () => {
  it('Z por defecto e Y si se pide: cabecera, medidas, MTL al lado e informe', async () => {
    await addSlab();
    const z = await ok('kura_export_obj', { outputPath: 'sub/mi losa.obj' });
    expect(z).toMatchObject({ mode: 'headless', format: 'obj', upAxis: 'z', objectCount: 1, triangles: 12, colorCount: 1 });
    const zText = await readFile(z.path, 'utf8');
    expect(zText.split('\n')[0]).toMatch(/Z-up\)$/);
    expect(sizeOf(zText)).toEqual([10, 20, 30]);
    expect((await readdir(join(dir, 'sub'))).sort()).toEqual(['mi losa.obj', 'mi_losa.mtl']);
    expect(zText).toContain('\nmtllib mi_losa.mtl\n');
    expect(await readFile(z.mtlPath, 'utf8')).toContain('newmtl kura_ff8000');

    const y = await ok('kura_export_obj', { outputPath: 'y.obj', upAxis: 'y' });
    const yText = await readFile(y.path, 'utf8');
    expect(y.upAxis).toBe('y');
    expect(yText.split('\n')[0]).toMatch(/Y-up\)$/);
    expect(sizeOf(yText)).toEqual([10, 30, 20]);
  });

  it('un eje inválido, otra extensión o una ruta fuera de la carpeta: error y nada escrito', async () => {
    await addSlab();
    const bad = await call('kura_export_obj', { outputPath: 'a.obj', upAxis: 'x' });
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain('upAxis');
    expect((await call('kura_export_obj', { outputPath: 'a.stl' })).isError).toBe(true);
    expect((await call('kura_export_obj', { outputPath: '../a.obj' })).isError).toBe(true);
    expect(await readdir(dir)).toEqual([]);
  });

  it('si el destino del MTL no es un archivo, no se escribe ninguno de los dos', async () => {
    await addSlab();
    await mkdir(join(dir, 'a.mtl'));
    expect((await call('kura_export_obj', { outputPath: 'a.obj' })).isError).toBe(true);
    expect(await readdir(dir)).toEqual(['a.mtl']);
  });

  it('dos OBJ cuyo nombre saneado coincide no comparten el MTL, y volver a exportarlos conserva el de cada uno', async () => {
    await addSlab();
    const first = await ok('kura_export_obj', { outputPath: 'mi losa.obj' });
    const second = await ok('kura_export_obj', { outputPath: 'mi_losa.obj' });
    expect((await readdir(dir)).sort()).toEqual(['mi losa.obj', 'mi_losa-2.mtl', 'mi_losa.mtl', 'mi_losa.obj']);
    expect(await readFile(second.path, 'utf8')).toContain('\nmtllib mi_losa-2.mtl\n');
    expect((await ok('kura_export_obj', { outputPath: 'mi losa.obj' })).mtlPath).toBe(first.mtlPath);
    expect((await ok('kura_export_obj', { outputPath: 'mi_losa.obj' })).mtlPath).toBe(second.mtlPath);
  });

  it.each(['./cuna.mtl', 'otro.mtl cuna.mtl', '"cuna.mtl"', '.\\Cuna.mtl'])('no pisa el MTL de un vecino que lo nombra así: mtllib %s', async (named) => {
    await addSlab();
    await writeFile(join(dir, 'vecino.obj'), `mtllib ${named}\n`);
    await writeFile(join(dir, 'cuna.mtl'), 'ROJO');
    expect((await ok('kura_export_obj', { outputPath: 'cuna.obj' })).mtlPath).toMatch(/cuna-2\.mtl$/);
    expect(await readFile(join(dir, 'cuna.mtl'), 'utf8')).toBe('ROJO');
  });

  it('dos a la vez con nombres que se sanean igual no comparten el MTL; repetirlas conserva el de cada uno', async () => {
    await addSlab();
    const paths = ['mi losa.obj', 'mi_losa.obj', 'mi-losa.obj'];
    const run = () => Promise.all(paths.map((outputPath) => ok('kura_export_obj', { outputPath })));
    const first = await run();
    await expectOwnMaterials(first);
    expect((await run()).map((r) => r.mtlPath)).toEqual(first.map((r) => r.mtlPath));
  });

  it('el nombre apartado se suelta al terminar, también si la exportación falla', async () => {
    const target = join(dir, 'a b.obj');
    const one = await reserveMaterialFileName(target);
    const two = await reserveMaterialFileName(join(dir, 'a_b.obj'));
    expect([one.fileName, two.fileName]).toEqual(['a_b.mtl', 'a_b-2.mtl']);
    one.release();
    two.release();
    // Sin escena no hay nada que exportar: falla y el nombre vuelve a estar libre.
    expect((await call('kura_export_obj', { outputPath: 'a b.obj' })).isError).toBe(true);
    const again = await reserveMaterialFileName(join(dir, 'a_b.obj'));
    expect(again.fileName).toBe('a_b.mtl');
    again.release();
  });

  it('un nombre con otra extensión en medio y un vecino con un `mtllib` enorme no estorban', async () => {
    await addSlab();
    // Una línea así congelaba la búsqueda del nombre libre durante segundos.
    await writeFile(join(dir, 'raro.obj'), `mtllib a${' '.repeat(60_000)}b\n`);
    const res = await ok('kura_export_obj', { outputPath: 'pieza.stl.obj' });
    expect(res.mtlPath).toMatch(/[\\/]pieza\.mtl$/);
    expect(await readFile(res.path, 'utf8')).toContain('\nmtllib pieza.mtl\n');
  });

  it('con piezas en dos placas pide plateId y nombra el formato', async () => {
    await addSlab();
    await ok('kura_create_plate', {});
    await addSlab();
    const { plates } = await ok('kura_list_plates', {});
    const all = await call('kura_export_obj', { outputPath: 'a.obj' });
    expect(all.isError).toBe(true);
    expect(all.text).toContain('OBJ');
    expect(await ok('kura_export_obj', { outputPath: 'a.obj', plateId: plates[1].id })).toMatchObject({ plateCount: 1, objectCount: 1 });
  });

  it('kura_export_stl y kura_export_3mf no tienen upAxis: lo rechazan y no escriben nada', async () => {
    await addSlab();
    for (const kind of ['stl', '3mf']) {
      const res = await call(`kura_export_${kind}`, { outputPath: `a.${kind}`, upAxis: 'y' });
      expect(res.isError).toBe(true);
      expect(res.text).toContain('upAxis');
      await expect(readFile(join(dir, `a.${kind}`))).rejects.toThrow();
    }
  });
});

describe('kura_export_obj con la app conectada', () => {
  async function connect(reply: (req: KuraCommandRequest) => Record<string, unknown>) {
    const received: KuraCommandRequest[] = [];
    expect(await session.bridge.start()).toBe(true);
    const ws = new WebSocket(`ws://127.0.0.1:${session.bridge.getPort()}/?token=${TOKEN}`, { headers: { origin: 'http://localhost:5173' } });
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    ws.on('message', (raw) => {
      const req = JSON.parse(raw.toString('utf8')) as KuraCommandRequest;
      if ('type' in req) return;
      received.push(req);
      ws.send(JSON.stringify({ id: req.id, ok: true, result: reply(req) }));
    });
    return received;
  }
  const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

  it('manda el eje y el nombre, y escribe el OBJ y el MTL que entrega la app', async () => {
    const received = await connect(() => ({ format: 'obj', bytesBase64: b64(objOf('mi_losa.mtl')), mtlBase64: b64(MTL), mtlFileName: 'mi_losa.mtl' }));
    const res = await ok('kura_export_obj', { outputPath: 'mi losa.obj', upAxis: 'y' });
    expect(res).toMatchObject({ mode: 'live-bridge', mtlPath: expect.stringMatching(/mi_losa\.mtl$/) });
    expect(received[0]).toMatchObject({ command: 'export_obj', params: { upAxis: 'y', fileName: 'mi_losa', returnBytes: true } });
    expect(await readFile(res.path, 'utf8')).toBe(objOf('mi_losa.mtl'));
    expect(await readFile(res.mtlPath, 'utf8')).toBe(MTL);
  });

  it('reenvía las cifras de la app, incluidas las piezas sin placa que quedaron fuera', async () => {
    await connect(() => ({
      format: 'obj', bytesBase64: b64(OBJ), mtlBase64: b64(MTL), mtlFileName: 'a.mtl', upAxis: 'y', triangleCount: 1, plateCount: 1, skippedUnplaced: 3,
    }));
    expect(await ok('kura_export_obj', { outputPath: 'a.obj', upAxis: 'y' })).toMatchObject({ upAxis: 'y', triangles: 1, plateCount: 1, skippedUnplaced: 3 });
  });

  it('si otro OBJ ya usa el MTL, pide a la app el nombre libre', async () => {
    await writeFile(join(dir, 'mi losa.obj'), '# x\nmtllib mi_losa.mtl\n');
    await writeFile(join(dir, 'mi_losa.mtl'), 'ROJO');
    const received = await connect((req) => ({ format: 'obj', bytesBase64: b64(objOf(`${req.params?.fileName}.mtl`)), mtlBase64: b64(MTL), mtlFileName: `${req.params?.fileName}.mtl` }));
    await ok('kura_export_obj', { outputPath: 'mi_losa.obj' });
    expect(received[0].params).toMatchObject({ fileName: 'mi_losa-2' });
    expect(await readFile(join(dir, 'mi_losa.mtl'), 'utf8')).toBe('ROJO');
  });

  it.each(['pieza.stl.obj', 'a.obj.obj', `${'p'.repeat(119)}_x.obj`])('el nombre del MTL es el mismo en el servidor y en la app: %s', async (outputPath) => {
    // La app vuelve a sanear el nombre que recibe (`export_obj` en `exportCommands.ts`).
    await connect((req) => {
      const mtlFileName = `${objMaterialBase(String(req.params?.fileName))}.mtl`;
      return { format: 'obj', bytesBase64: b64(objOf(mtlFileName)), mtlBase64: b64(MTL), mtlFileName };
    });
    const res = await ok('kura_export_obj', { outputPath });
    expect(await readFile(res.mtlPath, 'utf8')).toBe(MTL);
  });

  it.each([
    ['kura_export_stl', 'a.stl'], ['kura_export_stl', 'texto.stl'], ['kura_export_3mf', 'a.3mf'], ['kura_export_obj', 'a.obj'],
  ])('%s sin contenido en la respuesta: error con el motivo, sin archivo nuevo ni tocar el que había', async (tool, outputPath) => {
    let result: Record<string, unknown> = {};
    await connect(() => result);
    const args = { outputPath, ...(outputPath === 'texto.stl' ? { binary: false } : {}) };
    for (result of [{}, { format: 'x', triangleCount: 12 }, { bytesBase64: '' }, { text: '' }, { bytesBase64: '', mtlBase64: b64(MTL), mtlFileName: 'a.mtl' }]) {
      const res = await call(tool, args);
      expect(res.isError, JSON.stringify(result)).toBe(true);
      expect(res.text).toMatch(/without the contents.*nothing was written/);
      expect(await readdir(dir)).toEqual([]);
    }
    await writeFile(join(dir, outputPath), 'PREVIO');
    result = {};
    expect((await call(tool, args)).isError).toBe(true);
    expect(await readFile(join(dir, outputPath), 'utf8')).toBe('PREVIO');
    expect(await readdir(dir)).toEqual([outputPath]);
  });

  it.each([
    ['kura_export_stl', 'a.stl'], ['kura_export_3mf', 'a.3mf'], ['kura_export_obj', 'a.obj'],
  ])('%s con algo que no es un archivo de ese formato: error con el motivo y el archivo anterior intacto', async (tool, outputPath) => {
    let bytes = Buffer.alloc(0);
    let materials = MTL;
    await connect(() => ({ bytesBase64: bytes.toString('base64'), mtlBase64: b64(materials), mtlFileName: 'a.mtl' }));
    await writeFile(join(dir, outputPath), 'PREVIO');
    const cutStl = Buffer.alloc(84 + 50);
    cutStl.writeUInt32LE(2, 80);
    const wrong = [
      Buffer.from('   \n '), Buffer.from('<html>v f solid</html>'), Buffer.alloc(84), cutStl, Buffer.from('solid x\nendsolid x'),
      Buffer.from('v 0 0 0\n'), Buffer.from('PK\u0003\u0004'), Buffer.from(zipSync({ 'otro.txt': strToU8('x') })),
      Buffer.from('v 0 0 0\nv 0 0 0\nv 0 0 0\nf 1 2 3\n'),
    ];
    for (bytes of wrong) {
      const res = await call(tool, { outputPath });
      expect(res.isError, bytes.toString('latin1').slice(0, 20)).toBe(true);
      expect(res.text).toMatch(/not a valid (STL|3MF|OBJ) file \(.+\); nothing was written/);
    }
    if (tool === 'kura_export_obj') {
      bytes = Buffer.from(OBJ);
      materials = '  ';
      expect((await call(tool, { outputPath })).text).toMatch(/not a valid MTL file/);
    }
    expect(await readFile(join(dir, outputPath), 'utf8')).toBe('PREVIO');
    expect(await readdir(dir)).toEqual([outputPath]);
  });

  it('un archivo cortado o dañado no reemplaza al bueno, en los tres formatos', async () => {
    let reply: Record<string, unknown> = {};
    await connect(() => reply);
    const model = (body: string) => threeMf({ '3D/3dmodel.model': body });
    const mesh = threeMfModel(1);
    const big = model(threeMfModel(4000));
    const hollowed = Buffer.from(big);
    hollowed.fill(0, 80, Math.floor(big.length / 2));
    const nanStl = Buffer.alloc(84 + 50);
    nanStl.writeUInt32LE(1, 80);
    nanStl.writeFloatLE(Number.NaN, 84 + 12);
    const facet = 'facet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\n';
    const damaged: Array<['stl' | '3mf' | 'obj', Buffer, RegExp, number?]> = [
      ['obj', Buffer.from(OBJ), /1 triangles out of 2/, 2],
      ['obj', Buffer.from('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 9\n'), /vertices that do not exist/],
      ['obj', Buffer.from('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2\n'), /faces that cannot be read/],
      ['obj', Buffer.from('v 0 nan 0\nf 1 1 1\n'), /not numbers/],
      ['3mf', hollowed, /ZIP package|damaged|triangles|numbers/, 4000],
      ['3mf', model('<html>no</html>'), /damaged/],
      ['3mf', model('<model><build /></model>'), /no triangles/],
      ['3mf', model(mesh), /1 triangles out of 12/, 12],
      ['stl', nanStl, /not numbers/],
      ['stl', Buffer.from('solid a\nfacet normal 0 0 1\nendsolid a'), /cut short/],
      ['stl', Buffer.from(`solid a\n${facet}`), /cut short/],
      ['stl', Buffer.from(`solid a\n${facet}endsolid a`), /1 triangles out of 2/, 2],
    ];
    for (const kind of ['stl', '3mf', 'obj']) await writeFile(join(dir, `a.${kind}`), 'PREVIO');
    for (const [kind, bytes, reason, triangleCount] of damaged) {
      reply = { bytesBase64: bytes.toString('base64'), mtlBase64: b64(MTL), mtlFileName: 'a.mtl', triangleCount };
      const res = await call(`kura_export_${kind}`, { outputPath: `a.${kind}` });
      expect(res.isError, String(reason)).toBe(true);
      expect(res.text).toMatch(reason);
      expect(await readFile(join(dir, `a.${kind}`), 'utf8')).toBe('PREVIO');
    }
    expect((await readdir(dir)).sort()).toEqual(['a.3mf', 'a.obj', 'a.stl']);
    reply = { bytesBase64: model(mesh).toString('base64'), triangleCount: 1 };
    await ok('kura_export_3mf', { outputPath: 'b.3mf' });
  });

  it('lo que exporta la app de verdad pasa la comprobación en los tres formatos', async () => {
    // Los mismos codificadores que usa la app, escritos sin ella.
    await addSlab();
    const files = { stl: 'x.stl', '3mf': 'x.3mf', obj: 'x.obj' };
    for (const [kind, outputPath] of Object.entries(files)) await ok(`kura_export_${kind}`, { outputPath });
    const read = async (name: string) => (await readFile(join(dir, name))).toString('base64');
    const bytes = { stl: await read(files.stl), '3mf': await read(files['3mf']), obj: await read(files.obj) };
    const mtlBase64 = await read('x.mtl');
    await connect((req) => ({ bytesBase64: bytes[req.command.replace('export_', '') as keyof typeof bytes], mtlBase64, mtlFileName: 'x.mtl' }));
    await rm(join(dir, 'x.obj'));
    for (const kind of ['stl', '3mf', 'obj'] as const) {
      const res = await ok(`kura_export_${kind}`, { outputPath: kind === 'obj' ? 'x.obj' : `y.${kind}` });
      expect(res.mode).toBe('live-bridge');
      expect(await read(kind === 'obj' ? 'x.obj' : `y.${kind}`)).toBe(bytes[kind]);
    }
    expect((await ok('kura_export_stl', { outputPath: 'texto.stl', binary: false })).mode).toBe('live-bridge');
  });

  it('dos a la vez con nombres que se sanean igual: cada OBJ con su MTL', async () => {
    const received = await connect((req) => ({
      format: 'obj', bytesBase64: b64(objOf(`${req.params?.fileName}.mtl`)), mtlBase64: b64(`# ${req.params?.fileName}\n${MTL}`), mtlFileName: `${req.params?.fileName}.mtl`,
    }));
    const both = await Promise.all(['mi losa.obj', 'mi_losa.obj'].map((outputPath) => ok('kura_export_obj', { outputPath })));
    expect(new Set(received.map((r) => r.params?.fileName))).toEqual(new Set(['mi_losa', 'mi_losa-2']));
    await expectOwnMaterials(both);
  });

  it('si la app no entrega los materiales que el OBJ nombra, no escribe nada', async () => {
    await connect(() => ({ format: 'obj', bytesBase64: b64(OBJ), mtlBase64: b64(MTL), mtlFileName: 'otro.mtl' }));
    expect((await call('kura_export_obj', { outputPath: 'a.obj' })).isError).toBe(true);
    expect(await readdir(dir)).toEqual([]);
  });
});

describe('escritura del par OBJ + MTL', () => {
  const paths = () => ({ obj: join(dir, 'a.obj'), mtl: join(dir, 'a.mtl') });

  it('si el OBJ no se puede reemplazar, el MTL queda como estaba y no sobran temporales', async () => {
    await writeFile(paths().mtl, 'VIEJO');
    // Una carpeta con el nombre del OBJ impide reemplazarlo en cualquier sistema.
    await mkdir(paths().obj);
    await expect(writeObjPair(paths(), Buffer.from('OBJ'), Buffer.from('NUEVO'))).rejects.toThrow();
    expect(await readFile(paths().mtl, 'utf8')).toBe('VIEJO');
    expect((await readdir(dir)).sort()).toEqual(['a.mtl', 'a.obj']);

    await rm(paths().mtl);
    await expect(writeObjPair(paths(), Buffer.from('OBJ'), Buffer.from('NUEVO'))).rejects.toThrow();
    expect(await readdir(dir)).toEqual(['a.obj']);
  });

  it('un OBJ de solo lectura: o se reemplazan los dos o no cambia ninguno', async () => {
    await writeObjPair(paths(), Buffer.from('OBJ1'), Buffer.from('MTL1'));
    await chmod(paths().obj, 0o444);
    const replaced = await writeObjPair(paths(), Buffer.from('OBJ2'), Buffer.from('MTL2')).then(() => '2', () => '1');
    await chmod(paths().obj, 0o644);
    expect([await readFile(paths().obj, 'utf8'), await readFile(paths().mtl, 'utf8')]).toEqual([`OBJ${replaced}`, `MTL${replaced}`]);
  });

  it('un nombre de archivo casi al máximo del sistema también se escribe', async () => {
    const obj = join(dir, `${'p'.repeat(230)}.obj`);
    await writeObjPair({ obj, mtl: paths().mtl }, Buffer.from('OBJ'), Buffer.from('MTL'));
    expect(await readFile(obj, 'utf8')).toBe('OBJ');
  });

  it('con nombres largos el sufijo del MTL libre sobrevive al saneado de la app', async () => {
    const long = 'p'.repeat(130);
    await writeFile(join(dir, `${long}1.obj`), `mtllib ${'p'.repeat(120)}.mtl\n`);
    const free = await freeMaterialFileName(join(dir, `${long}2.obj`));
    expect(free).toBe(`${'p'.repeat(110)}-2.mtl`);
    expect(`${objMaterialBase(free)}.mtl`).toBe(free);
  });
});
