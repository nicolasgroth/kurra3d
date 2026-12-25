/**
 * @file e2e/qa-interfaz-2.spec.ts
 * @description Recorridos Playwright de la segunda pasada de QA de interfaz: tallado sobre objeto rotado/escalado,
 * errores del motor traducidos (EN/DE), lista de escena con teclado y errores claros de corte/proyección.
 * Requiere `@playwright/test` y la web en KURA_URL (por defecto http://127.0.0.1:5189; `npm run test:e2e` la levanta).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { agregarForma } from './agregar-helpers';
import { cuboStl, soltar } from './muestras-helpers';
import { enlazarStores } from './store-link';

test.beforeEach(({ page }) => page.setDefaultTimeout(20_000));

async function importar(page: Page, nombre: string) {
  await soltar(page, [cuboStl(nombre, 10)]);
  await expect(page.locator('footer')).toContainText('1 objs');
}

async function fijar(page: Page, etiqueta: string, valor: string) {
  const campo = page.getByLabel(etiqueta, { exact: true }).first();
  await campo.fill(valor);
  await campo.press('Enter');
}

test('tallar un cubo rotado y escalado no duplica la transformación', async ({ page }) => {
  await page.goto(process.env.KURA_URL ?? 'http://127.0.0.1:5189/');
  await importar(page, 'cubo10.stl');
  await fijar(page, 'Rotación (°) X', '90');
  await fijar(page, 'Rotación (°) Z', '30');
  for (const eje of ['X', 'Y', 'Z']) await fijar(page, `Escala (×) ${eje}`, '2');
  await page.getByRole('button', { name: 'Esculpir / Borrar' }).click();
  await page.mouse.click(700, 420);
  await expect(page.getByText('Volumen tallado con éxito')).toBeVisible();
  await expect(page.getByText('27,32 mm × 20 mm × 27,32 mm').first()).toBeVisible();
});

test('conector demasiado grande y gráfico fuera de la cara dan error claro', async ({ page }) => {
  await page.goto(process.env.KURA_URL ?? 'http://127.0.0.1:5189/');
  await agregarForma(page, 'Cubo');
  await enlazarStores(page); // Sin la pregunta por los parámetros: aquí se miran los errores del motor.
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).click();
  // La recomendación llega después de abrir y prellena el tamaño: se escribe cuando ya está.
  await expect(page.locator('#cut-size-recommended')).toBeVisible();
  await fijar(page, 'Diámetro del conector Ø (mm)', '20');
  // El panel lo dice al escribirlo, con el máximo que cabe, y no deja cortar.
  await expect(page.getByText(/el tamaño no cabe en la sección \(máximo Ø[\d,]+ mm\)/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ejecutar Corte' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Proyectar texto o SVG en la superficie' }).click();
  await fijar(page, 'Ancho proyectado (mm)', '100');
  await page.getByRole('button', { name: 'Proyectar', exact: true }).click();
  await expect(page.getByText(/El gráfico de 100 mm no cabe en la cara de la pieza/)).toBeVisible();
});

test('lista de escena: flechas, Shift+flechas, F2 y Supr con teclado', async ({ page }) => {
  await page.goto(process.env.KURA_URL ?? 'http://127.0.0.1:5189/');
  for (const n of ['Cubo', 'Cilindro', 'Esfera']) await agregarForma(page, n);
  await page.getByRole('tree', { name: 'Objetos de la escena' }).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(page.getByText(/2 seleccionados/)).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('F2');
  await page.keyboard.type('Renombrado');
  await page.keyboard.press('Enter');
  await expect(page.locator('.kura-scene-name', { hasText: 'Renombrado' })).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(page.locator('.kura-scene-name', { hasText: 'Renombrado' })).toHaveCount(0);
});

for (const [lang, texto] of [['en', /leaves no cavity/], ['de', /lässt keinen Hohlraum/]] as const) {
  test(`pared imposible al ahuecar sale traducida (${lang})`, async ({ page }) => {
    await page.goto(process.env.KURA_URL ?? 'http://127.0.0.1:5189/');
    // Idioma desde el selector con bandera; la forma desde «Agregar» de la barra vertical.
    await page.locator('.kura-topbar .kura-lang-trigger').click();
    await page.getByRole('menuitemradio', { name: lang === 'en' ? 'English' : 'Deutsch' }).click();
    await page.locator('#kura-tool-rail .kura-tool-rail-add').click();
    await page.getByRole('menuitem', { name: /^(Box|Quader)/ }).click();
    await enlazarStores(page); // Sin la pregunta por los parámetros: aquí se mira el error del motor.
    await fijar(page, lang === 'en' ? 'Height' : 'Höhe', '20');
    await page.getByRole('button', { name: /^(Hollow out|Aushöhlen)…$/ }).click();
    await fijar(page, lang === 'en' ? 'Wall thickness' : 'Wandstärke', '12');
    const aplicar = page.getByRole('button', { name: /^(Hollow out|Aushöhlen)$/ });
    await aplicar.click(); // pared de 12 mm en 20 de alto: no cabe cavidad
    await expect(page.getByText(texto)).toBeVisible();
  });
}
