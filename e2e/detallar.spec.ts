/**
 * @file e2e/detallar.spec.ts
 * @description Recorrido principal de «Detallar» (lote 2, panel básico) con el módulo `kura.detail` encendido por la
 * configuración de Playwright: se importa una esfera gruesa (STL propio de la prueba, 24×12, radio 20: 528 triángulos),
 * Acciones › Detallar abre el panel con el texto fijo; «Calcular» muestra el informe y la escena sigue con 528
 * triángulos; «Aplicar» reemplaza la malla; Ctrl+Z devuelve las 528 en un solo paso. A 1024 px el panel no desborda,
 * en tema claro y oscuro, y la consola no da errores. El último caso apaga el módulo en Ajustes › Módulos: «Detallar»
 * sale del menú «Acciones» y de la paleta. Evidencia en `.eval-tmp/detallar/`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { abrirAcciones, itemAccion } from './acciones-helpers';
import { esferaGruesaStl } from './detallarEsferaStl';
import { abrir } from './qa25a-helpers';

const EV = 'G:/proyectos/kura3d/.eval-tmp/detallar';
const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const triangulos = (page: Page) => S(page, (s) => s.objects[0].stats.triangles as number);
const sinDesborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.use({ viewport: { width: 1024, height: 768 } });

test('detallar: abrir, calcular sin tocar la escena, aplicar y deshacer en un paso', async ({ page }) => {
  test.setTimeout(180_000);
  const errs = await abrir(page);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'esfera.stl', mimeType: 'model/stl', buffer: esferaGruesaStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  expect(await triangulos(page)).toBe(528);
  const antes = await S(page, (s) => ({ past: s.past.length as number, id: s.objects[0].id as string }));

  // Criterio 1: con el módulo encendido, Acciones ofrece «Detallar» y abre su panel con el objeto elegido.
  await (await itemAccion(page, 'Detallar')).click();
  const panel = page.getByTestId('detail-panel');
  await expect(panel).toBeVisible();
  // Criterio 2: el texto fijo siempre visible.
  await expect(page.getByTestId('detail-notice')).toContainText('Detallar no crea detalle nuevo');
  await page.screenshot({ path: `${EV}/01-panel-1024.png` });

  // Criterio 3: Calcular muestra el informe y la escena no cambia.
  await page.getByTestId('detail-calculate').click();
  await expect(page.getByTestId('detail-report')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId('detail-report-preview')).toBeVisible();
  await expect(page.getByTestId('detail-report-triangles')).toContainText('528');
  await expect(page.getByTestId('detail-report-deviation')).toContainText('mm');
  await expect(page.getByTestId('detail-report-volume')).toContainText('mm³');
  await expect(page.getByTestId('detail-report-size')).toContainText('mm');
  await expect(page.getByTestId('detail-report-edges')).toBeVisible();
  await expect(page.getByTestId('detail-report-regions')).toBeVisible();
  const previstos = Number(((await page.getByTestId('detail-report-triangles').textContent()) ?? '').match(/(\d+)\s*después/)?.[1]);
  expect(previstos).toBeGreaterThan(528);
  expect(await triangulos(page)).toBe(528);
  expect(await S(page, (s) => s.past.length)).toBe(antes.past);
  await page.screenshot({ path: `${EV}/02-calculado-1024.png` });
  expect(await sinDesborde(page)).toBe(true);

  // Criterio 4: Aplicar reemplaza la malla en un paso (el número real es el que dijo Calcular).
  await page.getByTestId('detail-apply').click();
  await expect.poll(() => triangulos(page), { timeout: 120_000 }).toBe(previstos);
  await expect(page.getByTestId('detail-report-status')).toContainText('Aplicado');
  expect(await S(page, (s) => s.past.length)).toBe(antes.past + 1);
  expect(await S(page, (s) => s.objects[0].id)).toBe(antes.id);
  await page.screenshot({ path: `${EV}/03-aplicado-1024.png` });

  // Tema oscuro: legible y sin desborde.
  await page.getByRole('button', { name: /tema (oscuro|claro)/i }).first().click();
  await expect(page.getByTestId('detail-panel')).toBeVisible();
  expect(await sinDesborde(page)).toBe(true);
  await page.screenshot({ path: `${EV}/04-aplicado-oscuro-1024.png` });
  await page.getByRole('button', { name: /tema (oscuro|claro)/i }).first().click();

  // Ctrl+Z la devuelve en un paso.
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
  await page.keyboard.press('Control+z');
  await expect.poll(() => triangulos(page), { timeout: 30_000 }).toBe(528);
  expect(await S(page, (s) => s.past.length)).toBe(antes.past);
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});

test('detallar: un valor fuera de rango no aplica nada y lo dice en texto', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'esfera.stl', mimeType: 'model/stl', buffer: esferaGruesaStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  await (await itemAccion(page, 'Detallar')).click();
  const campo = page.getByRole('spinbutton', { name: 'Ángulo de aristas protegidas (°)' });
  await campo.fill('500');
  await campo.blur();
  await expect(page.getByTestId('detail-invalid')).toContainText('fuera de rango');
  await expect(page.getByTestId('detail-apply')).toBeDisabled();
  await expect(page.getByTestId('detail-calculate')).toBeDisabled();
  expect(await triangulos(page)).toBe(528);
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});

test('detallar: apagado el módulo, «Detallar» sale del menú «Acciones» y de la paleta', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'esfera.stl', mimeType: 'model/stl', buffer: esferaGruesaStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);

  const paletaTiene = async () => {
    await page.keyboard.press('Control+k');
    await page.locator('input[role=combobox]').first().fill('detallar');
    await page.waitForTimeout(250);
    const ops = await page.locator('[role=listbox][aria-label] [role=option]').allTextContents();
    await page.keyboard.press('Escape');
    return ops.some((o) => o.includes('Detallar'));
  };
  expect(await paletaTiene()).toBe(true);

  await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('tab', { name: 'Módulos' }).click();
  const interruptor = page.getByRole('switch', { name: 'Detallar' });
  await expect(interruptor).toBeChecked();
  await interruptor.click();
  await expect(interruptor).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tab', { name: 'Módulos' })).toHaveCount(0);

  expect(await paletaTiene()).toBe(false);
  const menu = await abrirAcciones(page);
  await menu.locator(':scope > .kura-context-subwrap > [aria-haspopup="menu"]').filter({ hasText: 'Malla' }).click();
  const sub = page.getByRole('menu', { name: 'Malla', exact: true });
  await expect(sub.getByRole('menuitem', { name: 'Simplificar' }).first()).toBeVisible();
  await expect(sub.getByRole('menuitem', { name: 'Detallar' })).toHaveCount(0);
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});
