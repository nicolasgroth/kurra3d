/**
 * @file mcp-server/src/__tests__/exportDamaged.test.ts
 * @description Un archivo dañado que entrega la app no reemplaza al que había: `kura_export_3mf` y `kura_export_stl` por
 * el puente real, con la exportación de una escena de verdad (varias piezas, una oculta y un negativo) alterada en el
 * camino. La misma sin alterar se escribe igual. STL y 3MF se escriben enteros o no se tocan, y sin temporales; y el
 * `.mtl` de un OBJ ajeno no se pisa aunque lo nombre al final del archivo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import type { CommandBusResponse } from '../../../src/store/commandBus';
import { useKuraStore } from '../../../src/store/useKuraStore';
import { assertObjPair } from '../exportContent.js';
import { threeMfContent } from '../threeMfContent.js';
import { XmlFormatError, walkXml } from '../xmlCheck.js';
import { MODES, openSide, type Side } from './liveParityTestUtils.js';

const { executeCommand } = useKuraStore.getState();
afterEach(() => useKuraStore.setState({ executeCommand }));

/** La app responde como siempre, con los bytes de la exportación pasados por `alter`. */
async function openAltered(alter: (bytes: Buffer) => Buffer): Promise<Side> {
  useKuraStore.setState({
    executeCommand: async (...args) => {
      const res = (await executeCommand(...args)) as CommandBusResponse;
      const result = res.result as { bytesBase64?: string } | undefined;
      if (!res.ok || !result?.bytesBase64) return res;
      return { ...res, result: { ...result, bytesBase64: alter(Buffer.from(result.bytesBase64, 'base64')).toString('base64') } };
    },
  });
  const side = await openSide('con la app');
  await side.box(20, { name: 'Tapa & "caja" <1>' });
  await side.box(10, { position: [40, 0, 5], color: '#22c55e' });
  const hidden = await side.box(10, { position: [80, 0, 5] });
  await side.call('kura_transform_object', { objectId: hidden, visible: false });
  await side.box(5, { position: [-40, 0, 5], role: 'negative', isHole: true });
  return side;
}

type Parts = Record<string, Uint8Array>;
const inParts = (change: (parts: Parts) => void) => (bytes: Buffer) => {
  const parts: Parts = unzipSync(bytes);
  change(parts);
  return Buffer.from(zipSync(parts));
};
const MODEL = '3D/3dmodel.model';
const inModel = (from: string | RegExp, to: string) => inParts((parts) => {
  const before = strFromU8(parts[MODEL]);
  const after = before.replace(from, to);
  if (after === before) throw new Error(`La prueba no alteró el modelo: ${from}`);
  parts[MODEL] = strToU8(after);
});
const without = (name: string) => inParts((parts) => void delete parts[name]);

/** El paquete declara que su modelo pesa `size` bytes descomprimido, en el directorio central y en la cabecera local. */
const declaring = (size: number) => (bytes: Buffer) => {
  const out = Buffer.from(bytes);
  for (const [signature, sizeAt, nameAt] of [['PK\u0001\u0002', 24, 46], ['PK\u0003\u0004', 22, 30]] as const) {
    for (let at = out.indexOf(signature, 0, 'latin1'); at >= 0; at = out.indexOf(signature, at + 4, 'latin1')) {
      if (out.toString('latin1', at + nameAt, at + nameAt + MODEL.length) === MODEL) out.writeUInt32LE(size, at + sizeAt);
    }
  }
  return out;
};

