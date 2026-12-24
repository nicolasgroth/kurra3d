/**
 * @file e2e/foco-recientes.spec.ts
 * @description Verifica el historial al reimportar y el guardado de modelos entre pestañas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { importarStl, stlCubes } from './ux-escena-helpers';
import { abrir, pasos, volumen } from './qa25a-helpers';

test.use({ browserName: 'chromium', locale: 'es-CL', viewport: { width: 1024, height: 768 } });

const cantidad = (p: Page) => p.evaluate(() => (window as any).__s.getState().objects.length);
async function iniciarFoco(p: Page) {
  await abrir(p);
  const espacios = p.locator('.foco-spaces');
  if (!await espacios.isVisible()) await p.getByTestId('layout-switch').click();
  await expect(espacios).toBeVisible();
  await expect.poll(() => cantidad(p)).toBe(0);
}

function tetraedro() {
  const vertices = ['0 0 0', '10 0 0', '0 10 0', '0 0 10'];
  const caras = [
    ['0 0 -1', [0, 2, 1]],
    ['0 -1 0', [0, 1, 3]],
    ['-1 0 0', [0, 3, 2]],
    ['0.57735 0.57735 0.57735', [1, 2, 3]],
  ] as const;
  const lineas = caras.flatMap(([normal, indices]) => [
    'facet normal ' + normal, 'outer loop',
    ...indices.map(i => 'vertex ' + vertices[i]),
    'endloop', 'endfacet',
  ]);
  return Buffer.from(['solid tetra', ...lineas, 'endsolid tetra', ''].join('\n'));
}

test('Foco reimporta un STL reciente en un paso y permite vaciar la lista', async ({ page }) => {
  await abrir(page);
  if (!await page.locator('.foco-spaces').isVisible()) await page.getByTestId('layout-switch').click();
  const ids = () => page.evaluate(() =>
    (window as any).__s.getState().objects.map((o: { id: string }) => o.id) as string[]);
  const nombre = 'tetra-foco.stl';
  const importar = page.locator('.kura-import-split > button');
  const recientes = page.locator('.foco-recent-models');
  const archivo = recientes.locator('button').filter({ hasText: nombre });
  const chooser = page.waitForEvent('filechooser');
  await importar.first().click();
  await (await chooser).setFiles({ name: nombre, mimeType: 'model/stl', buffer: tetraedro() });
  await expect.poll(ids).toHaveLength(1);
  const inicial = await ids();
  const n = await pasos(page);

  await importar.nth(1).click();
  await archivo.click();
  await expect.poll(ids).toHaveLength(2);
  await expect.poll(() => pasos(page)).toBe(n + 1);
  await page.keyboard.press('Control+z');
  await expect.poll(ids).toEqual(inicial);
  await expect.poll(() => pasos(page)).toBe(n);

  await page.locator('.kura-history-trigger').click();
  const entradas = page.locator('.kura-history-item');
  await expect(entradas.filter({ hasText: /Importar.*tetra-foco\.stl/i }).first()).toBeVisible();
  await entradas.filter({ hasText: 'Inicio' }).click();
  await expect.poll(ids).toHaveLength(0);

  await importar.nth(1).click();
  await expect(archivo).toBeVisible();
  await recientes.locator('.foco-recent-clear').click();
  if (!await recientes.isVisible()) await importar.nth(1).click();
  await expect(archivo).toHaveCount(0);
});

test('Foco conserva el STL entre pestañas y respeta el borrado de Recientes', async ({ page, context }) => {
  const nombre = 'tetra-persistente.stl';
  const botones = (p: typeof page) => p.locator('.kura-import-split > button');
  const guardado = (p: typeof page) =>
    p.locator('.foco-recent-models [data-saved="true"]').filter({ hasText: nombre });
  await iniciarFoco(page);
  const selector = page.waitForEvent('filechooser');
  await botones(page).first().click();
  await (await selector).setFiles({ name: nombre, mimeType: 'model/stl', buffer: tetraedro() });
  await expect.poll(() => cantidad(page)).toBe(1);
  await expect(guardado(page)).toBeAttached();
  await page.keyboard.press('Control+z');
  await expect.poll(() => cantidad(page)).toBe(0);
  await page.close();

  const nueva = await context.newPage();
  await iniciarFoco(nueva);
  let selectores = 0;
  nueva.on('filechooser', () => { selectores++; });
  const inicio = await pasos(nueva);
  await botones(nueva).nth(1).click();
  await guardado(nueva).click();
  await expect.poll(() => cantidad(nueva)).toBe(1);
  await expect.poll(() => pasos(nueva)).toBe(inicio + 1);
  expect(selectores).toBe(0);
  await nueva.keyboard.press('Control+z');
  await expect.poll(() => cantidad(nueva)).toBe(0);
  await expect.poll(() => pasos(nueva)).toBe(inicio);

  await botones(nueva).nth(1).click();
  await expect(guardado(nueva)).toBeVisible();
  await nueva.locator('.foco-recent-clear').click();
  await expect(nueva.locator('.foco-recent-models')).toHaveCount(0);

  const final = await context.newPage();
  await iniciarFoco(final);
  await botones(final).nth(1).click();
  await expect(final.locator('.foco-recent-models')).toHaveCount(0);
});

const filas = (page: Page) => page.locator('.foco-recent-load');
const menu = (page: Page) => page.locator('.kura-import-split > button').nth(1);

async function importarCubo(page: Page, nombre: string, lado: number) {
  const antes = await cantidad(page);
  await importarStl(page, nombre, stlCubes([[0, 0, 0]], lado));
  await expect.poll(() => cantidad(page)).toBe(antes + 1);
}

test('Foco añade una pieza por selección del mismo STL y conserva una sola fila', async ({ page, context }) => {
  await iniciarFoco(page);
  const otra = await context.newPage();
  await iniciarFoco(otra);
  await page.bringToFront();
  for (let i = 0; i < 3; i++) {
    await importarCubo(page, 'repetido.stl', 24);
    await expect(filas(page)).toHaveCount(1);
    await expect(filas(page)).toHaveAttribute('data-saved', 'true');
    await expect(filas(page)).toBeEnabled();
  }
  // Esta pestaña ya estaba abierta cuando se guardó la primera copia.
  await otra.bringToFront();
  await importarCubo(otra, 'repetido.stl', 24);
  await expect(filas(otra)).toHaveAttribute('data-saved', 'true');
  await expect(filas(otra)).toBeEnabled();
  await otra.close();

  await iniciarFoco(page);
  await menu(page).click();
  await expect(filas(page)).toHaveCount(1);
  await expect(filas(page)).toContainText('repetido.stl');
});

test('Foco recupera ambos STL homónimos por su geometría tras recargar', async ({ page }) => {
  await iniciarFoco(page);
  const nombre = 'version.stl';
  // Ambos archivos tienen la misma longitud y distinto contenido.
  expect(stlCubes([[0, 0, 0]], 24).length).toBe(stlCubes([[0, 0, 0]], 36).length);
  await importarCubo(page, nombre, 24);
  await expect(filas(page)).toHaveAttribute('data-saved', 'true');
  await importarCubo(page, nombre, 36);
  await expect(page.locator('.foco-recent-load[data-saved="true"]')).toHaveCount(2);

  await iniciarFoco(page);
  for (const [indice, lado] of [36, 24].entries()) {
    await menu(page).click();
    await expect(filas(page).filter({ hasText: nombre })).toHaveCount(2);
    await expect(filas(page).locator('bdi')).toHaveText(['1/2 · ' + nombre, '2/2 · ' + nombre]);
    const bytes = stlCubes([[0, 0, 0]], lado).length;
    const details = await filas(page).nth(indice).locator('small').innerText();
    expect(details.replace(/\D/g, '')).toContain(String(bytes));
    expect(details).toMatch(/\d{1,2}:\d{2}:\d{2}/);
    await filas(page).nth(indice).click();
    await expect.poll(() => cantidad(page)).toBe(indice + 1);
    const id = await page.evaluate(() => (window as any).__s.getState().objects.at(-1).id);
    expect(await volumen(page, id)).toBeCloseTo(lado ** 3);
  }
  await menu(page).click();
  await page.locator('.foco-recent-remove').first().click();
  await expect(filas(page)).toHaveCount(1);
  await expect(filas(page)).toBeFocused();
});

test('Quitar la última fila deja el foco en la anterior aunque la importación esté ocupada', async ({ page }) => {
  await iniciarFoco(page);
  await importarCubo(page, 'primero.stl', 12);
  await importarCubo(page, 'segundo.stl', 22);
  await menu(page).click();
  await expect(filas(page)).toHaveCount(2);
  await page.evaluate(() => (window as any).__s.setState({ aiBusy: true }));
  await expect(filas(page).first()).toBeDisabled();
  const quitar = page.locator('.foco-recent-remove');
  await quitar.last().press('Enter');
  await expect(filas(page)).toHaveCount(1);
  await expect(quitar).toBeFocused();
  await page.evaluate(() => (window as any).__s.setState({ aiBusy: false }));
  await expect(filas(page)).toBeEnabled();
  await expect(quitar).toBeFocused();
});

test('Foco reabre las 95 piezas de llaveros.3mf desde Recientes tras deshacer', async ({ page }, info) => {
  const ruta = join(process.env.KURA_MODELS_DIR ?? '.eval-tmp/modelos', 'llaveros.3mf');
  test.skip(!existsSync(ruta), 'Requiere la muestra local llaveros.3mf');
  test.setTimeout(240_000);
  await iniciarFoco(page);
  const base = await pasos(page);
  const esperar = async () => {
    await expect.poll(() => cantidad(page), { timeout: 90_000 }).toBe(95);
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation),
      { timeout: 60_000 }).toBeNull();
    expect(await pasos(page)).toBe(base + 1);
  };
  const selector = page.waitForEvent('filechooser');
  await page.locator('.kura-import-split > button').first().click();
  const archivo = await selector;
  const inicio = Date.now();
  await archivo.setFiles(ruta);
  await esperar();
  const importado = Date.now();
  await menu(page).click({ timeout: 30_000 });
  const fila = filas(page).filter({ hasText: 'llaveros.3mf' });
  await expect(fila).toBeVisible();
  await expect(fila).toHaveAttribute('data-saved', 'true');
  const abierto = Date.now();
  await page.keyboard.press('Escape');
  await expect(fila).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect.poll(() => cantidad(page)).toBe(0);
  expect(await pasos(page)).toBe(base);
  await menu(page).click();
  const reabrir = Date.now();
  await fila.click();
  await esperar();
  await expect(filas(page)).toHaveCount(1);
  const ms = { importar: importado - inicio, abrirMenuYVerificar: abierto - importado, reabrir: Date.now() - reabrir };
  await info.attach('tiempos', { body: JSON.stringify(ms), contentType: 'application/json' });
  console.log('llaveros.3mf (ms)', JSON.stringify(ms));
});

test('Seis importaciones en Clásico no ocultan la copia de Foco al volver ni al recargar', async ({ page }) => {
  await iniciarFoco(page);
  const nombre = 'guardado-foco.stl';
  const copia = filas(page).filter({ hasText: nombre });
  await importarCubo(page, nombre, 24);
  await expect(copia).toHaveAttribute('data-saved', 'true');
  await page.getByTestId('layout-switch').click();
  await expect(page.locator('.foco-spaces')).toBeHidden();
  for (let i = 0; i < 6; i++) await importarCubo(page, 'clasico-' + i + '.stl', 30 + i * 2);

  await page.getByTestId('layout-switch').click();
  await expect(page.locator('.foco-spaces')).toBeVisible();
  await menu(page).click();
  await expect(copia).toBeVisible();
  await expect(copia).toHaveAttribute('data-saved', 'true');
  await menu(page).click();
  await iniciarFoco(page);
  await menu(page).click();
  await expect(copia).toBeVisible();
  await expect(copia).toHaveAttribute('data-saved', 'true');
});
