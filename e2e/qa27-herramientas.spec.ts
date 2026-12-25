/**
 * @file e2e/qa27-herramientas.spec.ts
 * @description QA independiente de herramientas (lote 7, ronda 2): campos numéricos con expresiones y unidades,
 * módulos, cortador desde imagen, paleta de pintura y asistente de IA sin configurar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrirWeb, pasosAtras, crearPrimitiva } from './qa26-helpers';
import { abrirAcciones } from './acciones-helpers';
import { sinPortada } from './visor-helpers';
import { abrirKuraPorBoton, guardarDescarga, medidasEscena, pngRgba, yaLoGuarde } from './qa26-helpers';

test.setTimeout(90_000);

const insp = (page: Page) => page.locator('#kura-inspector-panel');
const estado = (page: Page) => page.evaluate(() => {
  const s = (window as any).__s.getState();
  const o = s.objects[0];
  return { pos: [...o.position], rot: [...o.rotation], esc: [...o.scale], tris: o.stats?.triangles, unidad: s.unitSystem, n: s.objects.length, past: s.past.length };
});
async function escribir(page: Page, etiqueta: string, texto: string) {
  const c = insp(page).getByLabel(etiqueta, { exact: true });
  await c.click();
  await c.press('Control+A');
  await page.keyboard.type(texto);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
}

async function cubo(page: Page) {
  await abrirWeb(page);
  await crearPrimitiva(page, 'box', 'Cubo', [0, 0, 0], { width: 20, height: 20, depth: 20 });
  await reiniciar(page);
}
const reiniciar = (page: Page) => page.evaluate(() => (window as any).__s.getState().setObjectTransform((window as any).__s.getState().objects[0].id, { position: [7, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, true));

test.describe('1. campos numéricos', () => {
  test('Posición X: expresiones válidas dan el valor en mm, un paso de deshacer y vuelve exacto', async ({ page }) => {
    await cubo(page);
    const validos: Array<[string, number]> = [['10+5', 15], ['2cm', 20], ['1in', 25.4], ['2,5*4', 10], ['(3+2)*2', 10], ['10/4', 2.5], ['-5', -5], ['10mm', 10], ['2.5*4', 10]];
    for (const [txt, esperado] of validos) {
      await reiniciar(page);
      const antes = await estado(page);
      await escribir(page, 'Posición (mm) X', txt);
      const d = await estado(page);
      expect(d.pos[0], txt).toBeCloseTo(esperado, 6);
      expect(d.past - antes.past, `${txt}: un solo paso`).toBe(1);
      await page.evaluate(() => (window as any).__s.getState().undo());
      expect((await estado(page)).pos[0], `${txt}: deshacer`).toBe(7);
    }
  });

  test('Posición X: entradas inválidas no cambian la pieza ni suman pasos', async ({ page }) => {
    await cubo(page);
    for (const txt of ['10/0', 'abc', '', '1e999', '++', '1.234,5', '5 xyz']) {
      const antes = await estado(page);
      await escribir(page, 'Posición (mm) X', txt);
      const d = await estado(page);
      expect(d.pos, txt).toEqual(antes.pos);
      expect(d.past, txt).toBe(antes.past);
    }
  });

  test('Rotación y Escala: expresiones sí, unidades y rangos no', async ({ page }) => {
    await cubo(page);
    const campo = (et: string) => insp(page).getByLabel(et, { exact: true });
    for (const [et, txt, valorCampo, pasos] of [['Rotación (°) Z', '10+5', '15', 1], ['Rotación (°) Z', '2cm', '0', 0], ['Rotación (°) Z', '1e999', '0', 0], ['Escala (×) X', '1+1', '2', 1], ['Escala (×) X', '2,5', '2,5', 1], ['Escala (×) X', '0', '1', 0], ['Escala (×) X', '-1', '1', 0], ['Escala (×) X', '1000000', '1', 0], ['Escala (×) X', '2cm', '1', 0]] as const) {
      await reiniciar(page);
      await page.evaluate(() => (window as any).__s.getState().setObjectTransform((window as any).__s.getState().objects[0].id, { position: [7, 0, 0] }, true));
      const antes = await estado(page);
      await escribir(page, et, txt);
      const d = await estado(page);
      expect(d.past - antes.past, `${et} ${txt}`).toBe(pasos);
      if (pasos === 0) expect(await campo(et).getAttribute('aria-invalid'), `${et} ${txt}: marcado inválido`).toBe('true');
      else expect(await campo(et).inputValue(), `${et} ${txt}`).toBe(valorCampo);
    }
    await reiniciar(page);
    await escribir(page, 'Escala (×) X', '2');
    expect((await estado(page)).esc[0]).toBe(2);
    await page.evaluate(() => (window as any).__s.getState().undo());
    expect((await estado(page)).esc[0]).toBe(1);
  });

  test('app en pulgadas: 10+5 se lee en pulgadas, las unidades se convierten', async ({ page }) => {
    await cubo(page);
    await page.evaluate(() => (window as any).__s.getState().setUnitSystem('in'));
    for (const [txt, mm] of [['10+5', 381], ['1in', 25.4], ['2cm', 20], ['1,5', 38.1], ['1ft', 304.8]] as const) {
      await reiniciar(page);
      await escribir(page, 'Posición (in) X', txt);
      expect((await estado(page)).pos[0], txt).toBeCloseTo(mm, 3);
    }
  });

  test('app en pulgadas: escribir 10mm deja 10 mm (tolerancia 0,001)', async ({ page }) => {
    await cubo(page);
    await page.evaluate(() => (window as any).__s.getState().setUnitSystem('in'));
    await escribir(page, 'Posición (in) X', '10mm');
    expect(Math.abs((await estado(page)).pos[0] - 10)).toBeLessThan(1e-3);
  });
});

async function conmutar(page: Page, modulo: string, activar?: boolean) {
  await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('tab', { name: 'Módulos' }).click();
  const sw = page.getByRole('switch', { name: modulo });
  const on = (await sw.getAttribute('aria-checked')) === 'true';
  if (activar === undefined || on !== activar) await sw.click();
  const dis = await sw.isDisabled();
  const res = { aria: await sw.getAttribute('aria-checked'), disabled: dis };
  await page.keyboard.press('Escape');
  return res;
}
/** Rótulos de todos los ítems de Acciones, abriendo cada submenú. */
const itemsAcciones = async (page: Page): Promise<string[]> => {
  const menu = await abrirAcciones(page);
  const grupos = menu.locator(':scope > .kura-context-subwrap > [aria-haspopup="menu"]');
  const out: string[] = [];
  for (let i = 0; i < await grupos.count(); i++) {
    const g = grupos.nth(i);
    if ((await g.getAttribute('aria-expanded')) !== 'true') await g.click();
    // Por su nombre: el submenú anterior sigue a la vista un momento tras pasar al siguiente grupo.
    const nombre = (await g.locator('.kura-context-label').innerText()).trim();
    const sub = menu.getByRole('menu', { name: nombre, exact: true });
    await expect(sub).toBeVisible();
    out.push(...await sub.getByRole('menuitem').evaluateAll((l) => l.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim())));
  }
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  return out;
};
const paletaOps = async (page: Page, q: string) => {
  await page.keyboard.press('Control+k');
  await page.locator('input[role=combobox]').first().fill(q);
  await page.waitForTimeout(250);
  const ops = await page.locator('[role=listbox][aria-label] [role=option]').allTextContents();
  await page.keyboard.press('Escape');
  return ops;
};

