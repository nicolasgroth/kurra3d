/**
 * @file e2e/qa28-teclado-orden.spec.ts
 * @description QA28 (lote 7, interfaz Clásica, 1024 × 768, solo teclado): orden de Tab y foco visible. Con un cubo en escena,
 * Tab recorre saltos, barra superior, cubo de vistas (una parada), herramientas, escena, visor, inspector y barra de estado en ese orden; cada parada
 * muestra un indicador de foco medible, cabe en la ventana y no está tapada; no hay trampas (el ciclo cierra y Mayús+Tab
 * deshace lo avanzado) ni paradas ocultas o repetidas; la barra de herramientas es una sola parada con flechas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrir1024, activo, enBody, llegarA, nombreActivo, problemaDeDisposicion, sinRuido28, sinScrollHorizontal, type Parada } from './qa28-helpers';

type Region = 'saltos' | 'cubo' | 'barra' | 'herramientas' | 'escena' | 'visor' | 'inspector' | 'estado' | 'otro';

async function region(page: Page): Promise<Region> {
  return page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    if (e.closest('.kura-skip-link')) return 'saltos';
    if (e.closest('.kura-viewcube-keys')) return 'cubo';
    if (e.closest('header')) return 'barra';
    if (e.closest('.kura-tool-rail')) return 'herramientas';
    if (e.closest('footer')) return 'estado';
    const r = e.getBoundingClientRect();
    if (e.closest('aside') && r.x < 300) return 'escena';
    if (r.x >= 700 && r.y > 50 && r.y < 700 && !e.closest('main')) return 'inspector';
    if (e.closest('main') || e.tagName === 'CANVAS') return 'visor';
    return 'otro';
  }) as Promise<Region>;
}

interface Stop extends Parada { region: Region; layout: string; oculto: boolean }

let page: Page;
let errs: string[] = [];
let ciclo: Stop[] = [];
let cerro = false;
let inicioVacio: string[] = [];
let focoTrasCrear: Parada;
let filaActivaTrasCrear = '';

test.describe.configure({ mode: 'serial' });
test.use({ trace: 'off' });
test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000);
  page = await (await browser.newContext({ locale: 'es-CL' })).newPage();
  errs = await abrir1024(page);
  // Sin transiciones: el indicador de foco se mide comparando estilos justo al enfocar y desenfocar.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  // Fase 1, escena vacía y página recién cargada: las tres primeras paradas y crear el cubo solo con teclado.
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); inicioVacio.push((await activo(page)).nombre); }
  await llegarA(page, /^Crear cubo de ejemplo$/, { max: 80 });
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
  await page.waitForTimeout(500);
  focoTrasCrear = await activo(page);
  // La fila activa del árbol (aria-activedescendant) es la pieza recién creada.
  filaActivaTrasCrear = await page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    const id = e.getAttribute('aria-activedescendant');
    return (id && document.getElementById(id)?.textContent?.trim().replace(/\s+/g, ' ')) || '';
  });
  await page.evaluate(() => { const st = (window as any).__s; st.setState({ selectedIds: [st.getState().objects[0].id] }); });
  // Fase 2, con el cubo: el ciclo completo desde el primer enlace de salto (con un objeto el punto de partida de Chrome
  // queda dentro de la lista de escena, así que se parte de ahí a propósito).
  await page.locator('.kura-skip-link').first().focus();
  const vistos = new Set<string>();
  for (let i = 0; i < 160; i++) {
    const a = await activo(page, true);
    const oculto = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      const c = getComputedStyle(e);
      return c.visibility === 'hidden' || c.display === 'none' || parseFloat(c.opacity) === 0 || !!e.closest('[aria-hidden="true"]');
    });
    const s: Stop = { ...a, region: await region(page), layout: await problemaDeDisposicion(page), oculto };
    const clave = `${s.tag}|${s.nombre}|${s.x}|${s.y}`;
    if (i > 0 && s.nombre === ciclo[0].nombre && s.tag === ciclo[0].tag) { cerro = true; break; }
    if (a.tag === 'BODY') { cerro = true; break; }
    if (vistos.has(clave)) { ciclo.push(s); break; }
    vistos.add(clave);
    ciclo.push(s);
    await page.keyboard.press('Tab');
  }
});
test.afterAll(async () => { await page.context().close(); });

test('el ciclo de Tab cierra (sin trampas de foco) y no repite paradas', () => {
  expect(cerro, `Tab no cerró el ciclo en ${ciclo.length} paradas; última: ${ciclo.at(-1)?.nombre}`).toBe(true);
  expect(ciclo.length).toBeGreaterThan(40);
  const claves = ciclo.map((s) => `${s.tag}|${s.nombre}|${s.x}|${s.y}`);
  expect(new Set(claves).size, 'paradas repetidas dentro del ciclo').toBe(claves.length);
});

test('al cargar la página, las tres primeras paradas son los enlaces de salto', () => {
  expect(inicioVacio).toEqual(['Saltar a las herramientas', 'Saltar al visor', 'Saltar al inspector']);
});

// Corregido (QA28-2): al crear el cubo con Enter, el botón del estado vacío desaparece y el foco pasa al árbol de
// escena, con la pieza creada como fila activa.
test('crear el cubo de ejemplo con Enter deja el foco en el árbol de escena, con la pieza creada como fila activa', () => {
  expect(focoTrasCrear.tag, `foco tras crear el cubo: ${focoTrasCrear.nombre}`).not.toBe('BODY');
  expect(focoTrasCrear.rol).toBe('tree');
  expect(filaActivaTrasCrear).toMatch(/Kurra.*30 mm/);
});

test('tras los saltos viene la barra superior', () => {
  expect(ciclo.slice(0, 3).map((s) => s.nombre)).toEqual(['Saltar a las herramientas', 'Saltar al visor', 'Saltar al inspector']);
  const regiones = ciclo.map((s) => s.region);
  const primeraBarra = regiones.indexOf('barra');
  expect(primeraBarra).toBeGreaterThan(2);
  expect(ciclo[primeraBarra].nombre).toMatch(/Versión|Acerca|Importar/);
});

test('el cubo de vistas es una sola parada, justo después de la barra superior', () => {
  const regiones = ciclo.map((s) => s.region);
  expect(regiones.filter((r) => r === 'cubo')).toHaveLength(1);
  expect(regiones.indexOf('cubo')).toBe(regiones.lastIndexOf('barra') + 1);
});

test('las regiones aparecen en orden lógico: barra, herramientas, escena, visor, inspector, estado', () => {
  const orden: Region[] = ['barra', 'herramientas', 'escena', 'visor', 'inspector', 'estado'];
  const primera = orden.map((r) => ciclo.findIndex((s) => s.region === r));
  expect(primera.every((i) => i >= 0), `regiones sin paradas: ${orden.filter((_, k) => primera[k] < 0)}`).toBe(true);
  for (let k = 1; k < primera.length; k++) expect(primera[k], `${orden[k]} antes de ${orden[k - 1]}`).toBeGreaterThan(primera[k - 1]);
  // La barra superior es una sola racha (sin intercalar otras regiones).
  const idx = ciclo.map((s, i) => (s.region === 'barra' ? i : -1)).filter((i) => i >= 0);
  expect(idx.at(-1)! - idx[0] + 1, 'paradas de la barra superior intercaladas con otras regiones').toBe(idx.length);
});

test('cada parada muestra un indicador de foco medible', () => {
  // El árbol de escena (role=tree) marca la fila activa dentro del árbol, no el contenedor: no se mide aquí.
  const sin = ciclo.filter((s) => !s.foco && s.rol !== 'tree').map((s) => `${s.region}: ${s.tag} «${s.nombre}»`);
  expect(sin, `sin indicador de foco:\n${sin.join('\n')}`).toEqual([]);
});

test('cada parada cabe en 1024 × 768 y no está tapada', () => {
  const malas = ciclo.filter((s) => s.layout).map((s) => `${s.region}: ${s.layout}`);
  expect(malas, malas.join('\n')).toEqual([]);
});

// Corregido (QA28-3): el botón de colapsar el inspector ya no tapa el centro del separador «Ancho del panel».
test('el separador «Ancho del panel» no queda tapado por el botón de colapsar el inspector', () => {
  const malas = ciclo.filter((s) => /Ancho del panel/.test(s.layout)).map((s) => s.layout);
  expect(malas, malas.join('\n')).toEqual([]);
});

test('ninguna parada es un elemento oculto (visibility, display, opacidad o aria-hidden)', () => {
  const ocultas = ciclo.filter((s) => s.oculto).map((s) => `${s.region}: ${s.tag} «${s.nombre}»`);
  expect(ocultas, ocultas.join('\n')).toEqual([]);
});

test('el documento no tiene scroll horizontal a 1024 px', async () => {
  expect(await sinScrollHorizontal(page)).toBe(true);
});

test('Mayús+Tab deshace lo avanzado (simetría, sin trampas hacia atrás)', async () => {
  await page.getByRole('button', { name: 'Proyecto', exact: false }).first().focus().catch(() => undefined);
  const inicio = await activo(page);
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+Tab');
  const fin = await activo(page);
  expect(`${fin.tag}|${fin.nombre}|${fin.x}|${fin.y}`).toBe(`${inicio.tag}|${inicio.nombre}|${inicio.x}|${inicio.y}`);
});

test('la barra de herramientas es una sola parada y se recorre con flechas, Inicio y Fin', async () => {
  const rail = page.getByRole('toolbar', { name: 'Herramientas' });
  expect(await rail.locator('button[tabindex="0"]').count()).toBe(1);
  await rail.locator('button[tabindex="0"]').focus();
  await page.keyboard.press('Home');
  const primero = await nombreActivo(page);
  await page.keyboard.press('ArrowDown');
  expect(await nombreActivo(page)).not.toBe(primero);
  await page.keyboard.press('End');
  expect(await nombreActivo(page)).toBe('Medir');
  await page.keyboard.press('Home');
  expect(await nombreActivo(page)).toBe(primero);
});

test('Enter y Espacio activan un botón con foco (Seleccionar → Mover) y el foco se mantiene en la barra', async () => {
  const rail = page.getByRole('toolbar', { name: 'Herramientas' });
  await rail.getByRole('button', { name: /^Mover/ }).focus();
  await page.keyboard.press('Enter');
  await expect(rail.getByRole('button', { name: /^Mover/ })).toHaveAttribute('aria-pressed', 'true');
  await rail.getByRole('button', { name: /^Rotar/ }).focus();
  await page.keyboard.press('Space');
  await expect(rail.getByRole('button', { name: /^Rotar/ })).toHaveAttribute('aria-pressed', 'true');
  expect(await region(page)).toBe('herramientas');
  await rail.getByRole('button', { name: /^Seleccionar/ }).focus();
  await page.keyboard.press('Enter');
});

test('separador «Ancho del panel» y botón de colapsar: los dos funcionan con el puntero y con el teclado', async () => {
  const sep = page.getByRole('separator', { name: 'Ancho del panel' });
  const ancho = () => sep.getAttribute('aria-valuenow').then(Number);
  const inicial = await ancho();
  // Puntero: se arrastra desde el centro, que está a la altura del botón.
  const caja = (await sep.boundingBox())!;
  const x = caja.x + caja.width / 2, y = caja.y + caja.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(ancho).toBeGreaterThan(inicial + 20);
  // Teclado: las flechas devuelven el ancho.
  await sep.focus();
  const arrastrado = await ancho();
  await page.keyboard.press('ArrowRight');
  await expect.poll(ancho).toBeLessThan(arrastrado);
  const boton = (n: RegExp) => page.getByRole('button', { name: n });
  await boton(/^Colapsar inspector derecho$/).click();
  await expect(sep).toBeHidden();
  await boton(/^Expandir inspector derecho$/).click();
  await expect(sep).toBeVisible();
  await boton(/^Colapsar inspector derecho$/).focus();
  await page.keyboard.press('Enter');
  await expect(sep).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(sep).toBeVisible();
  expect(await enBody(page)).toBe(false);
});

test('sin errores de consola en el recorrido', () => {
  expect(sinRuido28(errs)).toEqual([]);
});
