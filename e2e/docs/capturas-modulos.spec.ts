/**
 * @file e2e/docs/capturas-modulos.spec.ts
 * @description Capturas de la guía «Módulos»: la pestaña Ajustes › Módulos, el panel Detallar (experimental) con su
 * informe y Dividir por zonas (experimental) sobre una figura generada. Corre con esos dos módulos encendidos
 * (playwright.docs.config.ts). Mallas generadas en la prueba (nunca modelos de terceros).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect } from '@playwright/test';
import { itemAccion } from '../acciones-helpers';
import { esferaRuidosaStl } from '../simplificarMallaGenerada';
import { munecoStl } from '../zonasMunecoStl';
import { abrir, captura, encuadrar, importarArchivo } from './helpers';

test.describe('lista con los valores iniciales', () => {
  // Sin el estado guardado del proyecto de Playwright: los experimentales se ven apagados, como en una instalación nueva.
  test.use({ storageState: { cookies: [], origins: [] } });

  test('módulos', async ({ page }) => {
    await abrir(page);
    await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
    const ajustes = page.getByRole('dialog');
    await ajustes.getByRole('tab', { name: 'Módulos' }).click();
    await expect(ajustes.getByRole('switch', { name: 'Detallar' })).toBeVisible();
    await captura(page, 'modulos-01-lista', ajustes);
  });
});

test('detallar', async ({ page }) => {
  await abrir(page);
  await importarArchivo(page, 'bola-facetada.stl', esferaRuidosaStl(20, 11, 25, 0));
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBe(1);
  await page.evaluate(() => (window as any).__s.setState({ selectedIds: [(window as any).__s.getState().objects[0].id] }));
  await encuadrar(page, 'fit');
  await (await itemAccion(page, 'Detallar')).click();
  await expect(page.getByTestId('detail-panel')).toBeVisible();
  await page.getByTestId('detail-calculate').click();
  await expect(page.getByTestId('detail-report')).toBeVisible({ timeout: 60_000 });
  await captura(page, 'modulos-02-detallar');
});

test('dividir por zonas', async ({ page }) => {
  await abrir(page);
  await importarArchivo(page, 'muneco.stl', await munecoStl());
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBe(1);
  await page.evaluate(() => (window as any).__s.setState({ selectedIds: [(window as any).__s.getState().objects[0].id] }));
  await encuadrar(page, 'fit');
  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  await page.locator('.kura-split-panel').getByLabel('Cómo cortar').selectOption('zones');
  await page.getByTestId('zones-editor').getByRole('button', { name: 'Detectar' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 120_000 });
  await page.waitForTimeout(600);
  await captura(page, 'modulos-03-zonas');
});