test.describe('2. módulos', () => {
  test('Dividir para imprimir: apagado sale de la paleta y vuelve al encender sin recargar; persiste al recargar', async ({ page }) => {
    await abrirWeb(page, { ancho: 1024, alto: 768 });
    await page.evaluate(() => localStorage.removeItem('kura3d-modules'));
    await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 40, depth: 40 });
    expect((await paletaOps(page, 'dividir')).join('|')).toContain('Dividir para imprimir');
    expect((await conmutar(page, 'Dividir para imprimir', false)).aria).toBe('false');
    expect((await paletaOps(page, 'dividir')).join('|')).not.toContain('Dividir para imprimir');
    await page.reload();
    await page.getByText('Manifold WASM Listo').waitFor({ timeout: 90_000 });
    await sinPortada(page);
    expect((await paletaOps(page, 'dividir')).join('|')).not.toContain('Dividir para imprimir');
    expect((await conmutar(page, 'Dividir para imprimir', true)).aria).toBe('true');
    expect((await paletaOps(page, 'dividir')).join('|')).toContain('Dividir para imprimir');
  });

  test('cada módulo apagado sale de Acciones, de la paleta, de la barra y de su tecla; encendido vuelve sin recargar', async ({ page }) => {
    test.setTimeout(420_000);
    const errs = await abrirWeb(page);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 40, depth: 40 });
    await crearPrimitiva(page, 'box', 'Otra', [60, 0, 0], { width: 20, height: 20, depth: 20 });
    const elegir = () => page.evaluate((i) => (window as any).__s.getState().setSelection([i]), id);
    const suelta = () => page.locator('body').click({ position: { x: 4, y: 4 } }).catch(() => undefined);
    const fallos: string[] = [];
    const comprobar = async (modulo: string, accion: string, q: string, esperado: boolean, enAcciones = true) => {
      await elegir();
      if (enAcciones) { const it = await itemsAcciones(page); if (it.some((x) => x.startsWith(accion)) !== esperado) fallos.push(`${modulo}: Acciones ${esperado ? 'no lo ofrece' : 'lo sigue ofreciendo'}`); }
      const p = (await paletaOps(page, q)).join('|');
      if (p.includes(accion) !== esperado) fallos.push(`${modulo}: paleta ${esperado ? 'no lo ofrece' : 'lo sigue ofreciendo'}`);
    };
    // Detallar: experimental, apagado de fábrica.
    await comprobar('Detallar', 'Detallar', 'detallar', false);
    await conmutar(page, 'Detallar', true);
    await comprobar('Detallar', 'Detallar', 'detallar', true);
    await conmutar(page, 'Detallar', false);
    await comprobar('Detallar', 'Detallar', 'detallar', false);
    // Comprobar encaje (en la paleta falta siempre: ya anotado en el tablero, no se exige).
    await elegir();
    expect((await itemsAcciones(page)).some((x) => x.startsWith('Comprobar encaje'))).toBe(true);
    await conmutar(page, 'Comprobar encaje', false);
    await comprobar('Comprobar encaje', 'Comprobar encaje', 'encaje', false);
    await conmutar(page, 'Comprobar encaje', true);
    // Dividir: también su tecla Mayús+C.
    await conmutar(page, 'Dividir para imprimir', false);
    await comprobar('Dividir', 'Dividir para imprimir', 'dividir', false);
    await suelta(); await elegir(); await page.keyboard.press('Shift+C'); await page.waitForTimeout(600);
    if (await page.locator('.kura-split-panel').isVisible().catch(() => false)) fallos.push('Dividir: Mayús+C lo abre apagado');
    if (await page.getByRole('button', { name: 'Dividir para imprimir' }).first().isVisible().catch(() => false)) fallos.push('Dividir: queda un botón a la vista');
    await conmutar(page, 'Dividir para imprimir', true);
    await comprobar('Dividir', 'Dividir para imprimir', 'dividir', true);
    await suelta(); await elegir(); await page.keyboard.press('Shift+C');
    await expect(page.locator('.kura-split-panel')).toBeVisible({ timeout: 15_000 });
    // Apagarlo con su panel abierto no deja un panel muerto.
    await conmutar(page, 'Dividir para imprimir', false);
    await expect(page.locator('.kura-split-panel')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__s.getState().splitPlanPreview?.plan ?? null), 'no queda un plan dibujado en el visor').toBeNull();
    await conmutar(page, 'Dividir para imprimir', true);
    // Vista de corte: botón y tecla X.
    await conmutar(page, 'Vista de corte', false);
    await suelta(); await page.keyboard.press('x'); await page.waitForTimeout(400);
    if (await page.evaluate(() => (window as any).__s.getState().sectionPlane.enabled)) fallos.push('Vista de corte: X la enciende apagada');
    if (await page.getByRole('toolbar', { name: 'Vista' }).getByRole('button', { name: 'Vista de corte', exact: true }).count()) fallos.push('Vista de corte: queda el botón');
    await conmutar(page, 'Vista de corte', true);
    console.log('módulos, diferencias:', JSON.stringify(fallos));
    expect(fallos).toEqual([]);
    expect(errs.filter((e) => !/GL Driver|ReadPixels/.test(e))).toEqual([]);
  });

  test('un .kura con piezas divididas abre igual con Dividir apagado', async ({ page }) => {
    test.setTimeout(240_000);
    const errs = await abrirWeb(page);
    const id = await crearPrimitiva(page, 'box', 'Barra', [0, 0, 0], { width: 300, height: 30, depth: 30 });
    await page.evaluate((i) => (window as any).__s.getState().setSelection([i]), id);
    await page.keyboard.press('Shift+C');
    const b = page.getByRole('button', { name: 'Dividir', exact: true });
    await expect(b).toBeEnabled({ timeout: 60_000 });
    await b.click();
    const datos = () => page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => [o.name, o.metadata?.split?.code ?? null, Math.round(o.stats.volumeMm3), o.position.map((v: number) => +v.toFixed(2))]).sort());
    await expect.poll(async () => (await datos()).length, { timeout: 120_000 }).toBeGreaterThan(1);
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation), { timeout: 60_000 }).toBeNull();
    const antes = await datos();
    const g = await guardarDescarga(page);
    await yaLoGuarde(page);
    await conmutar(page, 'Dividir para imprimir', false);
    await abrirKuraPorBoton(page, { name: g.nombre, mimeType: 'application/octet-stream', buffer: g.bytes });
    const seguir = page.getByRole('button', { name: /No guardar|Descartar/ }).first();
    if (await seguir.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) await seguir.click();
    await expect.poll(async () => (await datos()).length, { timeout: 60_000 }).toBe(antes.length);
    expect(await datos()).toEqual(antes);
    expect(errs.filter((e) => !/GL Driver|ReadPixels/.test(e))).toEqual([]);
  });
});

