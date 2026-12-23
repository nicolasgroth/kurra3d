/**
 * @file e2e/docs/capturas-avance.spec.ts
 * @description Capturas de la guía «Avance y cancelar»: el cuadro de avance de una operación larga con su botón
 * Cancelar, la pregunta de confirmación y el ajuste que la quita. La malla pesada se genera en la prueba (una esfera
 * con ruido, como un escaneo), nunca es un modelo de terceros.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';
import { esferaRuidosaPorTriangulos } from '../simplificarMallaGenerada';
import { abrir, captura, encuadrar, IMG_DIR, importarArchivo, sinAvisos } from './helpers';

const TRIANGULOS = 600_000;

/** Captura sin mover el ratón ni esperar: el cuadro de avance desaparece solo cuando la operación termina. */
const foto = (page: Page, nombre: string, clip?: { x: number; y: number; width: number; height: number }) =>
  page.screenshot({ path: path.join(IMG_DIR, `${nombre}.png`), clip });

test('avance y cancelar', async ({ page }) => {
  await abrir(page);
  await importarArchivo(page, 'escaneo.stl', esferaRuidosaPorTriangulos(TRIANGULOS));
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 120_000 }).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyProgress === null), { timeout: 60_000 }).toBe(true);
  const id = await page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
  await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), id);
  await encuadrar(page, 'fit');
  await sinAvisos(page);

  // Ahuecar una malla pesada tarda varios segundos: alcanza para mostrar el cuadro y la pregunta.
  await page.evaluate((i) => {
    const w = window as any;
    w.__p = w.__s.getState().hollowObject(i, { enabled: true, wallThickness: 2 });
  }, id);
  const cuadro = page.locator('.kura-op-progress');
  await expect(cuadro).toBeVisible();
  await page.waitForTimeout(1200);
  await foto(page, 'avance-01-cuadro');
  await cuadro.getByRole('button', { name: /Cancelar/ }).click();
  const pregunta = page.getByRole('button', { name: 'Sí, cancelar' });
  await expect(pregunta).toBeVisible();
  await page.waitForTimeout(250);
  await foto(page, 'avance-02-pregunta');
  await pregunta.click();
  await expect(cuadro).toHaveCount(0, { timeout: 30_000 });
  await page.evaluate(() => (window as any).__p);

  // El ajuste: Ajustes › Proyecto y medidas.
  await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
  const ajustes = page.getByRole('dialog');
  await ajustes.getByRole('tab', { name: 'Proyecto y medidas' }).click();
  const casilla = ajustes.getByLabel('Confirmar antes de cancelar una operación');
  await casilla.scrollIntoViewIfNeeded();
  await expect(casilla).toBeVisible();
  await captura(page, 'avance-03-ajuste', ajustes);
});
