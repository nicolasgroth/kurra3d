/**
 * @file e2e/qa26-editar-malla.spec.ts
 * @description QA26 (lote 7, interfaz Clásica), área «Editar la malla»: Reparar malla con STL defectuosos (agujeros, caras
 * repetidas, partes al revés, parte diminuta, malla limpia, pieza pintada/escalada/girada en grupo y placa 2, «Reparar todas»,
 * deshacer/rehacer), Patrón, Alinear y distribuir, orificio de drenaje y Transformar con expresiones. Mide con números.
 * Los defectos confirmados quedan como `test.fail` con el título de lo que debería pasar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrirWeb, crearPrimitiva, importarArchivos, medidasEscena, pasosAtras, pasosAdelante, resumenEscena, stlBinario, trisCubo, invertir, type Tri } from './qa26-helpers';
import { itemAccion } from './acciones-helpers';

const store = <T,>(page: Page, fn: (s: any) => T): Promise<T> => page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const stl = (name: string, tris: Tri[]) => ({ name, buffer: stlBinario(tris), mimeType: 'model/stl' });

async function seleccionar(page: Page, ids: string[]) {
  await page.evaluate((i) => (window as any).__s.setState({ selectedIds: i }), ids);
}
/** Reparar por Acciones › Malla › Reparar malla con lo seleccionado. */
async function repararPorMenu(page: Page) {
  await (await itemAccion(page, 'Reparar malla')).click();
}
const huella = (page: Page) => store(page, (s) => s.objects.map((o: any) => ({ n: o.name, tri: o.stats.triangles, vol: o.stats.volumeMm3, mani: o.stats.isManifold, pos: o.position, rot: o.rotation, esc: o.scale, color: o.color, g: o.groupRef, p: o.plateRef })));
const esperarReparada = async (page: Page, n = 1) => {
  await expect.poll(() => store(page, (s) => s.objects.filter((o: any) => o.stats.isManifold).length), { timeout: 20_000 }).toBeGreaterThanOrEqual(n);
};