const IMG = {
  circulo: () => pngRgba(64, 64, (x, y) => ((x - 31.5) ** 2 + (y - 31.5) ** 2 < 20 * 20 ? [0, 0, 0, 255] : [255, 255, 255, 255])),
  cuadrado: () => pngRgba(64, 64, (x, y) => (x > 15 && x < 48 && y > 15 && y < 48 ? [0, 0, 0, 255] : [255, 255, 255, 255])),
  blanco: () => pngRgba(32, 32, () => [255, 255, 255, 255]),
  negro: () => pngRgba(32, 32, () => [0, 0, 0, 255]),
  anillo: () => pngRgba(64, 64, (x, y) => { const d = (x - 31.5) ** 2 + (y - 31.5) ** 2; return d < 24 * 24 && d > 12 * 12 ? [0, 0, 0, 255] : [255, 255, 255, 255]; }),
  dos: () => pngRgba(64, 32, (x, y) => (((x - 14) ** 2 + (y - 16) ** 2 < 100) || ((x - 48) ** 2 + (y - 16) ** 2 < 100) ? [0, 0, 0, 255] : [255, 255, 255, 255])),
  borde: () => pngRgba(64, 64, (x, y) => (x < 40 && y < 40 ? [0, 0, 0, 255] : [255, 255, 255, 255])),
};
async function cortador(page: Page, nombre: string, buffer: Buffer, tipo = 'image/png') {
  await page.evaluate(() => { (window as any).__s.getState().clearScene(); (window as any).__s.getState().setActiveDialog('image'); });
  const dlg = page.getByRole('dialog');
  const ch = page.waitForEvent('filechooser');
  await dlg.getByRole('button', { name: /Elegir imagen/ }).click();
  await (await ch).setFiles({ name: nombre, mimeType: tipo, buffer });
  await dlg.locator('#img-shape-mode').selectOption('cutter');
  return dlg;
}
const num = async (dlg: any, id: string) => parseFloat((await dlg.locator(id).inputValue()).replace(',', '.'));

