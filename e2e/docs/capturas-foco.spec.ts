/**
 * @file e2e/docs/capturas-foco.spec.ts
 * @description Capturas de la guía «Clásico y Foco»: el botón que cambia de disposición, la pantalla de Foco con una
 * pieza elegida, el panel «Edición rápida», la lista de piezas, el inspector completo y la vista Placas. La
 * disposición se cambia siempre con el botón de la propia app. Piezas creadas en la app (nunca modelos de terceros).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrir, captura, cmd, encuadrar, seleccionar } from './helpers';

const conmutador = (page: Page) => page.getByTestId('layout-switch');

async function escena(page: Page): Promise<string[]> {
  const cuerpo = await cmd(page, 'create_primitive', { type: 'box', width: 50, height: 30, depth: 35, name: 'Cuerpo', position: [0, 0, 0], color: '#38bdf8' });
  const torre = await cmd(page, 'create_primitive', { type: 'cylinder', radius: 12, height: 45, name: 'Torre', position: [-60, 0, 0], color: '#f97316' });
  const bola = await cmd(page, 'create_primitive', { type: 'sphere', radius: 15, name: 'Bola', position: [55, 0, 0], color: '#22c55e' });
  return [cuerpo.id, torre.id, bola.id];
}

test('clásico y foco', async ({ page }) => {
  await abrir(page);
  const [cuerpo, torre] = await escena(page);
  await encuadrar(page, 'scene');
  await seleccionar(page, [cuerpo]);

  // 1) Clásico: el botón «Foco» de la barra superior (recorte alrededor del botón).
  await expect(conmutador(page)).toHaveText('Foco');
  const boton = (await conmutador(page).boundingBox())!;
  const x = Math.max(0, Math.min(1440 - 560, boton.x + boton.width / 2 - 280));
  await captura(page, 'foco-01-boton', { x, y: 0, width: 560, height: 60 });
  await captura(page, 'foco-02-clasico');

  // 2) Foco con la misma escena y la misma selección.
  await conmutador(page).click();
  await expect(page.locator('[data-foco]').first()).toBeVisible();
  await expect(conmutador(page)).toHaveText('Clásico');
  const dock = page.getByTestId('foco-dock');
  await expect(dock).toBeVisible();
  await encuadrar(page, 'scene');
  await captura(page, 'foco-03-foco');

  // 3) Edición rápida con Mover: valores, pasos y plano de arrastre.
  await page.mouse.click(1000, 700).catch(() => undefined);
  await seleccionar(page, [cuerpo]);
  await page.keyboard.press('m');
  await expect(page.getByTestId('foco-transform')).toBeVisible();
  await captura(page, 'foco-04-edicion-rapida', dock);

  // 4) Lista de piezas (tecla O) e inspector completo.
  await page.keyboard.press('o');
  await expect(page.getByRole('treeitem').first()).toBeVisible();
  await seleccionar(page, [torre]);
  await captura(page, 'foco-05-lista');
  await page.keyboard.press('o');
  // Con Mover activo el inspector muestra solo ese grupo: se vuelve a Seleccionar para ver todas las secciones.
  await page.locator('#kura-tool-rail').getByRole('button', { name: 'Seleccionar', exact: true }).click();
  await page.locator('[data-foco] [data-foco-details]').click();
  await expect(page.getByRole('complementary', { name: 'Inspector', exact: true })).toBeVisible();
  await captura(page, 'foco-06-inspector');
  await page.locator('[data-foco] [data-foco-details]').click();

  // 5) Vista Placas sin selección: la ficha de la placa activa.
  await seleccionar(page, []);
  await page.getByTestId('viewmode-selector').getByRole('radio', { name: 'Placas' }).click();
  await expect(page.getByTestId('foco-plate-summary')).toBeVisible();
  await encuadrar(page, 'scene');
  await captura(page, 'foco-07-placas');

  // De vuelta en Clásico la escena sigue igual.
  await conmutador(page).click();
  await expect(page.locator('[data-foco]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(3);
});
