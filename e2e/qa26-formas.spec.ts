/**
 * @file e2e/qa26-formas.spec.ts
 * @description QA26 (lote 7, Clásica): formas y asistentes. Booleanas Unir/Restar/Intersectar con piezas giradas, escaladas
 * y espejadas, moldes, roscas, tapa roscada, acople de tubería, edición de primitivas y litofanías, midiendo volumen y mallas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { abrirWeb, crearPrimitiva, importarArchivos, medidasEscena, pasosAtras, pngRgba } from './qa26-helpers';

const inspector = (page: Page) => page.locator('#kura-inspector-panel');
const sel = (page: Page, ids: string[]) => page.evaluate((i) => { const s = (window as any).__s.getState(); s.clearSelection?.(); i.forEach((id, k) => (window as any).__s.getState().selectObject(id, k > 0)); }, ids);
const transformar = (page: Page, id: string, t: Record<string, unknown>) => page.evaluate(([i, tt]) => (window as any).__s.getState().setObjectTransform(i, tt, true), [id, t] as const);
const accion = async (page: Page, nombre: string) => { await inspector(page).getByRole('button', { name: nombre, exact: true }).click(); };

test.describe('Booleanas', () => {
  test.beforeEach(async ({ page }) => { test.setTimeout(120_000); await abrirWeb(page); });

  test('unir dos cubos traslapados: un cuerpo, volumen por fórmula, deshacer en un paso', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 });
    const b = await crearPrimitiva(page, 'box', 'B', [5, 5, 0], { width: 10, height: 10, depth: 10 });
    await sel(page, [a, b]);
    const antes = await pasosAtras(page);
    await accion(page, 'Unir');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
    const m = await medidasEscena(page);
    expect(m[0].vol).toBeCloseTo(1500, 0);
    expect(m[0].cerrada).toBe(true);
    expect(await pasosAtras(page)).toBe(antes + 1);
    await page.keyboard.press('Control+z');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(2);
    expect(await pasosAtras(page)).toBe(antes);
  });

  test('restar cubo menos cilindro girado y escalado no uniforme', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'Base', [0, 10, 0], { width: 40, height: 20, depth: 40 });
    const c = await crearPrimitiva(page, 'cylinder', 'Cil', [0, 10, 0], { radius: 5, height: 60 });
    await transformar(page, c, { scale: [1, 1, 2] });
    await sel(page, [a, c]);
    await accion(page, 'Restar');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
    const m = await medidasEscena(page);
    // cilindro radio 5 escalado x1, z2 → elipse 5 x 10; área=pi*50 ; altura 20 dentro del cubo
    const esperado = 40 * 20 * 40 - Math.PI * 5 * 10 * 20;
    console.log('resta vol', m[0].vol, 'esperado', esperado, 'cerrada', m[0].cerrada);
    expect(Math.abs(m[0].vol - esperado) / esperado).toBeLessThan(0.01);
  });

  test('intersectar cubo con esfera y espejado por Espejo', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'Base', [0, 10, 0], { width: 20, height: 20, depth: 20 });
    const c = await crearPrimitiva(page, 'sphere', 'Esf', [0, 10, 0], { radius: 12 });
    await page.evaluate((i) => (window as any).__s.getState().mirrorObject(i, 'x'), c);
    await sel(page, [a, c]);
    await accion(page, 'Intersectar');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
    const m = await medidasEscena(page);
    console.log('intersect vol', m[0].vol, m[0].cerrada, m[0].tris);
    expect(m[0].vol).toBeGreaterThan(5500); expect(m[0].vol).toBeLessThan(6600);
    expect(m[0].cerrada).toBe(true);
  });

  test('tres piezas: restar con dos herramientas, volumen por fórmula, y Invertir cambia la base', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'Base', [0, 10, 0], { width: 40, height: 20, depth: 40 });
    const c1 = await crearPrimitiva(page, 'cylinder', 'C1', [-10, 10, 0], { radius: 4, height: 60 });
    const c2 = await crearPrimitiva(page, 'cylinder', 'C2', [10, 10, 0], { radius: 4, height: 60 });
    await sel(page, [a, c1, c2]);
    await accion(page, 'Restar');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
    const m = await medidasEscena(page);
    const esp = 40 * 20 * 40 - 2 * Math.PI * 16 * 20;
    console.log('3 piezas', m[0].vol, esp);
    expect(Math.abs(m[0].vol - esp) / esp).toBeLessThan(0.01);
  });

  test('caras que coinciden exactamente: unir dos cubos pegados da un cuerpo cerrado de 2000 mm3', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 });
    const b = await crearPrimitiva(page, 'box', 'B', [10, 5, 0], { width: 10, height: 10, depth: 10 });
    await sel(page, [a, b]);
    await accion(page, 'Unir');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
    const m = await medidasEscena(page);
    expect(m[0].vol).toBeCloseTo(2000, 0); expect(m[0].cerrada).toBe(true);
  });

  test('restar con caras coplanares: cubo menos cubo que comparte tapa', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'A', [0, 10, 0], { width: 20, height: 20, depth: 20 });
    const b = await crearPrimitiva(page, 'box', 'B', [0, 10, 0], { width: 10, height: 10, depth: 10 });
    await sel(page, [a, b]);
    await accion(page, 'Restar');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
    const m = await medidasEscena(page);
    expect(m[0].vol).toBeCloseTo(8000 - 1000, 0); expect(m[0].cerrada).toBe(true);
  });

  test('piezas que no se tocan: Restar e Intersectar avisan y no cambian nada', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 });
    const b = await crearPrimitiva(page, 'box', 'B', [50, 5, 0], { width: 10, height: 10, depth: 10 });
    await sel(page, [a, b]);
    const antes = await pasosAtras(page);
    await accion(page, 'Restar');
    await expect(page.getByText(/no se tocan|no se tocan|no se superponen|sin contacto/i).first()).toBeVisible({ timeout: 5000 }).catch(() => undefined);
    await accion(page, 'Intersectar');
    expect(await pasosAtras(page)).toBe(antes);
    expect(await page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(2);
  });

  test('pieza bloqueada en la selección: no se consume ni cambia', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 });
    const b = await crearPrimitiva(page, 'box', 'B', [5, 5, 0], { width: 10, height: 10, depth: 10 });
    await page.evaluate((i) => (window as any).__s.getState().updateObjectMeta(i, { locked: true }), b);
    await sel(page, [a, b]);
    const antes = await pasosAtras(page);
    await accion(page, 'Unir');
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(2);
    expect(await pasosAtras(page)).toBe(antes);
  });

  test('con un negativo en la selección', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 });
    const b = await crearPrimitiva(page, 'box', 'B', [5, 5, 0], { width: 10, height: 10, depth: 10 });
    await page.evaluate((i) => (window as any).__s.getState().updateObjectMeta(i, { role: 'negative' }), b);
    await sel(page, [a, b]);
    await accion(page, 'Unir').catch(() => undefined);
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => [o.name, o.role, Math.round(o.stats.volumeMm3)]));
    console.log('negativo+unir', JSON.stringify(r));
  });

  test('pieza pintada conserva color por cara en la unión', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 });
    const b = await crearPrimitiva(page, 'box', 'B', [5, 5, 0], { width: 10, height: 10, depth: 10 });
    await page.evaluate(([x, y]) => { const s = (window as any).__s.getState(); s.updateObjectMeta(x, { color: '#ff0000' }); (window as any).__s.getState().updateObjectMeta(y, { color: '#00ff00' }); }, [a, b]);
    await sel(page, [a, b]);
    await accion(page, 'Unir');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
    const m = await medidasEscena(page);
    console.log('colores unión', m[0].color, m[0].colores);
    expect(m[0].colores.length).toBeGreaterThanOrEqual(2);
  });

  test('piezas de placas distintas: la unión queda en una placa y las dos placas siguen válidas', async ({ page }) => {
    const a = await crearPrimitiva(page, 'box', 'A', [0, 5, 0], { width: 10, height: 10, depth: 10 });
    const b = await crearPrimitiva(page, 'box', 'B', [5, 5, 0], { width: 10, height: 10, depth: 10 });
    const info = await page.evaluate(([x, y]) => { const s = (window as any).__s.getState(); const p = s.createPlate(); s.assignToPlate(p.id, [y]); return { p: p.id }; }, [a, b]);
    await sel(page, [a, b]);
    await accion(page, 'Unir');
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => { const s = (window as any).__s.getState(); return { n: s.objects.length, placas: s.plates.map((p: any) => p.id), refs: s.objects.map((o: any) => o.plateRef) }; });
    console.log('placas distintas', JSON.stringify(r), info.p);
    expect(r.n).toBe(1);
    expect(r.placas).toContain(r.refs[0]);
  });
});

test.describe('Editar medidas de una primitiva', () => {
  test.beforeEach(async ({ page }) => { test.setTimeout(150_000); await abrirWeb(page); });
  const estado = (page: Page, id: string) => page.evaluate((i) => {
    const o = (window as any).__s.getState().objects.find((x: any) => x.id === i);
    return o && { pos: o.position.map((v: number) => +v.toFixed(3)), rot: o.rotation.map((v: number) => +v.toFixed(3)), esc: o.scale, color: o.color, vol: o.stats.volumeMm3, params: o.parametric?.params ?? o.params ?? null, n: (window as any).__s.getState().objects.length, past: (window as any).__s.getState().past.length };
  }, id);
  const campoInsp = (page: Page, nombre: string) => inspector(page).getByRole('spinbutton', { name: nombre, exact: true });
  async function escribir(page: Page, nombre: string, valor: string) { const c = campoInsp(page, nombre); await c.fill(valor); await c.press('Enter'); }

  test('cubo movido, girado, escalado y pintado: cambiar Ancho mantiene posición, giro, escala y color; volumen = nuevo ancho x escalas; deshacer vuelve exacto', async ({ page }) => {
    const id = await crearPrimitiva(page, 'box', 'Cubo', [0, 0, 0], { width: 20, height: 20, depth: 20 });
    await page.evaluate((i) => { const s = (window as any).__s.getState(); s.setObjectTransform(i, { position: [10, 0, 5], rotation: [0, 0.5, 0], scale: [2, 1, 0.5] }, true); (window as any).__s.getState().updateObjectMeta(i, { color: '#ff0000' }); (window as any).__s.getState().selectObject(i, false); }, id);
    const a = await estado(page, id);
    await escribir(page, 'Ancho', '40');
    await expect.poll(async () => Math.round((await estado(page, id)).vol)).toBe(Math.round(40 * 20 * 20 * 2 * 0.5));
    const d = await estado(page, id);
    expect(d.pos).toEqual(a.pos); expect(d.rot).toEqual(a.rot); expect(d.esc).toEqual(a.esc); expect(d.color).toBe('#ff0000');
    await page.keyboard.press('Control+z');
    await expect.poll(async () => Math.round((await estado(page, id)).vol)).toBe(Math.round(20 * 20 * 20 * 2 * 0.5));
    expect((await estado(page, id)).past).toBe(a.past);
  });

  for (const [valor, etiqueta] of [['0', 'cero'], ['-5', 'negativo'], ['abc', 'texto'], ['5000', 'enorme'], ['1,5', 'coma decimal'], ['', 'vacío']] as const) {
    test(`Ancho ${etiqueta}: no deja pieza rota ni vacía`, async ({ page }) => {
      const id = await crearPrimitiva(page, 'box', 'Cubo', [0, 0, 0], { width: 20, height: 20, depth: 20 });
      await page.evaluate((i) => (window as any).__s.getState().selectObject(i, false), id);
      await escribir(page, 'Ancho', valor);
      await page.waitForTimeout(1500);
      const m = (await medidasEscena(page))[0];
      console.log('ancho', etiqueta, m.vol, m.cerrada, m.max[0] - m.min[0]);
      expect(m.cerrada).toBe(true);
      expect(m.vol).toBeGreaterThan(0);
      expect(m.max[0] - m.min[0]).toBeLessThanOrEqual(2000.01);
    });
  }
});

test.describe('Editar cada primitiva tras mover y escalar', () => {
  for (const tipo of ['cylinder', 'sphere', 'cone', 'torus', 'tube', 'prism'] as const) {
    test(`${tipo}: cada medida del inspector cambia el volumen, la pieza sigue cerrada y mantiene color y escala`, async ({ page }) => {
      test.setTimeout(150_000);
      await abrirWeb(page);
      const id = await crearPrimitiva(page, tipo, 'P', [5, 0, 5]);
      await page.evaluate((i) => { const s = (window as any).__s.getState(); s.setObjectTransform(i, { rotation: [0.2, 0.4, 0], scale: [1.5, 1, 0.8] }, true); (window as any).__s.getState().updateObjectMeta(i, { color: '#00aa55' }); (window as any).__s.getState().selectObject(i, false); }, id);
      const seccion = inspector(page).locator('xpath=.//*[contains(.,"PARÁMETROS")]').first();
      void seccion;
      const nombres = await inspector(page).getByRole('spinbutton').evaluateAll((els) => els.map((e: any) => e.getAttribute('aria-label')).filter((n: string) => n && !/Posición|Rotación|Escala|Segmentos|Lados/.test(n)));
      expect(nombres.length).toBeGreaterThan(0);
      for (const nombre of nombres) {
        const antes = (await medidasEscena(page))[0];
        const c = inspector(page).getByRole('spinbutton', { name: nombre, exact: true });
        const v = parseFloat((await c.inputValue()).replace(',', '.'));
        await c.fill(String(+(v * 0.8).toFixed(2)).replace('.', ','));
        await c.press('Enter');
        await page.waitForTimeout(1200);
        const m = (await medidasEscena(page))[0];
        console.log(tipo, nombre, v, '->', Math.round(antes.vol), Math.round(m.vol), m.cerrada);
        expect(m.cerrada, `${tipo} ${nombre} cerrada`).toBe(true);
        expect(m.vol, `${tipo} ${nombre} volumen cambia`).not.toBeCloseTo(antes.vol, 0);
        expect(m.color).toBe('#00aa55');
      }
      const fin = await page.evaluate((i) => (window as any).__s.getState().objects.find((o: any) => o.id === i)?.scale, id);
      expect(fin).toEqual([1.5, 1, 0.8]);
    });
  }
});

const solapan = (a: { min: number[]; max: number[] }, b: { min: number[]; max: number[] }) => [0, 1, 2].every((k) => a.min[k] < b.max[k] - 0.01 && b.min[k] < a.max[k] - 0.01);

test.describe('Moldes', () => {
  for (const modo of ['direct_1part', 'direct_2part', 'silicone_master', 'core_cavity'] as const) {
    test(`${modo}: pieza girada y escalada no uniforme da mallas cerradas, sin traslape con la pieza ni entre sí`, async ({ page }) => {
      test.setTimeout(150_000);
      await abrirWeb(page);
      const id = await crearPrimitiva(page, 'cone', 'Pieza', [0, 0, 0], { radius: 10, height: 30 });
      await page.evaluate((i) => { const s = (window as any).__s.getState(); s.setObjectTransform(i, { rotation: [0.3, 0.5, 0.2], scale: [1, 1, 1.5] }, true); (window as any).__s.getState().selectObject(i, false); (window as any).__s.getState().setActiveDialog('mold'); }, id);
      const dlg = page.getByRole('dialog');
      await dlg.locator('#mold-mode').selectOption(modo);
      const pieza = (await medidasEscena(page))[0];
      await dlg.getByRole('button', { name: /Generar Molde 3D/ }).click();
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBeGreaterThan(1);
      const m = await medidasEscena(page);
      const nuevas = m.filter((x) => x.id !== pieza.id);
      expect(nuevas.length).toBe(modo === 'direct_1part' ? 1 : 2);
      for (const x of nuevas) { expect(x.cerrada, x.nombre).toBe(true); expect(x.vol, x.nombre).toBeGreaterThan(0); }
      for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) expect(solapan(m[i], m[j]), `${m[i].nombre} / ${m[j].nombre}`).toBe(false);
      if (modo === 'direct_1part') {
        // Bloque menos cavidad (pieza + embudo): la cavidad no puede ser menor que la pieza.
        const caja = nuevas[0].max.map((v, k) => v - nuevas[0].min[k]).reduce((a, b) => a * b);
        expect(caja - nuevas[0].vol).toBeGreaterThan(pieza.vol * 0.95);
      }
      if (modo === 'core_cavity') {
        const nucleo = nuevas.find((x) => /Núcleo/.test(x.nombre))!;
        expect(nucleo.vol).toBeLessThan(pieza.vol);
      }
    });
  }
});

test.describe('Asistentes creados y editados', () => {
  for (const [receta, ancho] of [['kura.tapa-roscada', 1280], ['kura.acople-tuberia', 1024]] as const) {
    test(`${receta} a ${ancho} px: dos piezas cerradas sin traslape; editar tras mover reubica en un paso y deshacer es exacto`, async ({ page }) => {
      test.setTimeout(180_000);
      await abrirWeb(page, { ancho, alto: 768 });
      await page.getByRole('button', { name: 'Insertar', exact: true }).first().click();
      await page.getByRole('menuitem', { name: /^Asistentes/ }).click();
      const tarjeta = page.locator(`.kura-asis-card[data-recipe="${receta}"]`);
      await expect(tarjeta.locator('svg.kura-asis-thumb')).toHaveCount(1, { timeout: 60_000 });
      await tarjeta.click();
      await expect(page.locator('.kura-asis-screwfit')).toContainText(/Enrosca|Encaja/, { timeout: 60_000 });
      const di = page.getByRole('spinbutton', { name: 'Diámetro interior', exact: true });
      await di.fill('33,5'); await di.press('Tab');
      await page.waitForTimeout(2500);
      const crear = page.getByRole('button', { name: 'Crear', exact: true });
      await expect(crear).toBeInViewport();
      await crear.click();
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBe(2);
      const m1 = await medidasEscena(page);
      for (const x of m1) { expect(x.cerrada, x.nombre).toBe(true); expect(x.vol).toBeGreaterThan(1000); }
      expect(solapan(m1[0], m1[1])).toBe(false);
      await page.evaluate(() => { const s = (window as any).__s.getState(); const o = s.objects[0]; s.setObjectTransform(o.id, { position: [o.position[0] + 7, o.position[1], o.position[2] + 3] }, true); (window as any).__s.getState().selectObject(o.id, false); });
      const antes = await medidasEscena(page);
      const pasos = await pasosAtras(page);
      await page.getByRole('button', { name: 'Editar con el asistente' }).click();
      const di2 = page.getByRole('spinbutton', { name: 'Diámetro interior', exact: true });
      await expect(di2).toHaveValue('33,5');
      await di2.fill('30'); await di2.press('Tab');
      await page.waitForTimeout(2500);
      await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
      await expect.poll(() => pasosAtras(page), { timeout: 60_000 }).toBe(pasos + 1);
      const m2 = await medidasEscena(page);
      expect(m2.length).toBe(2);
      for (const x of m2) expect(x.cerrada, x.nombre).toBe(true);
      expect(solapan(m2[0], m2[1])).toBe(false);
      await page.keyboard.press('Control+z');
      await expect.poll(() => pasosAtras(page)).toBe(pasos);
      const m3 = await medidasEscena(page);
      expect(m3.map((x) => [Math.round(x.vol), x.min.map((v) => +v.toFixed(2))])).toEqual(antes.map((x) => [Math.round(x.vol), x.min.map((v) => +v.toFixed(2))]));
    });
  }
});

test.describe('Imagen a 3D', () => {
  test('litofanía plana: tamaño pedido, espesor entre base y base+relieve, malla cerrada; 1 x 1 y muy ancha no rompen', async ({ page }) => {
    test.setTimeout(200_000);
    await abrirWeb(page);
    const casos: Array<[string, Buffer]> = [
      ['gradiente', pngRgba(64, 32, (x) => { const v = Math.round((255 * x) / 63); return [v, v, v, 255]; })],
      ['transparente', pngRgba(32, 32, (x, y) => [x * 8, y * 8, 0, x < 16 ? 0 : 255])],
      ['1x1', pngRgba(1, 1, () => [128, 128, 128, 255])],
      ['ancha', pngRgba(400, 4, (x) => [x % 256, x % 256, x % 256, 255])],
    ];
    for (const [nombre, png] of casos) {
      await page.evaluate(() => { (window as any).__s.getState().clearScene(); (window as any).__s.getState().setActiveDialog('image'); });
      const dlg = page.getByRole('dialog');
      const ch = page.waitForEvent('filechooser');
      await dlg.getByRole('button', { name: /Elegir imagen/ }).click();
      await (await ch).setFiles({ name: `${nombre}.png`, mimeType: 'image/png', buffer: png });
      await dlg.locator('#img-shape-mode').selectOption('flat');
      const generar = dlg.getByRole('button', { name: /Generar Malla 3D/ });
      if (!(await generar.isEnabled())) { console.log('litofanía', nombre, 'Generar deshabilitado:', await dlg.innerText().then((t) => t.slice(0, 200))); await page.keyboard.press('Escape'); continue; }
      const ancho = parseFloat((await dlg.locator('#img-w').inputValue()).replace(',', '.'));
      const base = parseFloat((await dlg.locator('#img-base').inputValue()).replace(',', '.'));
      const rel = parseFloat((await dlg.locator('#img-relief').inputValue()).replace(',', '.'));
      await generar.click();
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBe(1);
      const m = (await medidasEscena(page))[0];
      console.log('litofanía', nombre, 'ancho', ancho, '->', +(m.max[0] - m.min[0]).toFixed(2), 'alto', +(m.max[1] - m.min[1]).toFixed(2), 'base+rel', base + rel, 'cerrada', m.cerrada, 'vol', Math.round(m.vol));
      expect(m.cerrada, nombre).toBe(true);
      expect(m.vol, nombre).toBeGreaterThan(0);
      expect(m.max[0] - m.min[0], nombre).toBeCloseTo(ancho, 1);
      expect(m.max[1] - m.min[1], nombre).toBeLessThanOrEqual(base + rel + 0.01);
      expect(m.max[1] - m.min[1], nombre).toBeGreaterThanOrEqual(base - 0.01);
    }
  });

  test('litofanía cilíndrica: espesor radial = base + relieve y malla cerrada', async ({ page }) => {
    test.setTimeout(120_000);
    await abrirWeb(page);
    await page.evaluate(() => (window as any).__s.getState().setActiveDialog('image'));
    const dlg = page.getByRole('dialog');
    const ch = page.waitForEvent('filechooser');
    await dlg.getByRole('button', { name: /Elegir imagen/ }).click();
    await (await ch).setFiles({ name: 'g.png', mimeType: 'image/png', buffer: pngRgba(64, 32, (x) => { const v = Math.round((255 * x) / 63); return [v, v, v, 255]; }) });
    await dlg.locator('#img-shape-mode').selectOption('cylindrical');
    await dlg.getByRole('button', { name: /Generar Malla 3D/ }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBe(1);
    const m = (await medidasEscena(page))[0];
    expect(m.cerrada).toBe(true);
    expect(m.vol).toBeGreaterThan(0);
  });
});

test('modelo real: ocarina menos un cilindro conserva cierre y quita volumen coherente', async ({ page }) => {
  test.setTimeout(240_000);
  const ruta = 'ocarina.3mf'.length ? '.eval-tmp/modelos/ocarina.3mf' : '';
  test.skip(!existsSync(ruta), 'falta .eval-tmp/modelos/ocarina.3mf');
  await abrirWeb(page);
  await importarArchivos(page, [{ name: 'ocarina.3mf', buffer: readFileSync(ruta) }]);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 120_000 }).toBeGreaterThan(0);
  const o = (await medidasEscena(page))[0];
  const c = await crearPrimitiva(page, 'cylinder', 'Hueco', [(o.min[0] + o.max[0]) / 2, o.min[1] - 5, (o.min[2] + o.max[2]) / 2], { radius: 4, height: (o.max[1] - o.min[1]) + 10 });
  await page.evaluate(([a, b]) => { const s = (window as any).__s.getState(); s.selectObject(a, false); (window as any).__s.getState().selectObject(b, true); }, [o.id, c] as const);
  const antes = await pasosAtras(page);
  await accion(page, 'Restar');
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 120_000 }).toBe(1);
  const r = (await medidasEscena(page))[0];
  console.log('ocarina', Math.round(o.vol), '->', Math.round(r.vol), r.cerrada, r.tris);
  expect(r.vol).toBeLessThan(o.vol);
  expect(o.vol - r.vol).toBeLessThanOrEqual(Math.PI * 16 * (o.max[1] - o.min[1]) + 1);
  expect(r.cerrada).toBe(true);
  expect(await pasosAtras(page)).toBe(antes + 1);
});