describe('un 3MF dañado que entrega la app no reemplaza al bueno', () => {
  it.each<[string, (bytes: Buffer) => Buffer, RegExp]>([
    ['una coordenada NaN', inModel(/<vertex x="[^"]+"/, '<vertex x="NaN"'), /coordinates that are not numbers/],
    ['una coordenada vacía', inModel(/<vertex x="[^"]+"/, '<vertex x=""'), /coordinates that are not numbers/],
    ['un vértice sin una coordenada', inModel(/<vertex x="[^"]+"/, '<vertex'), /coordinates that are not numbers/],
    ['un índice que no existe', inModel(/<triangle v1="\d+"/, '<triangle v1="999999"'), /vertices that do not exist/],
    ['un índice que no es un entero', inModel(/<triangle v1="\d+"/, '<triangle v1="-1"'), /triangles that cannot be read/],
    ['un ítem de un objeto que no existe', inModel(/<item objectid="\d+"/, '<item objectid="77"'), /objects that do not exist/],
    ['una colocación con NaN', inModel(/transform="\S+/, 'transform="NaN'), /placement cannot be read/],
    ['una colocación con números de menos', inModel(/transform="\S+ /, 'transform="'), /placement cannot be read/],
    ['una colocación que aplasta la pieza', inModel(/transform="1 0 0 0 1 0 0 0 1/, 'transform="1 0 0 0 1 0 0 0 0'), /flattened by their placement/],
    ['una unidad que no existe', inModel('unit="millimeter"', 'unit="foo"'), /unit of measure does not exist/],
    ['sin una de las piezas que se imprimen', inModel(/<item [^>]*\/>/, ''), /12 triangles out of 24/],
    ['una pieza sin triángulos', inModel(/<triangles>[\s\S]*?<\/triangles>/, '<triangles></triangles>'), /a part with no triangles/],
    ['un byte cambiado sin rehacer la suma', (bytes) => { const out = Buffer.from(bytes); out[Math.floor(bytes.length / 2)] ^= 1; return out; }, /its data is damaged/],
    ['un color de una lista que no existe', inModel(/ pid="1"/, ' pid="9"'), /colors or materials that do not exist/],
    ['todos los triángulos en un punto', inModel(/<triangle v1="\d+" v2="\d+" v3="\d+"/g, '<triangle v1="0" v2="0" v3="0"'), /none of its triangles has any area/],
    ['todos los vértices en el mismo sitio', inModel(/<vertex x="[^"]+" y="[^"]+" z="[^"]+"/g, '<vertex x="0" y="0" z="0"'), /none of its triangles has any area/],
    ['una etiqueta sin cerrar', inModel('</triangles>', ''), /3D model is damaged/],
    ['un atributo sin comilla', inModel('<triangles>', '<triangles a="1>'), /3D model is damaged/],
    ['un & suelto en un nombre', inModel('&amp;', '&'), /3D model is damaged/],
    ['texto después del modelo', inModel(/$/, 'x'), /3D model is damaged/],
    ['una entidad externa', inModel('<model ', '<!DOCTYPE model [<!ENTITY a SYSTEM "file:///c:/x">]><model '), /3D model is damaged/],
    ['sin <build>', inModel(/<build>[\s\S]*<\/build>/, ''), /no <build>/],
    ['con el <build> vacío', inModel(/<build>[\s\S]*<\/build>/, '<build />'), /<build> is empty/],
    ['sin _rels/.rels', without('_rels/.rels'), /no relationships \(_rels\/\.rels\)/],
    ['con relaciones que nombran otro archivo', inParts((p) => { p['_rels/.rels'] = strToU8(strFromU8(p['_rels/.rels']).replace('3dmodel.model', 'otro.model')); }), /name no 3D model/],
    ['sin [Content_Types].xml', without('[Content_Types].xml'), /no content types \(\[Content_Types\]\.xml\)/],
    ['con la configuración del laminador cortada', inParts((p) => { p['Metadata/model_settings.config'] = p['Metadata/model_settings.config'].slice(0, -12); }), /slicer settings .* damaged/],
    ['un modelo que pasa el tope descomprimido', declaring(0x48000000), /uncompressed it takes 115\d MiB, over the limit of 1024 MiB/],
    ['un modelo que pesa más de lo que declara', declaring(500), /not a complete ZIP package/],
  ])('%s', async (_what, alter, reason) => {
    const side = await openAltered(alter);
    await writeFile(join(side.exportDir, 'a.3mf'), 'PREVIO');
    const res = await side.call('kura_export_3mf', { outputPath: 'a.3mf' });
    expect(res.isError, res.text).toBe(true);
    expect(res.text).toMatch(reason);
    expect(res.text).toMatch(/not a valid 3MF file \(.+\); nothing was written/);
    expect(await readFile(join(side.exportDir, 'a.3mf'), 'utf8')).toBe('PREVIO');
    expect(await readdir(side.exportDir)).toEqual(['a.3mf']);
  });

  it('ningún bit cambiado entra con el modelo distinto', async () => {
    let packed = Buffer.alloc(0);
    const side = await openAltered((bytes) => (packed = Buffer.from(bytes)));
    await side.call('kura_export_3mf', { outputPath: 'a.3mf' });
    const model = Buffer.from(unzipSync(packed)[MODEL]);
    for (let at = 0; at < packed.length; at += 13) {
      const altered = Buffer.from(packed);
      altered[at] ^= 1 << at % 8;
      if ('problem' in threeMfContent(altered)) continue;
      expect(Buffer.from(unzipSync(altered)[MODEL]).equals(model), `byte ${at}`).toBe(true);
    }
  });

  it('el mismo 3MF sin alterar se escribe tal como lo entregó la app', async () => {
    let sent = Buffer.alloc(0);
    const side = await openAltered((bytes) => (sent = Buffer.from(bytes)));
    await writeFile(join(side.exportDir, 'a.3mf'), 'PREVIO');
    const res = await side.call('kura_export_3mf', { outputPath: 'a.3mf' });
    expect(res.isError, res.text).toBe(false);
    const written = await readFile(join(side.exportDir, 'a.3mf'));
    expect(written.equals(sent)).toBe(true);
    // Los cuatro objetos: dos impresos, el oculto y el negativo.
    expect(strFromU8(unzipSync(written)[MODEL]).match(/<object /g)).toHaveLength(4);
    expect(await readdir(side.exportDir)).toEqual(['a.3mf']);
  });
});

describe('STL', () => {
  /** Junta las tres esquinas de los triángulos desde `from`: quedan sin área. */
  const flattened = (from: number, corner: (first: Buffer) => Buffer) => (bytes: Buffer) => {
    const out = Buffer.from(bytes);
    for (let at = 84 + from * 50; at < out.length; at += 50) corner(out.subarray(at + 12, at + 48));
    return out;
  };
  const toPoint = (c: Buffer) => { c.copy(c, 12, 0, 12); c.copy(c, 24, 0, 12); return c; };
  const toLine = (c: Buffer) => { for (let i = 0; i < 3; i++) c.writeFloatLE((c.readFloatLE(i * 4) + c.readFloatLE(12 + i * 4)) / 2, 24 + i * 4); return c; };

  it.each([['un punto', toPoint], ['una línea', toLine]])('con todos sus triángulos en %s se rechaza, y con uno bueno pasa', async (_what, corner) => {
    for (const [from, valid] of [[0, false], [1, true]] as const) {
      const side = await openAltered(flattened(from, corner));
      await writeFile(join(side.exportDir, 'a.stl'), 'PREVIO');
      for (const binary of [true, false]) {
        const res = await side.call('kura_export_stl', { outputPath: 'a.stl', binary });
        expect(res.isError, res.text).toBe(!valid);
        if (valid) continue;
        expect(res.text).toMatch(/not a valid STL file \(none of its triangles has any area\); nothing was written/);
        expect(await readFile(join(side.exportDir, 'a.stl'), 'utf8')).toBe('PREVIO');
      }
    }
  });
});

describe.each(MODES)('escritura en disco, %s', (mode) => {
  it.each(['stl', '3mf'])('si el %s no se puede reemplazar, no quedan temporales', async (kind) => {
    const side = await openSide(mode);
    await side.box();
    const target = join(side.exportDir, `a.${kind}`);
    expect((await side.call(`kura_export_${kind}`, { outputPath: `a.${kind}` })).isError).toBe(false);
    expect(await readdir(side.exportDir)).toEqual([`a.${kind}`]);
    const good = await readFile(target);
    // Reemplazarlo deja solo el archivo nuevo, completo.
    expect((await side.call(`kura_export_${kind}`, { outputPath: `a.${kind}` })).isError).toBe(false);
    expect((await readFile(target)).equals(good)).toBe(true);
    expect(await readdir(side.exportDir)).toEqual([`a.${kind}`]);
  });

  it('un OBJ ajeno que nombra su .mtl pasados los 64 KB conserva sus colores', async () => {
    const side = await openSide(mode);
    await side.box();
    await writeFile(join(side.exportDir, 'ajeno.obj'), `${'v 0 0 0\n'.repeat(700_000)}mtllib pieza.mtl\nf 1 2 3\n`);
    await writeFile(join(side.exportDir, 'pieza.mtl'), 'ROJO');
    const res = await side.call('kura_export_obj', { outputPath: 'pieza.obj' });
    expect(res.isError, res.text).toBe(false);
    expect(await readFile(join(side.exportDir, 'pieza.mtl'), 'utf8')).toBe('ROJO');
    expect((await readdir(side.exportDir)).sort()).toEqual(['ajeno.obj', 'pieza-2.mtl', 'pieza.mtl', 'pieza.obj']);
  });
});

it('si el archivo nuevo no se puede poner en su lugar, queda lo que había y no sobra el temporal', async () => {
  const { replaceFile } = await import('../replaceFile.js');
  const side = await openSide('sin la app');
  // Una carpeta con ese nombre impide el reemplazo en cualquier sistema.
  await mkdir(join(side.exportDir, 'a.stl'));
  await expect(replaceFile(join(side.exportDir, 'a.stl'), Buffer.from('x'))).rejects.toThrow();
  expect(await readdir(side.exportDir)).toEqual(['a.stl']);
});

describe('XML bien formado', () => {
  it.each([
    '<?xml version="1.0"?>\n<a xmlns:p="u"><p:b c=\'"\' d="a>b" /><!-- < & --><![CDATA[ < & ]]>&#955; &lt;</a>\n',
    '\ufeff<a/>',
  ])('acepta %j', (xml) => expect(walkXml(Buffer.from(xml))).toBe('a'));

  it.each([
    '', 'texto', '<a>', '<a></b>', '<a/><b/>', '<a b="1" b="2"/>', '<a b=1/>', '<a b/>', '<a>&otra;</a>', '<a b="&otra;"/>', '<a b="<"/>', '<a', '<!-- <a/>',
    `${'<a>'.repeat(300)}${'</a>'.repeat(300)}`, `<a b="${'x'.repeat(70_000)}"/>`,
  ])('rechaza %j', (xml) => expect(() => walkXml(Buffer.from(xml))).toThrow(XmlFormatError));

  it('rechaza bytes que no son UTF-8', () => expect(() => walkXml(Buffer.from([60, 97, 62, 0xff, 60, 47, 97, 62]))).toThrow(XmlFormatError));
});

describe('un OBJ y su MTL se comprueban juntos', () => {
  const OBJ = 'mtllib a.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl rojo\nf 1 2 3\n';
  const MTL = 'newmtl rojo\nKd 1 0 0\nKa 0 0 0\n';
  const check = (obj: string, mtl: string) => () => assertObjPair(Buffer.from(obj), Buffer.from(mtl), 'a.mtl', 1);

  it('sin la app, un OBJ que saldría dañado no reemplaza al que había, ni a su MTL', async () => {
    const side = await openSide('sin la app');
    const id = await side.box();
    expect((await side.call('kura_export_obj', { outputPath: 'a.obj' })).isError).toBe(false);
    const files = async () => Promise.all((await readdir(side.exportDir)).sort().map(async (f) => [f, await readFile(join(side.exportDir, f), 'utf8')]));
    const before = await files();
    side.objects().find((o) => o.id === id)!.mesh.positions[4] = NaN;
    const res = await side.call('kura_export_obj', { outputPath: 'a.obj' });
    expect(res.isError, res.text).toBe(true);
    expect(res.text).toMatch(/nothing was written/);
    expect(await files()).toEqual(before);
  });

  it('el par completo pasa', () => expect(check(OBJ, MTL)).not.toThrow());
  it.each([
    ['un color que el MTL no define', OBJ.replace('usemtl rojo', 'usemtl azul'), MTL, /colors that its \.mtl does not define/],
    ['sin nombrar su MTL', OBJ.replace('mtllib a.mtl\n', ''), MTL, /does not name its \.mtl/],
    ['con otro MTL', OBJ.replace('a.mtl', 'b.mtl'), MTL, /does not name its \.mtl/],
    ['un color que no es un número', OBJ, MTL.replace('1 0 0', '1 NaN 0'), /without a readable color/],
    ['un material cortado', OBJ, `${MTL}newmtl azul\n`, /without a readable color/],
    ['una coordenada NaN', OBJ.replace('v 1 0 0', 'v NaN 0 0'), MTL, /not numbers/],
  ])('%s se rechaza', (_what, obj, mtl, reason) => expect(check(obj, mtl)).toThrow(reason));
});
