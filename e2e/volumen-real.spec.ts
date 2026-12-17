/**
 * @file e2e/volumen-real.spec.ts
 * @description Recorrido del volumen real (`docs/diseno/VOLUMEN_REAL_INSPECTOR.md`, criterios 1, 7 y 9): dos cubos de
 * 10 mm, el segundo desplazado 5, 1 y 2 mm, combinados en un objeto sin unión booleana. El inspector y Medir muestran
 * 1 640 mm³ (no 2 000) con la línea «sumadas por separado darían 2 000 mm³»; Separar cuerpos entrega las dos piezas
 * de 1 000 mm³ y avisa que se cruzan con 360 mm³ de más. Los cubos se crean y combinan por el store (`__s`); lo demás
 * se lee en la interfaz.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5196 npx playwright test e2e/volumen-real.spec.ts --workers=1`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir, crear } from './ux4-helpers';

test('dos cubos cruzados en un objeto: 1 640 mm³ en el inspector y en Medir; separar avisa el cruce', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  const a = await crear(page, 'box', { width: 10, height: 10, depth: 10 }, [0, 0, 0]);
  const b = await crear(page, 'box', { width: 10, height: 10, depth: 10 }, [5, 1, 2]);
  await page.evaluate(({ a, b }) => {
    const s = (window as any).__s.getState();
    const combined = s.combineObjects([a, b], 'Cubos');
    s.selectObject(combined.id, false);
  }, { a, b });

  // Inspector: el volumen de la unión y la línea con la suma
  const panel = page.locator('#kura-inspector-panel');
  const volumen = panel.getByTestId('inspector-volume');
  await expect(volumen).toContainText('1.640 mm³', { timeout: 30_000 });
  await expect(volumen.getByTestId('real-volume-note')).toHaveText('Las partes de este modelo se cruzan; sumadas por separado darían 2.000 mm³');
  await expect(volumen.getByTestId('real-volume-approx')).toHaveCount(0);

  // Medir: el total del objeto con el mismo volumen y la misma línea
  await page.keyboard.press('d');
  const totales = page.getByTestId('measure-section-object');
  await expect(totales.getByTestId('measure-object-totals')).toContainText('1.640 mm³', { timeout: 15_000 });
  await expect(totales.getByTestId('real-volume-note')).toContainText('2.000 mm³');
  await page.keyboard.press('Escape');
  await expect(totales).toHaveCount(0);

  // Separar cuerpos (menú «Separar piezas sueltas»): las mismas dos piezas de siempre y el aviso del cruce
  await (await itemAccion(page, 'Separar piezas sueltas')).click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 30_000 }).toBe(2);
  const volumenes = await page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => Math.round(o.stats.volumeMm3)));
  expect(volumenes).toEqual([1000, 1000]);
  const aviso = /2 partes se cruzan: juntas suman 360 mm³ más que el modelo/;
  const toast = page.getByText(aviso).first();
  if (!(await toast.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: /mensajes? informativos?$/ }).click();
    await expect(page.getByRole('dialog', { name: 'Información' }).getByText(aviso).first()).toBeVisible();
    await page.keyboard.press('Escape');
  }
  // Cada pieza sola: un cuerpo, su volumen de siempre y sin línea
  await page.evaluate(() => { const s = (window as any).__s.getState(); s.selectObject(s.objects[0].id, false); });
  await expect(panel.getByTestId('inspector-volume')).toContainText('1.000 mm³');
  await expect(panel.getByTestId('real-volume-note')).toHaveCount(0);
  expect(errs, errs.join('\n')).toEqual([]);
});