test.describe('3. cortador desde imagen', () => {
  test('1024x768: círculo y cuadrado: cerrada, ancho pedido, altura base+cuchilla y hueco pasante', async ({ page }) => {
    test.setTimeout(150_000);
    await abrirWeb(page, { ancho: 1024, alto: 768 });
    for (const k of ['circulo', 'cuadrado'] as const) {
      const dlg = await cortador(page, `${k}.png`, IMG[k]());
      const gen = dlg.getByRole('button', { name: /Generar Malla 3D/ });
      await gen.scrollIntoViewIfNeeded();
      const bb = await gen.boundingBox();
      expect(bb && bb.y + bb.height <= 768, `${k}: botón alcanzable a 768 px`).toBeTruthy();
      const ancho = await num(dlg, '#img-w'), base = await num(dlg, '#img-base'), rel = await num(dlg, '#img-relief');
      await gen.click();
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 40_000 }).toBe(1);
      const m = (await medidasEscena(page))[0];
      expect(m.cerrada, k).toBe(true);
      expect(m.max[0] - m.min[0], `${k} ancho`).toBeCloseTo(ancho, 0);
      expect(m.max[1] - m.min[1], `${k} altura`).toBeCloseTo(base + rel, 1);
      const cruces = await page.evaluate(() => {
        const o = (window as any).__s.getState().objects[0];
        const P = o.mesh.positions as ArrayLike<number>, I = o.mesh.indices as ArrayLike<number>;
        let mn = [1e9, 1e9], mx = [-1e9, -1e9];
        for (let i = 0; i < P.length; i += 3) { mn = [Math.min(mn[0], P[i]), Math.min(mn[1], P[i + 2])]; mx = [Math.max(mx[0], P[i]), Math.max(mx[1], P[i + 2])]; }
        const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2;
        let n = 0;
        for (let t = 0; t < I.length; t += 3) {
          const a = [P[I[t] * 3], P[I[t] * 3 + 2]], b = [P[I[t + 1] * 3], P[I[t + 1] * 3 + 2]], c = [P[I[t + 2] * 3], P[I[t + 2] * 3 + 2]];
          const d = (p: number[], q: number[]) => (cx - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (cz - q[1]);
          const d1 = d(a, b), d2 = d(b, c), d3 = d(c, a);
          if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) n++;
        }
        return n;
      });
      expect(cruces, `${k}: rayo vertical por el centro no toca nada (hueco pasante)`).toBe(0);
      await page.screenshot({ path: `.eval-tmp/lote-7-qa2/herramientas/cortador-${k}.png` });
    }
  });

  test('casos límite: anillo, dos figuras, borde, negro, blanco y archivo que no es imagen', async ({ page }) => {
    test.setTimeout(170_000);
    await abrirWeb(page);
    for (const k of ['anillo', 'dos', 'borde'] as const) {
      const dlg = await cortador(page, `${k}.png`, IMG[k]());
      const ancho = await num(dlg, '#img-w');
      await dlg.getByRole('button', { name: /Generar Malla 3D/ }).click();
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 40_000 }).toBeGreaterThan(0);
      const ms = await medidasEscena(page);
      console.log('cortador', k, ms.map((m) => `ancho ${(m.max[0] - m.min[0]).toFixed(2)} (pedido ${ancho}) cerrada ${m.cerrada} vol ${Math.round(m.vol)}`).join(' | '));
      for (const m of ms) { expect(m.cerrada, k).toBe(true); expect(m.vol, k).toBeGreaterThan(0); }
      expect(Math.max(...ms.map((m) => m.max[0] - m.min[0])), `${k}: ancho pedido`).toBeCloseTo(ancho, 0);
    }
    const dn = await cortador(page, 'negro.png', IMG.negro());
    await dn.getByRole('button', { name: /Generar Malla 3D/ }).click();
    await page.waitForTimeout(4000);
    const nNegro = await page.evaluate(() => (window as any).__s.getState().objects.length);
    const avisoNegro = (await page.locator('[role=alert],[role=status],.kura-toast').allInnerTexts()).join('|');
    console.log('negro entero: objetos', nNegro, 'aviso', avisoNegro);
    expect(nNegro > 0 || avisoNegro.length > 0, 'imagen toda negra: crea pieza o avisa').toBe(true);
    await page.keyboard.press('Escape');
    const dlg = await cortador(page, 'blanco.png', IMG.blanco());
    await dlg.getByRole('button', { name: /Generar Malla 3D/ }).click();
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(0);
    await expect(page.getByText(/No se detectó ninguna figura/).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(() => (window as any).__s.getState().setActiveDialog('image'));
    const d2 = page.getByRole('dialog');
    const ch = page.waitForEvent('filechooser');
    await d2.getByRole('button', { name: /Elegir imagen/ }).click();
    await (await ch).setFiles({ name: 'falso.png', mimeType: 'image/png', buffer: Buffer.from('esto no es una imagen') });
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(0);
    console.log('falso.png: dialogo', (await d2.innerText().catch(() => 'cerrado')).replace(/\n/g, ' ').slice(0, 200));
  });
});

