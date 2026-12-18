/**
 * @file e2e/foco-recientes.spec.ts
 * @description Verifica el historial al reimportar y el guardado de modelos entre pestañas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect } from '@playwright/test';
import { abrir, pasos } from './qa25a-helpers';

test.use({ browserName: 'chromium', locale: 'es-CL', viewport: { width: 1024, height: 768 } });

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
  const cantidad = (p: typeof page) => p.evaluate(() => (window as any).__s.getState().objects.length);
  async function iniciarFoco(p: typeof page) {
    await abrir(p);
    const espacios = p.locator('.foco-spaces');
    if (!await espacios.isVisible()) await p.getByTestId('layout-switch').click();
    await expect(espacios).toBeVisible();
    await expect.poll(() => cantidad(p)).toBe(0);
  }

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
