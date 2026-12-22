/**
 * @file e2e/qa26-importar-exportar.spec.ts
 * @description QA26 (lote 7, interfaz Clásica) de Importar y exportar: importar OBJ y PLY (quads, índices negativos,
 * CRLF, ASCII/binario, colores, archivos malos) por diálogo y arrastre; exportar OBJ/PLY/GLB con una pieza movida,
 * girada y escalada, leyendo los bytes con lectores propios (caja, volumen con signo, colores, ejes); exportar selección,
 * grupos y reimportar. Los defectos confirmados que siguen abiertos quedan como `test.fail`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, test, type Page } from '@playwright/test';
import {
  abrirWeb, crearPrimitiva, importarArchivos, leerObj, leerPlyBin, medidasEscena, medirMalla, nObjetos, objCuboQuads, pasosAtras, plyCubo, soltarArchivo,
} from './qa26-helpers';

const aprox = (a: number, b: number, tol = 0.02) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(tol);

test.describe('importar OBJ y PLY', () => {
  test('OBJ con quads, índices negativos y CRLF: caja 20, volumen 8000, 12 triángulos, cerrada', async ({ page }) => {
    const errs = await abrirWeb(page);
    await importarArchivos(page, [
      { name: 'quads.obj', buffer: Buffer.from(objCuboQuads(20, [0, 10, 0], { crlf: true })) },
    ]);
    await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(1);
    const [m] = await medidasEscena(page);
    expect(m.tris).toBe(12);
    aprox(m.vol, 8000, 1);
    aprox(m.max[0] - m.min[0], 20);
    aprox(m.max[1] - m.min[1], 20);
    expect(m.cerrada).toBe(true);
    // negativos
    await importarArchivos(page, [{ name: 'neg.obj', buffer: Buffer.from(objCuboQuads(10, [50, 5, 0], { negativos: true })) }]);
    await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(2);
    const ms = await medidasEscena(page);
    const n = ms.find((x) => x.nombre.includes('cubo') && x.id !== m.id)!;
    aprox(n.vol, 1000, 1);
    console.log('MEDIDAS', JSON.stringify(ms));
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('PLY: ASCII, binario LE y BE, con color por vértice, por cara y con quads, miden igual', async ({ page }) => {
    const errs = await abrirWeb(page);
    const casos: Array<[string, Buffer]> = [
      ['a_ascii_tri.ply', plyCubo(20, [0, 0, 10], 'ascii', 'ninguno', false)],
      ['b_ascii_quad_cara.ply', plyCubo(20, [0, 0, 10], 'ascii', 'cara', true)],
      ['c_le_vertice.ply', plyCubo(20, [0, 0, 10], 'le', 'vertice', false)],
      ['d_be_cara_quad.ply', plyCubo(20, [0, 0, 10], 'be', 'cara', true)],
      ['e_be_vertice_quad.ply', plyCubo(20, [0, 0, 10], 'be', 'vertice', true)],
    ];
    await importarArchivos(page, casos.map(([name, buffer]) => ({ name, buffer })));
    await expect.poll(() => nObjetos(page), { timeout: 60_000 }).toBe(5);
    const ms = await medidasEscena(page);
    console.log('PLY', JSON.stringify(ms.map((m) => ({ n: m.nombre, tris: m.tris, vol: Math.round(m.vol), dy: m.max[1] - m.min[1], dz: m.max[2] - m.min[2], cerr: m.cerrada, col: m.color, cols: m.colores }))));
    for (const m of ms) {
      aprox(m.vol, 8000, 1);
      aprox(m.max[1] - m.min[1], 20);
      expect(m.cerrada, m.nombre).toBe(true);
    }
    const por = (n: string) => ms.find((m) => m.nombre.startsWith(n))!;
    expect(por('b_').colores.length, 'color por cara conservado').toBeGreaterThanOrEqual(2);
    expect(por('d_').colores.length, 'color por cara BE').toBeGreaterThanOrEqual(2);
    expect(por('c_').colores.length, 'color por vértice LE').toBeGreaterThanOrEqual(2);
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('OBJ con varios objetos o/g, usemtl con y sin MTL, polígono hexagonal y un Deshacer quita el lote', async ({ page }) => {
    const errs = await abrirWeb(page);
    // dos objetos `o` en un archivo
    const v = (cx: number) => Array.from({ length: 8 }, (_, i) => `v ${cx + ((i & 1) - 0.5) * 10} ${(((i >> 1) & 1)) * 10} ${(((i >> 2) & 1) - 0.5) * 10}`);
    const caras = (b: number) => ['[1,3,7,5]', '[0,4,6,2]', '[2,6,7,3]', '[0,1,5,4]', '[4,5,7,6]', '[0,2,3,1]'].map((c) => 'f ' + (JSON.parse(c) as number[]).map((k) => k + 1 + b).join(' '));
    const dos = ['o A', ...v(0), ...caras(0), 'o B', ...v(40), ...caras(8)].join('\n');
    // un hexágono extruido (polígonos de 6 lados), lado 10, alto 12: volumen 3√3/2·100·12
    const hex: string[] = [];
    for (let i = 0; i < 6; i++) hex.push(`v ${10 * Math.cos((i * Math.PI) / 3)} 0 ${-10 * Math.sin((i * Math.PI) / 3)}`);
    for (let i = 0; i < 6; i++) hex.push(`v ${10 * Math.cos((i * Math.PI) / 3)} 12 ${-10 * Math.sin((i * Math.PI) / 3)}`);
    const hexF = ['f 6 5 4 3 2 1', 'f 7 8 9 10 11 12'];
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; hexF.push(`f ${i + 1} ${j + 1} ${j + 7} ${i + 7}`); }
    const hexObj = ['o hexagono', ...hex, ...hexF].join('\n');
    // usemtl con MTL junto y usemtl sin MTL
    const mtl = 'newmtl rojo\nKd 1 0 0\nnewmtl azul\nKd 0 0 1\n';
    const conMtl = objCuboQuads(10, [0, 5, 0], { mtl: 'color.mtl', usemtl: ['rojo', '', '', '', 'azul', ''], nombre: 'conmtl' });
    const sinMtl = objCuboQuads(10, [0, 5, 0], { mtl: 'falta.mtl', usemtl: ['rojo', '', '', '', 'azul', ''], nombre: 'sinmtl' });
    const antes = await pasosAtras(page);
    await importarArchivos(page, [
      { name: 'dos.obj', buffer: Buffer.from(dos) },
      { name: 'hex.obj', buffer: Buffer.from(hexObj) },
      { name: 'conmtl.obj', buffer: Buffer.from(conMtl) },
      { name: 'color.mtl', buffer: Buffer.from(mtl) },
      { name: 'sinmtl.obj', buffer: Buffer.from(sinMtl) },
      { name: 'cubo.ply', buffer: plyCubo(10, [0, 0, 5], 'le', 'ninguno', true) },
    ]);
    await expect.poll(() => nObjetos(page), { timeout: 60_000 }).toBeGreaterThanOrEqual(5);
    await page.waitForTimeout(1500);
    const ms = await medidasEscena(page);
    console.log('MULTI', JSON.stringify(ms.map((m) => ({ n: m.nombre, tris: m.tris, vol: Math.round(m.vol), cerr: m.cerrada, col: m.color, cols: m.colores }))));
    expect(ms.length, 'dos.obj aporta 2 piezas').toBe(6);
    const hexM = ms.find((m) => m.nombre.includes('hexagono'))!;
    aprox(hexM.vol, ((3 * Math.sqrt(3)) / 2) * 100 * 12, 1);
    expect(hexM.tris).toBe(20);
    const cm = ms.find((m) => m.nombre.includes('conmtl'))!;
    expect(cm.colores.sort(), 'colores del MTL').toEqual(['#0000ff', '#ff0000'].sort());
    expect(await pasosAtras(page) - antes, 'un solo paso de deshacer por lote').toBe(1);
    await page.getByRole('button', { name: 'Deshacer' }).first().click();
    await expect.poll(() => nObjetos(page)).toBe(0);
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('lote con archivos malos (truncado, vacío, NaN, índice fuera de rango) arrastrado junto a buenos: nombra los malos e importa los buenos', async ({ page }) => {
    const errs = await abrirWeb(page);
    const ply = plyCubo(20, [0, 0, 10], 'le', 'vertice');
    const malos: Array<[string, Buffer]> = [
      ['truncado.ply', ply.subarray(0, ply.length - 40)],
      ['vacio.obj', Buffer.alloc(0)],
      ['nan.obj', Buffer.from(objCuboQuads(10, [0, 5, 0]).replace('v 0 0 0', 'v nan 0 0').replace(/^v -5 0 -5/m, 'v NaN 0 -5'))],
      ['fuera.obj', Buffer.from(objCuboQuads(10, [0, 5, 0]) + 'f 1 2 99\n')],
      ['vacio.ply', Buffer.alloc(0)],
      ['cabecera.ply', Buffer.from('ply\nformat ascii 1.0\nelement vertex 3\n')],
    ];
    const buenos: Array<[string, Buffer]> = [
      ['bueno1.obj', Buffer.from(objCuboQuads(20, [0, 10, 0]))],
      ['bueno2.ply', plyCubo(10, [0, 0, 5], 'be', 'cara', true)],
    ];
    const antes = await pasosAtras(page);
    // arrastrando: varios archivos en un mismo drop
    await page.evaluate(({ lista }) => {
      const dt = new DataTransfer();
      for (const [n, b64] of lista) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], n));
      for (const t of ['dragenter', 'dragover', 'drop']) window.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, { lista: [...malos, ...buenos].map(([n, b]) => [n, b.toString('base64')] as [string, string]) });
    await expect.poll(() => nObjetos(page), { timeout: 60_000 }).toBe(2);
    // Un aviso largo sale resumido: los nombres completos están en Mensajes, a un clic en «Ver detalle».
    await page.locator('.kura-toast.error').getByRole('button', { name: 'Ver detalle' }).click();
    const mensajes = page.getByRole('dialog', { name: 'Errores' });
    await expect(mensajes).toBeVisible();
    const texto = await mensajes.innerText();
    const sinNombrar = malos.map(([n]) => n).filter((n) => !texto.includes(n));
    console.log('MALOS sin nombrar:', JSON.stringify(sinNombrar));
    expect(sinNombrar, 'cada archivo malo se nombra en el aviso').toEqual([]);
    await page.keyboard.press('Escape');
    await expect(mensajes).toHaveCount(0);
    expect(await pasosAtras(page) - antes).toBe(1);
    await page.getByRole('button', { name: 'Deshacer' }).first().click();
    await expect.poll(() => nObjetos(page)).toBe(0);
    expect(errs.filter((e) => !/Failed to load resource/.test(e)), errs.join('\n')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Exportar
// ---------------------------------------------------------------------------------------------------------------
const EV = '.eval-tmp/lote-7-qa/importar-exportar';
const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> => page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());

/** Escena de exportación: A movida/girada/escalada no uniforme, B pintada por caras, C de otro color, E espejo. Volúmenes locales conocidos. */
async function escenaExport(page: Page) {
  const a = await crearPrimitiva(page, 'box', 'Pieza A', [0, 0, 0], { width: 20, depth: 30, height: 10 });
  const b = await crearPrimitiva(page, 'box', 'Pieza B', [0, 0, 0], { width: 10, depth: 10, height: 10 });
  const c = await crearPrimitiva(page, 'box', 'Pieza C', [0, 0, 0], { width: 10, depth: 10, height: 10 });
  const e = await crearPrimitiva(page, 'box', 'Pieza E', [0, 0, 0], { width: 10, depth: 10, height: 10 });
  await page.evaluate(([a, b, c, e]) => {
    const st = (window as any).__s;
    const s = st.getState();
    s.setObjectTransform(a, { position: [30, 12, -20], rotation: [0.3, 0.5, 0.2], scale: [1.5, 1, 0.5] });
    s.setObjectTransform(b, { position: [-40, 5, 10] });
    s.setObjectTransform(c, { position: [-40, 5, 40] });
    s.setObjectTransform(e, { position: [60, 5, 40], rotation: [0, 0.4, 0], scale: [2, 1, 1] });
    st.getState().commitTransformSnapshot();
    st.getState().mirrorObject(e, 'x');
    st.setState((x: any) => ({
      objects: x.objects.map((o: any) => {
        if (o.id === b) {
          const n = o.mesh.indices.length / 3;
          return { ...o, color: '#00ff00', mesh: { ...o.mesh, faceColors: Array.from({ length: n }, (_, i) => (i < n / 2 ? '#ff0000' : '#0000ff')) } };
        }
        if (o.id === c) return { ...o, color: '#ffaa00' };
        return o;
      }),
    }));
  }, [a, b, c, e]);
  await S(page, (s) => s.setSelection([]));
  return { a, b, c, e };
}