test.describe('Reparar malla', () => {
  test('dos agujeros de distinto tamaño (1 triángulo y 2) quedan cerrados con 8000 mm³', async ({ page }) => {
    const errs = await abrirWeb(page);
    await importarArchivos(page, [stl('dosagujeros.stl', trisCubo(20, [0, 0, 0], [3, 8, 9]))]);
    await expect.poll(() => store(page, (s) => s.objects.length)).toBe(1);
    const antes = (await medidasEscena(page))[0];
    expect(antes.cerrada).toBe(false);
    await repararPorMenu(page);
    await esperarReparada(page);
    const d = (await medidasEscena(page))[0];
    expect(d.cerrada).toBe(true);
    expect(d.vol).toBeCloseTo(8000, 0);
    expect(d.min.map((v) => Math.round(v))).toEqual(antes.min.map((v) => Math.round(v)));
    expect(errs).toEqual([]);
  });

  test('cara duplicada: se quita y queda cerrada con 12 triángulos', async ({ page }) => {
    await abrirWeb(page);
    const t = trisCubo(20); t.push(t[2]);
    await importarArchivos(page, [stl('duplicada.stl', t)]);
    await expect.poll(() => store(page, (s) => s.objects.length)).toBe(1);
    const antes = (await medidasEscena(page))[0];
    await repararPorMenu(page);
    await expect.poll(async () => (await medidasEscena(page))[0].tris, { timeout: 20_000 }).toBe(12);
    const d = (await medidasEscena(page))[0];
    expect(d.cerrada).toBe(true);
    expect(d.vol).toBeCloseTo(8000, 0);
    void antes;
  });

  test('pieza entera al revés: queda con volumen positivo', async ({ page }) => {
    await abrirWeb(page);
    await importarArchivos(page, [stl('alreves.stl', invertir(trisCubo(20)))]);
    await expect.poll(() => store(page, (s) => s.objects.length)).toBe(1);
    await repararPorMenu(page).catch(() => undefined);
    await page.waitForTimeout(1500);
    const d = (await medidasEscena(page))[0];
    expect(d.vol).toBeCloseTo(8000, 0);
  });

  test('una parte suelta al revés se corrige y la sana no se da vuelta', async ({ page }) => {
    await abrirWeb(page);
    await importarArchivos(page, [stl('dos.stl', [...trisCubo(20), ...invertir(trisCubo(10, [50, 0, 0]))])]);
    await expect.poll(() => store(page, (s) => s.objects.length)).toBeGreaterThan(0);
    const n0 = await store(page, (s) => s.objects.length);
    await seleccionar(page, await store(page, (s) => s.objects.map((o: any) => o.id)));
    await repararPorMenu(page).catch(() => undefined);
    await page.waitForTimeout(2500);
    const m = await medidasEscena(page);
    const total = m.reduce((a, o) => a + o.vol, 0);
    console.log('partes', n0, m.map((o) => [o.nombre, Math.round(o.vol), o.cerrada]));
    expect(total).toBeCloseTo(9000, 0);
    expect(m.every((o) => o.vol > 0)).toBe(true);
  });

  test('parte diminuta junto a una grande no se borra sin permiso', async ({ page }) => {
    await abrirWeb(page);
    await importarArchivos(page, [stl('chico.stl', [...trisCubo(20, [0, 0, 0], [3]), ...trisCubo(0.3, [40, 0, 0])])]);
    await expect.poll(() => store(page, (s) => s.objects.length)).toBeGreaterThan(0);
    await seleccionar(page, await store(page, (s) => s.objects.map((o: any) => o.id)));
    await repararPorMenu(page);
    await page.waitForTimeout(2500);
    const m = await medidasEscena(page);
    const total = m.reduce((a, o) => a + o.vol, 0);
    const tris = m.reduce((a, o) => a + o.tris, 0);
    console.log('diminuta', m.map((o) => [o.nombre, o.vol, o.tris, o.cerrada]));
    expect(tris).toBeGreaterThanOrEqual(24);
    expect(total).toBeCloseTo(8000.027, 1);
  });

  test('malla limpia: reparar no cambia nada (mismas posiciones de vértice)', async ({ page }) => {
    await abrirWeb(page);
    await importarArchivos(page, [stl('limpio.stl', trisCubo(20))]);
    await expect.poll(() => store(page, (s) => s.objects.length)).toBe(1);
    const antes = await resumenEscena(page);
    await repararPorMenu(page).catch(() => undefined);
    await page.waitForTimeout(1500);
    const despues = await resumenEscena(page);
    expect(despues.objetos).toEqual(antes.objetos);
  });

  for (const [nombre, patch] of [['girada', { rotation: [0.3, 0.5, 0.2] }], ['escalada', { scale: [1.5, 1, 2] }], ['movida', { position: [30, 10, 5] }]] as const) {
    test(`reparar una pieza ${nombre} con un agujero la deja cerrada`, async ({ page }) => {
      await abrirWeb(page);
      await importarArchivos(page, [stl('cruce.stl', trisCubo(20, [0, 0, 0], [3]))]);
      await expect.poll(() => store(page, (s) => s.objects.length)).toBe(1);
      await page.evaluate((p) => { const s = (window as any).__s.getState(); s.setObjectTransform(s.objects[0].id, p); s.commitTransformSnapshot(); }, patch);
      await repararPorMenu(page);
      await esperarReparada(page);
    });
  }

  test('pieza pintada, en la placa 2 y con nombre/color propios conserva todo al reparar; dos veces, deshacer y rehacer', async ({ page }) => {
    await abrirWeb(page);
    await importarArchivos(page, [stl('cruce.stl', trisCubo(20, [0, 0, 0], [3]))]);
    await expect.poll(() => store(page, (s) => s.objects.length)).toBe(1);
    await page.evaluate(() => {
      const s = (window as any).__s.getState();
      const id = s.objects[0].id;
      const placa2 = s.createPlate({ name: 'Placa 2' });
      s.updateObjectMeta(id, { color: '#ff0000' });
      if (placa2) s.assignToPlate(placa2.id, [id]);
    });
    const antes = (await huella(page))[0];
    const n0 = await pasosAtras(page);
    await repararPorMenu(page);
    await esperarReparada(page);
    const d = (await huella(page))[0];
    expect(d.pos).toEqual(antes.pos); expect(d.color).toBe(antes.color); expect(d.p).toBe(antes.p);
    expect(d.vol).toBeCloseTo(8000, 0);
    expect(await pasosAtras(page)).toBe(n0 + 1);
    await repararPorMenu(page).catch(() => undefined);
    await page.waitForTimeout(1500);
    const dos = (await huella(page))[0];
    expect(dos.tri).toBe(d.tri); expect(dos.vol).toBe(d.vol);
    expect(await pasosAtras(page)).toBe(n0 + 1);
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await huella(page))[0].mani).toBe(false);
    expect((await huella(page))[0].tri).toBe(antes.tri);
    await page.keyboard.press('Control+Shift+z');
    await expect.poll(async () => (await huella(page))[0].mani).toBe(true);
  });

  test('«Reparar todas» del aviso de importación repara 3 piezas abiertas a la vez', async ({ page }) => {
    await abrirWeb(page);
    await importarArchivos(page, [stl('a.stl', trisCubo(20, [0, 0, 0], [3])), stl('b.stl', trisCubo(10, [0, 0, 0], [5])), stl('c.stl', trisCubo(15, [0, 0, 0], [8, 9]))]);
    await expect.poll(() => store(page, (s) => s.objects.length)).toBe(3);
    const boton = page.getByRole('button', { name: /Reparar todas/ }).first();
    await expect(boton).toBeVisible({ timeout: 10_000 });
    await boton.click();
    await esperarReparada(page, 3);
    const m = await medidasEscena(page);
    const vols = m.map((o) => Math.round(o.vol)).sort((a, b) => a - b);
    expect(vols).toEqual([1000, 3375, 8000]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
test.describe('Alinear y distribuir', () => {
  for (const girada of [false, true]) test(`los 9 botones con 3 piezas de distinto tamaño (${girada ? 'una girada' : 'sin girar'}): cajas alineadas y un solo paso de deshacer`, async ({ page }) => {
    const errs = await abrirWeb(page);
    const ids = [
      await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 }),
      await crearPrimitiva(page, 'box', 'B', [60, 15, 30], { width: 20, height: 30, depth: 20 }),
      await crearPrimitiva(page, 'box', 'C', [-50, 25, -40], { width: 30, height: 50, depth: 15 }),
    ];
    await page.evaluate((i) => { const s = (window as any).__s.getState(); (window as any).__s.setState({ selectedIds: i }); }, ids);
    if (girada) await page.evaluate((i) => { const s = (window as any).__s.getState(); s.setObjectTransform(i[2], { rotation: [0, 0.6, 0] }); s.commitTransformSnapshot(); }, ids);
    const grid = page.locator('.kura-align-grid button');
    await expect(grid).toHaveCount(9);
    const modos = [['min', 0], ['center', 0], ['max', 0], ['max', 2], ['center', 2], ['min', 2], ['min', 1], ['center', 1], ['max', 1]] as const;
    for (let i = 0; i < 9; i++) {
      const [tipo, eje] = modos[i];
      const n0 = await pasosAtras(page);
      await grid.nth(i).click();
      await page.waitForTimeout(300);
      const m = await medidasEscena(page);
      const v = m.map((o) => (tipo === 'min' ? o.min[eje] : tipo === 'max' ? o.max[eje] : (o.min[eje] + o.max[eje]) / 2));
      expect(Math.max(...v) - Math.min(...v), `botón ${i} ${tipo}${eje}`).toBeLessThan(0.01);
      expect(await pasosAtras(page), `un paso por botón ${i}`).toBeLessThanOrEqual(n0 + 1);
      // los tamaños no cambian
      expect(m.map((o) => Math.round(o.vol)).sort((a, b) => a - b)).toEqual([1000, 12000, 22500]);
    }
    expect(errs).toEqual([]);
  });

  test('alinear con una pieza bloqueada y otra oculta: la bloqueada no se mueve', async ({ page }) => {
    await abrirWeb(page);
    const a = await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 });
    const b = await crearPrimitiva(page, 'box', 'B', [60, 15, 30], { width: 20, height: 30, depth: 20 });
    const c = await crearPrimitiva(page, 'box', 'C', [-50, 25, -40], { width: 30, height: 50, depth: 15 });
    await page.evaluate(([a, b, c]) => { const s = (window as any).__s.getState(); s.updateObjectMeta(b, { locked: true }); s.updateObjectMeta(c, { visible: false }); (window as any).__s.setState({ selectedIds: [a, b, c] }); }, [a, b, c]);
    const antes = await medidasEscena(page);
    const grid = page.locator('.kura-align-grid button');
    if (await grid.count()) await grid.nth(0).click();
    const d = await medidasEscena(page);
    const get = (arr: typeof d, n: string) => arr.find((o) => o.nombre === n)!;
    expect(get(d, 'B').min).toEqual(get(antes, 'B').min);
    console.log('oculta C', get(antes, 'C').min[0], '->', get(d, 'C').min[0], 'A', get(antes, 'A').min[0], '->', get(d, 'A').min[0]);
  });
});