test.describe('5. asistente de IA sin configurar', () => {
  test('local: sin peticiones externas, órdenes locales se aplican y se deshacen, sinsentido no cambia nada', async ({ page }) => {
    test.setTimeout(150_000);
    const externas: string[] = [];
    page.on('request', (r) => { const u = r.url(); if (!/^(data:|blob:|about:)/.test(u) && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u)) externas.push(u); });
    await abrirWeb(page);
    await page.evaluate(() => (window as any).__s.getState().setAiDrawerOpen(true));
    const drawer = page.getByRole('complementary', { name: /Asistente IA/ });
    await expect(drawer).toBeVisible();
    const caja = drawer.getByRole('textbox').first();
    const enviar = async (txt: string) => { await caja.fill(txt); await caja.press('Enter'); await page.waitForTimeout(1800); };
    const estadoIA = () => page.evaluate(() => { const s = (window as any).__s.getState(); return { n: s.objects.length, past: s.past.length, dim: s.objects[0] ? [...s.objects[0].stats.boundingBoxMm ?? []] : [] }; });
    await enviar('');
    expect((await estadoIA()).n).toBe(0);
    await enviar('asdf qwerty zzz');
    expect((await estadoIA()).n).toBe(0);
    await enviar('crea un cubo de 20');
    const a = await estadoIA();
    expect(a.n).toBe(1);
    const m = (await medidasEscena(page))[0];
    expect([m.max[0] - m.min[0], m.max[1] - m.min[1], m.max[2] - m.min[2]].map((v) => +v.toFixed(2))).toEqual([20, 20, 20]);
    await enviar('xyzzy plugh');
    expect((await estadoIA()).past).toBe(a.past);
    // orden destructiva sin nombrar pieza
    await enviar('borra todo');
    const txt = await drawer.innerText();
    expect(txt).toMatch(/¿Aplico «borrar»/);
    expect((await estadoIA()).n, 'pide confirmación sin borrar').toBe(1);
    await enviar('no');
    expect((await estadoIA()).n, '«no» cancela').toBe(1);
    await page.evaluate(() => (window as any).__s.getState().setAiDrawerOpen(false));
    await page.evaluate(() => (window as any).__s.getState().undo());
    expect((await estadoIA()).n, 'el cubo del asistente se deshace').toBe(0);
    expect(externas).toEqual([]);
  });
});

