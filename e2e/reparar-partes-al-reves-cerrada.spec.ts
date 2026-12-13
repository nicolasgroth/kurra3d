/**
 * @file e2e/reparar-partes-al-reves-cerrada.spec.ts
 * @description Una malla cerrada con partes al revés (lote fix/reparar-tope-partes, C4): un STL generado con 500 cajas
 * de 10 × 10 × 10,1 mm (505 000 mm³), 4 de ellas al revés. El inspector dice «Cerrada» sin el visto verde y avisa las
 * 4 partes al revés; «Reparar malla» desde el inspector las da vuelta («4 partes dadas vuelta»), el aviso desaparece y
 * el volumen queda en 505 000 mm³. Una malla cerrada sana de 100 cajas no muestra ningún aviso. A 1 280 px.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5196/ npx playwright test e2e/reparar-partes-al-reves-cerrada.spec.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { stl, type V3 } from './esferas-stl-helpers';
import { abrir } from './ux4-helpers';

/** Caja de 10 × 10 × 10,1 mm con la esquina en `o`; `inward` la deja al revés. */
function box(o: V3, inward: boolean): V3[][] {
  const [sx, sy, sz] = [10, 10, 10.1];
  const v = (i: number): V3 => [o[0] + (i & 1 ? sx : 0), o[1] + (i & 2 ? sy : 0), o[2] + (i & 4 ? sz : 0)];
  const quads = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  return quads.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]).map((t) => (inward ? [t[0], t[2], t[1]] : t).map(v));
}

/** `count` cajas en una rejilla de 25 columnas (paso 12 mm); las de `reversed` van al revés. */
const boxes = (count: number, reversed: number[] = []) =>
  stl(Array.from({ length: count }, (_, i) => box([12 * (i % 25), 12 * Math.floor(i / 25), 0], reversed.includes(i))).flat());

async function importar(page: Page, nombre: string, buffer: Buffer): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles({ name: `${nombre}.stl`, mimeType: 'model/stl', buffer });
  await expect(page.getByText(nombre, { exact: true }).first()).toBeVisible({ timeout: 60_000 });
}

const volumen = (page: Page, nombre: string) =>
  page.evaluate((name) => (window as any).__s.getState().objects.find((o: any) => o.name === name)?.stats.volumeMm3 as number, nombre);

test('500 cajas con 4 al revés: el inspector lo avisa, Reparar las da vuelta y el volumen queda en 505 000 mm³', async ({ page }) => {
  test.setTimeout(240_000);
  const errs = await abrir(page, 1280, 800);
  await importar(page, 'cajas-al-reves', boxes(500, [3, 77, 250, 499]));
  const estado = page.getByRole('complementary', { name: 'Inspector' }).getByTestId('mesh-status');
  await expect(estado.getByTestId('mesh-status-notes')).toHaveText('4 partes al revés', { timeout: 60_000 });
  await expect(estado.locator('.kura-badge-ok')).toHaveCount(0);
  await expect(estado.locator('.kura-badge-warn')).toHaveText('Cerrada');
  expect(Math.abs((await volumen(page, 'cajas-al-reves')) - 496_920)).toBeLessThan(500);

  await estado.getByRole('button', { name: 'Reparar malla' }).click();
  await expect(page.getByText(/4 partes dadas vuelta/).first()).toBeVisible({ timeout: 60_000 });
  await expect(estado.locator('.kura-badge-ok')).toHaveText('Cerrada', { timeout: 60_000 });
  await expect(estado.getByTestId('mesh-status-notes')).toHaveCount(0);
  await expect(estado.getByRole('button', { name: 'Reparar malla' })).toHaveCount(0);
  await expect.poll(() => volumen(page, 'cajas-al-reves'), { timeout: 30_000 }).toBeGreaterThan(504_000);
  expect(Math.abs((await volumen(page, 'cajas-al-reves')) - 505_000) / 505_000).toBeLessThan(0.001);
  expect(errs, errs.join('\n')).toEqual([]);
});

test('100 cajas sanas: «Cerrada» con el visto y ningún aviso', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1280, 800);
  await importar(page, 'cajas-sanas', boxes(100));
  const estado = page.getByRole('complementary', { name: 'Inspector' }).getByTestId('mesh-status');
  // Espera a que termine el diagnóstico en segundo plano de esta malla
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().meshDiagnosis?.diagnosis?.shells ?? null), { timeout: 60_000 }).toBe(100);
  await expect(estado.locator('.kura-badge-ok')).toHaveText('Cerrada');
  await expect(estado.getByTestId('mesh-status-notes')).toHaveCount(0);
  await expect(estado.getByRole('button')).toHaveCount(0);
  expect(errs, errs.join('\n')).toEqual([]);
});
