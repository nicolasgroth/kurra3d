/**
 * @file e2e/modulos-registro.spec.ts
 * @description Recorrido del registro de módulos con la Vista de corte (`kura.section-view`, antes «Rayos X»): activo por defecto, el botón de
 * la barra de vista y la tecla X lo alternan como siempre; en Ajustes › Módulos se apaga con su interruptor y entonces
 * desaparecen el botón y la entrada de la paleta, la tecla X no hace nada y la vista activa se apaga; el estado
 * sobrevive a recargar y se vuelve a encender igual.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { expect, test, type Page } from '@playwright/test';
import { abrir } from './qa25a-helpers';

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const seccion = (page: Page) => S(page, (s) => s.sectionPlane.enabled as boolean);
const boton = (page: Page) => page.getByRole('toolbar', { name: 'Vista' }).getByRole('button', { name: 'Vista de corte', exact: true });
const vacio = (page: Page) => page.locator('body').click({ position: { x: 4, y: 4 } }).catch(() => undefined);

async function interruptor(page: Page) {
  // Con el botón de la barra superior (Ctrl+, no actúa si el foco quedó en el deslizador de posición).
  await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('tab', { name: 'Módulos' }).click();
  return page.getByRole('switch', { name: 'Vista de corte' });
}

async function cerrarAjustes(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tab', { name: 'Módulos' })).toHaveCount(0);
}

async function paletaTiene(page: Page, texto: string): Promise<boolean> {
  await page.keyboard.press('Control+k');
  await page.locator('input[role=combobox]').first().fill('rayos');
  await page.waitForTimeout(250);
  const ops = await page.locator('[role=listbox][aria-label] [role=option]').allTextContents();
  await page.keyboard.press('Escape');
  return ops.some((o) => o.includes(texto));
}

test.describe('Registro de módulos: Vista de corte', () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test('apagar y encender la Vista de corte desde Ajustes, con la tecla X, la paleta y una recarga', async ({ page }) => {
    test.setTimeout(120000);
    const errs = await abrir(page);
    await page.evaluate(() => localStorage.removeItem('kura3d-modules'));

    // Activo por defecto: botón y tecla como siempre.
    await expect(boton(page)).toBeVisible();
    await vacio(page);
    await page.keyboard.press('x');
    expect(await seccion(page)).toBe(true);
    await expect(page.getByRole('slider', { name: /posición del corte/i })).toBeVisible();
    expect(await paletaTiene(page, 'Alternar vista de corte')).toBe(true);

    // Apagar con la vista activa: la vista se apaga y el control desaparece.
    const sw = await interruptor(page);
    await expect(sw).toBeChecked();
    await sw.click();
    await expect(sw).not.toBeChecked();
    await cerrarAjustes(page);
    expect(await seccion(page)).toBe(false);
    await expect(boton(page)).toHaveCount(0);
    await vacio(page);
    await page.keyboard.press('x');
    expect(await seccion(page)).toBe(false);
    expect(await paletaTiene(page, 'Alternar vista de corte')).toBe(false);

    // Sobrevive a recargar.
    await page.reload();
    await page.getByText('Manifold WASM Listo').waitFor({ timeout: 60000 });
    await expect(boton(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('kura3d-modules'))).toBe('{"kura.section-view":false}');
    const sw2 = await interruptor(page);
    await expect(sw2).not.toBeChecked();

    // Encender de nuevo: vuelve el botón y la preferencia queda sin diferencias.
    await sw2.click();
    await cerrarAjustes(page);
    await expect(boton(page)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('kura3d-modules'))).toBeNull();
    expect(errs.filter((e) => !/WebGL|GPU/i.test(e))).toEqual([]);
  });
});