async function exportar(page: Page, formato: RegExp, nombre = 'qa26'): Promise<{ bytes: Buffer; sugerido: string; extras: Array<{ nombre: string; bytes: Buffer }> }> {
  await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('radio', { name: formato }).check();
  const campo = dlg.getByRole('textbox').first();
  await campo.fill(nombre);
  const extras: Array<{ nombre: string; bytes: Buffer }> = [];
  const alBajar = async (x: import('@playwright/test').Download) => { const r = join(EV, `extra-${x.suggestedFilename()}`); mkdirSync(EV, { recursive: true }); await x.saveAs(r); extras.push({ nombre: x.suggestedFilename(), bytes: readFileSync(r) }); };
  page.on('download', (x) => { if (!/\.(zip|glb|ply|stl|3mf)$/i.test(x.suggestedFilename()) && !/qa26\.obj/i.test(x.suggestedFilename())) void alBajar(x); });
  const dl = page.waitForEvent('download', { timeout: 60_000 });
  await dlg.getByRole('button', { name: /^Exportar \S+\.(obj|ply|glb|zip|stl|3mf)$/i }).click();
  const d = await dl;
  mkdirSync(EV, { recursive: true });
  const ruta = join(EV, `${nombre}-${d.suggestedFilename()}`);
  await d.saveAs(ruta);
  await page.waitForTimeout(800);
  if (await page.getByRole('dialog').count()) { console.log('DIALOGO sigue abierto tras exportar'); await page.keyboard.press('Escape'); }
  return { bytes: readFileSync(ruta), sugerido: d.suggestedFilename(), extras };
}

