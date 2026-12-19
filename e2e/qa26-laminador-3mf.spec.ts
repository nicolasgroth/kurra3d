/**
 * @file e2e/qa26-laminador-3mf.spec.ts
 * @description QA26 (lote 7, Clásica) de la sección Laminador del diálogo Exportar 3MF y de la ida y vuelta de un 3MF
 * real de varias bandejas: cargar, reemplazar por un archivo inválido, quitar y recordar tras recargar el proyecto de
 * ejemplo; exportar 3 placas y leer el ZIP (bandejas, nombres, extrusor y color por pieza, sin claves de conexión ni
 * parámetros copiados); `llaveros.3mf` exportado con y sin «cada pieza como objeto» y reimportado; 1024 × 768.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { expect, test, type Page } from '@playwright/test';
import { abrirWeb, crearPrimitiva, importarArchivos, nObjetos, recargar } from './qa26-helpers';

const EV = '.eval-tmp/lote-7-qa/laminador';
const LLAVEROS = '.eval-tmp/modelos/llaveros.3mf';
const OCARINA = '.eval-tmp/modelos/ocarina.3mf';
const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> => page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());

/** Proyecto de ejemplo sintético con claves que NUNCA deben copiarse (conexión y parámetros de impresión). */
function ejemploConSecretos(): Buffer {
  const cfg = {
    version: '02.01.00.00', name: 'project_settings', from: 'project',
    printer_settings_id: 'Impresora Prueba 0.4 nozzle', print_settings_id: '0.20mm Standard @Prueba',
    filament_settings_id: ['PLA Prueba', 'PETG Prueba'], printer_model: 'Prueba X1', default_print_profile: '0.20mm Standard @Prueba',
    filament_colour: ['#112233', '#445566'],
    print_host: '192.168.77.88', printhost_apikey: 'TOKEN-SECRETO-XYZ', printhost_password: 'CLAVE-SECRETA', host_type: 'octoprint',
    access_code: 'ACCESO-1234', nozzle_temperature: ['255'], layer_height: '0.137', gcode_flavor: 'klipper',
  };
  return Buffer.from(zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="config" ContentType="text/plain"/></Types>'),
    'Metadata/project_settings.config': strToU8(JSON.stringify(cfg, null, 4)),
  }));
}
const sinPerfil = () => Buffer.from(zipSync({ '3D/3dmodel.model': strToU8('<model/>'), '[Content_Types].xml': strToU8('<Types/>') }));
const stlRenombrado = () => { const b = Buffer.alloc(84 + 50); b.writeUInt32LE(1, 80); return b; };

const abrirExportar = async (page: Page) => {
  await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('radio', { name: /^3MF/ }).check();
  return dlg;
};
async function cargarEjemplo(page: Page, dlg: ReturnType<Page['getByRole']>, archivo: { name: string; mimeType: string; buffer: Buffer }) {
  const ch = page.waitForEvent('filechooser');
  await dlg.getByRole('button', { name: /Cargar proyecto del laminador/ }).click();
  await (await ch).setFiles(archivo);
}
async function descargar(page: Page, dlg: ReturnType<Page['getByRole']>, nombre: string): Promise<Buffer> {
  const dl = page.waitForEvent('download', { timeout: 90_000 });
  await dlg.getByRole('button', { name: /^Exportar \S+\.(3mf|zip)$/i }).click();
  const d = await dl;
  mkdirSync(EV, { recursive: true });
  const r = join(EV, nombre);
  await d.saveAs(r);
  await page.waitForTimeout(500);
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
  return readFileSync(r);
}

/** Tres placas con una pieza cada una, colores y nombres distintos. */
async function tresPlacas(page: Page) {
  const col = ['#ff0000', '#00ff00', '#0000ff'];
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    ids.push(await crearPrimitiva(page, 'box', `Pieza ${i + 1}`, [0, 5, 0], { width: 10, depth: 10, height: 10 }));
    if (i > 0) await S(page, (s) => s.createPlate());
  }
  await S(page, (s) => { while (s.plates.length < 3) (window as any).__s.getState().createPlate(); });
  await page.evaluate(([ids, col]) => {
    const st = (window as any).__s;
    st.setState((x: any) => ({ objects: x.objects.map((o: any) => { const k = (ids as string[]).indexOf(o.id); return k >= 0 ? { ...o, color: (col as string[])[k] } : o; }) }));
    (ids as string[]).forEach((id, k) => st.getState().moveToPlate(st.getState().plates[k].id, [id]));
  }, [ids, col] as const);
  console.log('PLACAS', await S(page, (s) => JSON.stringify(s.plates.map((p: any) => p.name)) + JSON.stringify(s.objects.map((o: any) => o.plateRef))));
  await S(page, (s) => s.setSelection([]));
  return col;
}

