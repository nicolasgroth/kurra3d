/**
 * @file e2e/import-export.spec.ts
 * @description Recorrido Playwright: importar por arrastre un lote con un archivo inválido trae los válidos, nombra el
 * fallido y se deshace en un solo paso. Arma sus muestras al empezar (`muestras-helpers.ts`). Requiere la web en KURA_URL
 * (por defecto http://127.0.0.1:5189; `npm run test:e2e` la levanta).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect } from '@playwright/test';
import { cuboStl, cubosRepetidos3mf, soltar, stlRoto } from './muestras-helpers';
import { abrirWeb } from './qa26-helpers';

test('lote con archivos inválidos importa los válidos y nombra los fallidos', async ({ page }) => {
  await abrirWeb(page);
  await soltar(page, [cuboStl('cubo10.stl', 10), stlRoto('roto.stl'), cuboStl('cubo20.stl', 20), cubosRepetidos3mf('inst.3mf', 3)]);
  await expect(page.getByText(/roto\.stl/)).toBeVisible();
  await expect(page.locator('footer')).toContainText('5 objs');
  await page.getByRole('button', { name: 'Deshacer' }).first().click();
  await expect(page.locator('footer')).toContainText('0 objs');
});