test.describe('exportar OBJ, PLY y GLB', () => {
  test('OBJ: caja, volumen positivo, colores por material y ejes con pieza movida, girada, escalada y espejada', async ({ page }) => {
    const errs = await abrirWeb(page);
    await escenaExport(page);
    const esperado = await medidasEscena(page);
    const { bytes, sugerido, extras } = await exportar(page, /^OBJ/);
    console.log('EXTRAS', JSON.stringify(extras.map((x) => [x.nombre, x.bytes.length])));
    const mtlExtra = extras.find((x) => /\.mtl$/i.test(x.nombre));
    expect(mtlExtra, 'el MTL se entrega junto al OBJ (el OBJ lo referencia)').toBeTruthy();
    console.log('OBJ sugerido', sugerido, bytes.length);
    let obj: string, mtl = mtlExtra ? mtlExtra.bytes.toString('utf8') : '';
    if (/\.zip$/i.test(sugerido)) {
      const z = unzipSync(new Uint8Array(bytes));
      console.log('ZIP', Object.keys(z));
      obj = strFromU8(z[Object.keys(z).find((k) => /\.obj$/i.test(k))!]);
      const km = Object.keys(z).find((k) => /\.mtl$/i.test(k));
      if (km) mtl = strFromU8(z[km]);
    } else obj = bytes.toString('utf8');
    const lec = leerObj(obj);
    console.log('OBJ objetos', JSON.stringify(lec.objetos.map((o) => ({ n: o.nombre, v: Math.round(o.vol), mats: o.mats }))), lec.mtllib, mtl.slice(0, 200));
    expect(lec.objetos).toHaveLength(4);
    const vol = (n: string) => lec.objetos.find((o) => o.nombre.includes(n))!;
    aprox(vol('Pieza_A').vol, 20 * 30 * 10 * 1.5 * 0.5, 1);
    aprox(vol('Pieza_E').vol, 2000, 1);
    expect(vol('Pieza_E').vol, 'espejo: volumen positivo (caras bien orientadas)').toBeGreaterThan(0);
    aprox(vol('Pieza_B').vol, 1000, 1);
    // caja del archivo == caja de la escena llevada a Z arriba como el STL: (x, y, z) -> (x, -z, y)
    expect(obj.split('\n')[0], 'la cabecera declara Z-up').toMatch(/Wavefront OBJ Export \(Units: mm, Z-up\)$/);
    for (const o of lec.objetos) {
      const e = esperado.find((x) => x.nombre.replace(/\s+/g, '_') === o.nombre)!;
      aprox(o.min[0], e.min[0], 0.01); aprox(o.max[0], e.max[0], 0.01);
      aprox(o.min[1], -e.max[2], 0.01); aprox(o.max[1], -e.min[2], 0.01);
      aprox(o.min[2], e.min[1], 0.01); aprox(o.max[2], e.max[1], 0.01);
    }
    expect(vol('Pieza_B').mats.sort()).toEqual(['kura_0000ff', 'kura_ff0000']);
    expect(vol('Pieza_C').mats).toEqual(['kura_ffaa00']);
    expect(mtl).toContain('Kd 1.0000 0.0000 0.0000');
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('PLY: Z arriba como STL, volumen positivo, colores por cara y por vértice; reimporta igual', async ({ page }) => {
    const errs = await abrirWeb(page);
    await escenaExport(page);
    const esperado = await medidasEscena(page);
    const { bytes, sugerido } = await exportar(page, /^PLY/);
    expect(sugerido).toMatch(/\.ply$/);
    const ply = leerPlyBin(new Uint8Array(bytes));
    const m = medirMalla(ply.pos, ply.idx);
    console.log('PLY cabecera', ply.cabecera.replace(/\n/g, ' | '), 'vol', m.vol, 'caja', m.min, m.max);
    // Caja global escena (Y-up) -> archivo (Z-up): x, -z, y
    const gmin = [Infinity, Infinity, Infinity], gmax = [-Infinity, -Infinity, -Infinity];
    for (const e of esperado) for (let k = 0; k < 3; k++) { gmin[k] = Math.min(gmin[k], e.min[k]); gmax[k] = Math.max(gmax[k], e.max[k]); }
    aprox(m.min[0], gmin[0], 0.01); aprox(m.max[0], gmax[0], 0.01);
    aprox(m.min[1], -gmax[2], 0.01); aprox(m.max[1], -gmin[2], 0.01);
    aprox(m.min[2], gmin[1], 0.01); aprox(m.max[2], gmax[1], 0.01);
    expect(m.vol, 'volumen total positivo').toBeGreaterThan(0);
    aprox(m.vol, esperado.reduce((t, e) => t + e.vol, 0), 1);
    const col = new Set(ply.colorCara);
    for (const c of ['#ff0000', '#0000ff', '#ffaa00']) expect(col.has(c), `color ${c}`).toBe(true);
    // reimportar
    await page.getByRole('button', { name: 'Vaciar cama' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Vaciar cama' }).click();
    await expect.poll(() => nObjetos(page)).toBe(0);
    await importarArchivos(page, [{ name: 'vuelta.ply', buffer: bytes }]);
    await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(1);
    const [r] = await medidasEscena(page);
    console.log('PLY reimport', JSON.stringify(r));
    aprox(r.vol, m.vol, 2);
    aprox(r.max[1] - r.min[1], gmax[1] - gmin[1], 0.05);
    aprox(r.max[0] - r.min[0], gmax[0] - gmin[0], 0.05);
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('GLB: cabecera, JSON y bloques coherentes; volumen positivo; colores; ejes Y arriba en metros', async ({ page }) => {
    const errs = await abrirWeb(page);
    await escenaExport(page);
    const esperado = await medidasEscena(page);
    const { bytes, sugerido } = await exportar(page, /^GLB/);
    expect(sugerido).toMatch(/\.glb$/);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(dv.getUint32(0, true)).toBe(0x46546c67);
    expect(dv.getUint32(4, true)).toBe(2);
    expect(dv.getUint32(8, true), 'longitud total').toBe(bytes.length);
    const jl = dv.getUint32(12, true);
    expect(dv.getUint32(16, true)).toBe(0x4e4f534a);
    expect(jl % 4).toBe(0);
    const json = JSON.parse(bytes.subarray(20, 20 + jl).toString('utf8'));
    const bl = dv.getUint32(20 + jl, true);
    expect(dv.getUint32(24 + jl, true)).toBe(0x004e4942);
    expect(28 + jl + bl).toBe(bytes.length);
    expect(json.buffers[0].byteLength).toBe(bl);
    expect(json.nodes).toHaveLength(4);
    for (const bv of json.bufferViews) expect(bv.byteOffset + bv.byteLength).toBeLessThanOrEqual(bl);
    // volumen y caja desde el BIN
    const bin = 28 + jl;
    let vol = 0;
    const gmin = [Infinity, Infinity, Infinity], gmax = [-Infinity, -Infinity, -Infinity];
    const mats = new Set<string>();
    for (const me of json.meshes) {
      for (const pr of me.primitives) {
        const ac = json.accessors[pr.attributes.POSITION], bv = json.bufferViews[ac.bufferView];
        const pos: number[] = [];
        for (let i = 0; i < ac.count * 3; i++) pos.push(dv.getFloat32(bin + bv.byteOffset + i * 4, true));
        const ai = json.accessors[pr.indices], bi = json.bufferViews[ai.bufferView];
        const idx: number[] = [];
        for (let i = 0; i < ai.count; i++) idx.push(dv.getUint32(bin + bi.byteOffset + i * 4, true));
        const mm = medirMalla(pos, idx);
        vol += mm.vol;
        for (let k = 0; k < 3; k++) { gmin[k] = Math.min(gmin[k], mm.min[k]); gmax[k] = Math.max(gmax[k], mm.max[k]); }
        mats.add(json.materials[pr.material].name);
      }
    }
    const emin = [Infinity, Infinity, Infinity], emax = [-Infinity, -Infinity, -Infinity];
    for (const e of esperado) for (let k = 0; k < 3; k++) { emin[k] = Math.min(emin[k], e.min[k]); emax[k] = Math.max(emax[k], e.max[k]); }
    console.log('GLB vol m3', vol, 'caja', gmin, gmax, 'esperado mm', emin, emax, [...mats]);
    expect(vol, 'volumen positivo').toBeGreaterThan(0);
    aprox(vol * 1e9, esperado.reduce((t, e) => t + e.vol, 0), 2);
    for (let k = 0; k < 3; k++) { aprox(gmin[k] * 1000, emin[k], 0.01); aprox(gmax[k] * 1000, emax[k], 0.01); }
    for (const c of ['kura_ff0000', 'kura_0000ff', 'kura_ffaa00']) expect(mats.has(c), c).toBe(true);
    expect(errs, errs.join('\n')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Selección y grupos
// ---------------------------------------------------------------------------------------------------------------
async function exportarConAlcance(page: Page, opc: { formato: RegExp; alcance?: RegExp; perObject?: boolean; nombre?: string }) {
  await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('radio', { name: opc.formato }).check();
  if (opc.alcance) await dlg.getByRole('radio', { name: opc.alcance }).check();
  if (opc.perObject !== undefined) await dlg.getByRole('radio', { name: opc.perObject ? /Un archivo por objeto/ : /Un archivo con todo el grupo/ }).check();
  await dlg.getByRole('textbox').first().fill(opc.nombre ?? 'qa26sel');
  const dl = page.waitForEvent('download', { timeout: 60_000 });
  await dlg.getByRole('button', { name: /^Exportar \S+\.(obj|ply|glb|zip|stl|3mf)$/i }).click();
  const d = await dl;
  mkdirSync(EV, { recursive: true });
  const ruta = join(EV, `${opc.nombre ?? 'qa26sel'}-${d.suggestedFilename()}`);
  await d.saveAs(ruta);
  await page.waitForTimeout(500);
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
  return { bytes: readFileSync(ruta), sugerido: d.suggestedFilename() };
}

/** Vértices únicos de un STL binario (para contar piezas por caja). */
function cajaStl(b: Uint8Array): { tris: number; min: number[]; max: number[] } {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const n = dv.getUint32(80, true);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) { const x = dv.getFloat32(84 + t * 50 + 12 + v * 12 + k * 4, true); min[k] = Math.min(min[k], x); max[k] = Math.max(max[k], x); }
  return { tris: n, min, max };
}

test.describe('exportar la selección y los grupos', () => {
  test('selección: exporta exactamente lo elegido; negativos, ocultos y referencias no salen y se avisa; selección vacía desactiva el alcance', async ({ page }) => {
    const errs = await abrirWeb(page);
    const ids: string[] = [];
    for (const [i, n] of ['S1', 'S2', 'S3', 'Neg', 'Oculta', 'Ref'].entries()) ids.push(await crearPrimitiva(page, 'box', n, [i * 30, 5, 0], { width: 10, depth: 10, height: 10 }));
    await page.evaluate((ids) => (window as any).__s.setState((x: any) => ({
      objects: x.objects.map((o: any) => (o.id === ids[3] ? { ...o, role: 'negative' } : o.id === ids[4] ? { ...o, visible: false } : o.id === ids[5] ? { ...o, role: 'reference' } : o)),
    })), ids);
    // vacía: «Selección» no se puede elegir
    await S(page, (s) => s.setSelection([]));
    await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
    let dlg = page.getByRole('dialog');
    const rSel = dlg.getByRole('radio', { name: /^Selección/ });
    console.log('Selección vacía: radio deshabilitado =', await rSel.isDisabled(), '| escena checked =', await dlg.getByRole('radio', { name: /^Escena completa/ }).isChecked());
    expect(await rSel.isDisabled(), 'selección vacía: no se puede elegir «Selección»').toBe(true);
    const escena = await dlg.getByRole('radio', { name: /^Escena completa/ }).innerText().catch(() => '');
    await page.keyboard.press('Escape');
    // múltiple: S1 + S3 + la negativa + la oculta + la referencia
    await S(page, (s) => s.setSelection([]));
    await page.evaluate((ids) => (window as any).__s.getState().setSelection([ids[0], ids[2], ids[3], ids[4], ids[5]]), ids);
    const r = await exportarConAlcance(page, { formato: /^STL/, alcance: /^Selección/ });
    console.log('STL selección', r.sugerido, JSON.stringify(cajaStl(new Uint8Array(r.bytes))), escena);
    const c = cajaStl(new Uint8Array(r.bytes));
    expect(c.tris, 'solo S1 y S3 (12 triángulos cada una)').toBe(24);
    aprox(c.min[0], -5, 0.01); aprox(c.max[0], 65, 0.01);
    const cuerpo = await page.locator('body').innerText();
    expect(cuerpo, 'aviso de negativos/referencias omitidos').toMatch(/negativo|referencia|oculta/i);
    // escena completa: S1..S3 (sólidos visibles) = 36 triángulos
    await S(page, (s) => s.setSelection([]));
    const r2 = await exportarConAlcance(page, { formato: /^STL/, alcance: /^Escena completa/, nombre: 'qa26escena' });
    expect(cajaStl(new Uint8Array(r2.bytes)).tris).toBe(36);
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('grupo: un archivo con todo el grupo o un ZIP con un archivo por objeto; nombres repetidos y caracteres inválidos no pisan ni rompen', async ({ page }) => {
    const errs = await abrirWeb(page);
    const nombres = ['Pieza', 'Pieza', 'a/b:c*d?', 'Pieza'];
    const ids: string[] = [];
    for (const [i, n] of nombres.entries()) ids.push(await crearPrimitiva(page, 'box', n, [i * 30, 5, 0], { width: 10, depth: 10, height: 10 + i }));
    await page.evaluate((ids) => { const s = (window as any).__s.getState(); const g = s.groupObjects(ids, 'Grupo/Raro:1'); s.selectGroup(g.id); }, ids);
    // un solo archivo
    const uno = await exportarConAlcance(page, { formato: /^STL/, alcance: /^Selección/, perObject: false, nombre: 'grupoUno' });
    expect(uno.sugerido).toMatch(/\.stl$/);
    expect(cajaStl(new Uint8Array(uno.bytes)).tris, 'las 4 piezas en un archivo').toBe(48);
    // un archivo por objeto
    const zip = await exportarConAlcance(page, { formato: /^STL/, alcance: /^Selección/, perObject: true, nombre: 'grupoZip' });
    expect(zip.sugerido).toMatch(/\.zip$/);
    const z = unzipSync(new Uint8Array(zip.bytes));
    const nom = Object.keys(z);
    console.log('ZIP grupo', JSON.stringify(nom));
    expect(nom, 'un archivo por objeto, sin pisarse').toHaveLength(4);
    for (const n of nom) { expect(n, 'nombre válido').not.toMatch(/[\\/:*?"<>|]/); expect(cajaStl(z[n]).tris).toBe(12); }
    // alturas distintas = cada archivo es una pieza distinta
    const alturas = nom.map((n) => { const c = cajaStl(z[n]); return Math.round((c.max[2] - c.min[2]) * 100) / 100; }).sort();
    console.log('alturas por archivo', JSON.stringify(alturas));
    expect(alturas).toEqual([10, 11, 12, 13]);
    expect(errs, errs.join('\n')).toEqual([]);
  });
});

test.describe('importar mallas pesadas con placas en el proyecto', () => {
  /** Esfera en STL binario de `2·n·n` triángulos, centrada en `cx`. */
  const esferaStl = (n: number, radio: number, cx: number): Buffer => {
    const b = Buffer.alloc(84 + n * n * 2 * 50);
    b.writeUInt32LE(n * n * 2, 80);
    const p = (i: number, j: number) => {
      const t = (Math.PI * i) / n, f = (2 * Math.PI * (j % n)) / n;
      return [cx + radio * Math.sin(t) * Math.cos(f), radio * Math.sin(t) * Math.sin(f), radio * Math.cos(t)];
    };
    let o = 84;
    const tri = (v: number[][]) => { o += 12; for (const q of v) for (const c of q) { b.writeFloatLE(c, o); o += 4; } o += 2; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const a = p(i, j), c = p(i + 1, j), d = p(i + 1, j + 1), e = p(i, j + 1);
      tri([a, c, d]); tri([a, d, e]);
    }
    return b;
  };

  // Defecto corregido en el lote A del QA de Clásico (M1): sobre 400 000 triángulos la importación entra por tandas y
  // antes solo la última recibía placa (`src/store/importInsertion.ts` con `adoptNewPieces`).
  test('cada pieza importada queda en una placa, también cuando el lote pasa de 400 000 triángulos', async ({ page }) => {
    test.setTimeout(240_000);
    await abrirWeb(page);
    await crearPrimitiva(page, 'box', 'Base', [0, 10, 0]);
    await page.getByTestId('plate-add-first').click();
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().plates.length)).toBe(2);
    await importarArchivos(page, [1, 2, 3].map((k) => ({ name: `pesada-${k}.stl`, buffer: esferaStl(330, 15, k * 40) })));
    await expect.poll(() => nObjetos(page), { timeout: 120_000 }).toBe(4);
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().groups.length + (window as any).__s.getState().selectedIds.length), { timeout: 60_000 }).toBeGreaterThanOrEqual(3);
    await page.waitForTimeout(1500);
    const sinPlaca = await page.evaluate(() => (window as any).__s.getState().objects.filter((o: any) => !o.plateRef).map((o: any) => o.name));
    expect(sinPlaca, 'piezas sin placa').toEqual([]);
  });
});