test.describe('sección Laminador y 3 placas', () => {
  test('cargar, reemplazar por inválidos, quitar y recordar tras recargar', async ({ page }) => {
    const errs = await abrirWeb(page);
    let dlg = await abrirExportar(page);
    await expect(dlg.getByText(/No hay proyecto de ejemplo cargado/).first()).toBeVisible();
    await cargarEjemplo(page, dlg, { name: 'ejemplo.3mf', mimeType: 'model/3mf', buffer: ejemploConSecretos() });
    await expect(dlg.getByText(/Impresora Prueba 0\.4 nozzle/)).toBeVisible();
    await expect(dlg.getByText(/PLA Prueba/)).toBeVisible();
    // inválidos: el cargado se conserva y se avisa
    await cargarEjemplo(page, dlg, { name: 'falso.3mf', mimeType: 'model/3mf', buffer: stlRenombrado() });
    await expect(dlg.getByRole('alert')).toContainText(/falso\.3mf/);
    await expect(dlg.getByText(/Impresora Prueba 0\.4 nozzle/), 'un reemplazo inválido no borra el ejemplo cargado').toBeVisible();
    await cargarEjemplo(page, dlg, { name: 'sinperfil.3mf', mimeType: 'model/3mf', buffer: sinPerfil() });
    await expect(dlg.getByRole('alert')).toContainText(/sinperfil\.3mf/);
    // recordar tras recargar
    await page.keyboard.press('Escape');
    await recargar(page, true);
    dlg = await abrirExportar(page);
    await expect(dlg.getByText(/Impresora Prueba 0\.4 nozzle/), 'recordado al recargar').toBeVisible();
    // quitar
    await dlg.getByRole('button', { name: /Quitar proyecto de ejemplo/ }).click();
    await expect(dlg.getByText(/Impresora Prueba/)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await recargar(page, true);
    dlg = await abrirExportar(page);
    await expect(dlg.getByText(/Impresora Prueba/), 'quitado no vuelve').toHaveCount(0);
    // el ejemplo real también carga
    if (existsSync(OCARINA)) {
      await cargarEjemplo(page, dlg, { name: 'ocarina.3mf', mimeType: 'model/3mf', buffer: readFileSync(OCARINA) });
      await expect(dlg.getByText(/Proyecto de ejemplo/)).toBeVisible();
    }
    expect(errs.filter((e) => !/Failed to load resource/.test(e)), errs.join('\n')).toEqual([]);
  });

  test('exportar 3 placas con ejemplo: 3 bandejas, nombres, extrusor y color por pieza, sin claves de conexión ni parámetros copiados; también a 1024 × 768', async ({ page }) => {
    const errs = await abrirWeb(page, { ancho: 1024, alto: 768 });
    const col = await tresPlacas(page);
    const dlg = await abrirExportar(page);
    await cargarEjemplo(page, dlg, { name: 'ejemplo.3mf', mimeType: 'model/3mf', buffer: ejemploConSecretos() });
    await expect(dlg.getByText(/Impresora Prueba 0\.4 nozzle/)).toBeVisible();
    await dlg.getByRole('radio', { name: /Un 3MF con todas las placas/ }).check();
    const boton = dlg.getByRole('button', { name: /^Exportar \S+\.3mf$/ });
    await boton.scrollIntoViewIfNeeded();
    const caja = await boton.boundingBox();
    expect(caja && caja.y + caja.height <= 768 && caja.y >= 0, 'botón Exportar alcanzable a 1024 × 768').toBe(true);
    const bytes = await descargar(page, dlg, 'tres-placas.3mf');
    const z = unzipSync(new Uint8Array(bytes));
    const todo = Object.entries(z).map(([n, d]) => [n, /\.(png|jpg)$/i.test(n) ? '' : strFromU8(d)] as const);
    const cfg = todo.find(([n]) => /model_settings\.config$/i.test(n))![1];
    const ps = todo.find(([n]) => /project_settings\.config$/i.test(n))?.[1] ?? '';
    console.log('3MF entradas', Object.keys(z).join(','), '\nplaters', (cfg.match(/key="plater_id"/g) ?? []).length);
    expect((cfg.match(/key="plater_id"/g) ?? []).length, '3 bandejas').toBe(3);
    for (const n of ['Pieza 1', 'Pieza 2', 'Pieza 3']) expect(cfg, n).toContain(n);
    expect((cfg.match(/key="extruder" value="\d+"/g) ?? []).length, 'extrusor por pieza').toBeGreaterThanOrEqual(3);
    const colores = (JSON.parse(ps).filament_colour as string[]).map((c) => c.toLowerCase());
    for (const c of col) expect(colores, `color ${c}`).toContain(c);
    expect(JSON.parse(ps).printer_settings_id).toBe('Impresora Prueba 0.4 nozzle');
    for (const [n, txt] of todo) for (const prohibido of ['192.168.77.88', 'TOKEN-SECRETO-XYZ', 'CLAVE-SECRETA', 'ACCESO-1234', 'octoprint', '0.137', 'klipper', 'access_code', 'print_host', 'apikey']) {
      expect(txt.includes(prohibido), `${n} no debe contener «${prohibido}»`).toBe(false);
    }
    expect(errs.filter((e) => !/Failed to load resource/.test(e)), errs.join('\n')).toEqual([]);
  });
});

test.describe('llaveros.3mf ida y vuelta', () => {
  test.skip(!existsSync(LLAVEROS), 'falta .eval-tmp/modelos/llaveros.3mf');
  test.setTimeout(540_000);
  const resumen = (page: Page) => page.evaluate(() => {
    const s = (window as any).__s.getState();
    const pn = new Map<string, string>(s.plates.map((p: any) => [p.id, p.name]));
    return {
      plates: s.plates.map((p: any) => p.name),
      objs: s.objects.map((o: any) => ({ n: o.name, c: (o.color ?? '').toLowerCase(), pl: o.plateRef ? pn.get(o.plateRef) : null, tri: o.stats.triangles, vol: Math.round(o.stats.volumeMm3), pos: o.position.map((x: number) => +x.toFixed(2)), pieza: o.pieceRef ?? null })).sort((a: any, b: any) => (a.n + a.tri + a.pos.join()).localeCompare(b.n + b.tri + b.pos.join())),
    };
  });
  for (const convertir of [false, true]) {
    test(`importar, ${convertir ? 'convertir en placas' : 'sin convertir en placas'}, exportar y reimportar: mismas piezas, nombres, colores, bandejas y posiciones`, async ({ page }) => {
      const errs = await abrirWeb(page);
      await importarArchivos(page, [{ name: 'llaveros.3mf', buffer: readFileSync(LLAVEROS) }]);
      await expect.poll(() => nObjetos(page), { timeout: 120_000 }).toBeGreaterThan(50);
      await page.waitForTimeout(2000);
      if (convertir) {
        await page.getByRole('status').getByRole('button', { name: /Convertir en placas/ }).first().click();
        await expect.poll(() => S(page, (s) => s.plates.length), { timeout: 30_000 }).toBeGreaterThan(0);
        await page.waitForTimeout(1500);
      }
      const antes = await resumen(page);
      console.log('LLAVEROS importado', antes.objs.length, 'objetos', antes.plates.length, 'placas', new Set(antes.objs.map((o: any) => o.pieza).filter(Boolean)).size, 'piezas vinculadas');
      expect(antes.objs.length, '95 partes en el 3MF').toBe(95);
      if (convertir) expect(antes.plates.length, '2 bandejas').toBe(2); else expect(antes.plates.length).toBe(0);
      await S(page, (s) => s.setSelection([]));
      const dlg = await abrirExportar(page);
      const chk = dlg.getByRole('checkbox', { name: /cada pieza como un objeto/i });
      console.log('casilla cada pieza como objeto:', await chk.count());
      const rad = dlg.getByRole('radio', { name: /Un 3MF con todas las placas/ });
      if (await rad.count()) await rad.check();
      const bytes = await descargar(page, dlg, `llaveros-${convertir ? 'placas' : 'suelto'}.3mf`);
      const cfg = strFromU8(Object.entries(unzipSync(new Uint8Array(bytes))).find(([n]) => /model_settings\.config$/i.test(n))![1]);
      console.log('export: objetos', (cfg.match(/<object /g) ?? []).length, 'parts', (cfg.match(/<part /g) ?? []).length, 'plates', (cfg.match(/key="plater_id"/g) ?? []).length);
      await recargar(page, true); // escena nueva, sin las placas anteriores
      await expect.poll(() => nObjetos(page)).toBe(0);
      await importarArchivos(page, [{ name: 'vuelta.3mf', buffer: bytes }]);
      await expect.poll(() => nObjetos(page), { timeout: 120_000 }).toBeGreaterThan(50);
      await page.waitForTimeout(2000);
      const despues = await resumen(page);
      expect(despues.objs.length, 'misma cantidad de partes').toBe(antes.objs.length);
      expect(despues.plates.length, 'mismas bandejas').toBe(antes.plates.length);
      const key = (r: any) => r.objs.map((o: any) => `${o.n}|${o.c}|${o.tri}|${o.vol}|${o.pl}|${o.pos.map((x: number) => x.toFixed(1)).join(',')}`).sort();
      const a = key(antes), b = key(despues);
      const dif = a.filter((x: string, i: number) => x !== b[i]);
      console.log('diferencias nombre|color|tri|vol|placa:', dif.length, JSON.stringify(dif.slice(0, 5)), JSON.stringify(b.filter((x: string, i: number) => x !== a[i]).slice(0, 5)));
      expect(dif, 'nombres, colores, triángulos, volumen, bandeja y posición iguales').toEqual([]);
      expect(errs.filter((e) => !/Failed to load resource/.test(e)), errs.join('\n')).toEqual([]);
    });
  }
});