test.describe('4. paleta de pintura', () => {
  test('agregar color, pintar, editar la muestra no cambia lo pintado, persiste al recargar', async ({ page }) => {
    test.setTimeout(150_000);
    await abrirWeb(page);
    await page.evaluate(() => { localStorage.removeItem('kura3d-paint-palette'); (window as any).__s.getState().createStarterCube(); });
    await page.evaluate(() => (window as any).__s.getState().setActiveTool('paint'));
    const panel = page.locator('#kura-inspector-panel');
    const muestras = panel.locator('[data-swatch]');
    const n0 = await muestras.count();
    await page.evaluate(() => (window as any).__s.getState().setPaintSettings({ paintColor: '#123456' }));
    await panel.locator('.kura-palette-add').click();
    await expect(panel.locator('[data-swatch="#123456"]')).toHaveCount(1);
    expect(await muestras.count()).toBe(n0 + 1);
    // repetido no se duplica
    await panel.locator('.kura-palette-add').click({ force: true });
    expect(await muestras.count()).toBe(n0 + 1);
    // pintar con ese color y leer las caras
    await panel.locator('[data-swatch="#123456"]').click();
    await page.evaluate(() => { const s = (window as any).__s.getState(); s.paintObjectSurface(s.objects[0].id, null, null, 'whole'); });
    const col = () => page.evaluate(() => { const o = (window as any).__s.getState().objects[0]; return { color: o.color, caras: [...new Set((o.faceColors ?? []).map((c: string) => c.toLowerCase()))] }; });
    const pintado = await col();
    console.log('pintado', JSON.stringify(pintado));
    expect([pintado.color.toLowerCase(), ...pintado.caras]).toContain('#123456');
    // editar la muestra no cambia lo ya pintado
    await panel.locator('[data-swatch="#123456"]').click({ button: 'right' });
    await panel.getByRole('dialog').locator('input[type="color"]').fill('#abcdef');
    await expect(panel.locator('[data-swatch="#abcdef"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    expect(await col(), 'editar la paleta no repinta').toEqual(pintado);
    // persiste
    await page.reload();
    await page.getByText('Manifold WASM Listo').waitFor({ timeout: 90_000 });
    await page.evaluate(async () => { (window as any).__s = (await import('/src/store/useKuraStore.ts')).useKuraStore; (window as any).__s.getState().createStarterCube(); (window as any).__s.getState().setActiveTool('paint'); });
    await expect(page.locator('#kura-inspector-panel [data-swatch="#abcdef"]')).toHaveCount(1);
  });
});

test('2. módulos: cada interruptor alterna y vuelve, y con Dividir apagado sus tres formas quedan apagadas y bloqueadas', async ({ page }) => {
  test.setTimeout(150_000);
  const errs = await abrirWeb(page, { ancho: 1024, alto: 768 });
  await page.evaluate(() => localStorage.removeItem('kura3d-modules'));
  await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('tab', { name: 'Módulos' }).click();
  const sws = page.getByRole('switch');
  const n = await sws.count();
  expect(n).toBe(7);
  const nombres = await sws.evaluateAll((l) => l.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim()));
  for (let i = 0; i < n; i++) {
    const sw = sws.nth(i);
    const antes = await sw.getAttribute('aria-checked');
    await sw.click();
    const despues = await sw.getAttribute('aria-checked');
    expect(despues, `${nombres[i]}: alterna`).not.toBe(antes);
    await sw.click();
    expect(await sw.getAttribute('aria-checked'), `${nombres[i]}: vuelve`).toBe(antes);
  }
  // Dividir apagado con los experimentales dependientes encendidos: ¿queda alguno activo y huérfano?
  await page.getByRole('switch', { name: 'Dividir para imprimir' }).click();
  const estados: string[] = [];
  for (const l of ['Cortes a mano', 'Por las partes', 'Por zonas', 'Detallar']) {
    const sw = page.getByRole('switch', { name: l });
    if (await sw.isEnabled()) await sw.click({ timeout: 3000 }).catch(() => undefined);
    estados.push(`${l}=${await sw.getAttribute('aria-checked')}/${(await sw.isDisabled()) ? 'bloqueado' : 'libre'}`);
  }
  console.log('con Dividir apagado:', estados.join(' ; '));
  expect(estados.slice(0, 3).every((e) => e.endsWith('false/bloqueado')), 'los tres dependientes de Dividir quedan apagados y bloqueados').toBe(true);
  await page.keyboard.press('Escape');
  expect(errs.filter((e) => !/GL Driver|ReadPixels/.test(e))).toEqual([]);
});
