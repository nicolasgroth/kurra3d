/**
 * @file e2e/docs/capturas-revisar.spec.ts
 * @description Capturas de las guías «Revisar si se puede imprimir» y «Vista de corte»: el informe de una pieza con
 * voladizo, los voladizos resaltados en el visor y la sección rellena de una caja hueca, horizontal e inclinada.
 * Piezas creadas en la app (nunca modelos de terceros).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect } from '@playwright/test';
import { abrir, captura, cmd, encuadrar, seleccionar } from './helpers';

test('revisar si se puede imprimir', async ({ page }) => {
  await abrir(page);
  // Una seta: el sombrero sobresale del tronco y su cara inferior es un voladizo.
  const tronco = await cmd(page, 'create_primitive', { type: 'cylinder', radius: 10, height: 30, name: 'Tronco', position: [0, 0, 0] });
  const sombrero = await cmd(page, 'create_primitive', { type: 'cylinder', radius: 28, height: 10, name: 'Sombrero', position: [0, 0, 29] });
  await cmd(page, 'boolean_operation', { operation: 'union', targetId: tronco.id, toolIds: [sombrero.id], resultName: 'Seta' });
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
  const pieza = await page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
  await seleccionar(page, [pieza]);
  await encuadrar(page, 'fit');
  const panel = page.locator('#kura-inspector-panel');
  await panel.getByRole('button', { name: 'Revisar si se puede imprimir' }).first().click();
  await panel.getByRole('heading', { name: 'Revisar si se puede imprimir' }).waitFor();
  await panel.getByRole('button', { name: 'Revisar si se puede imprimir' }).last().click();
  await expect(page.locator('#kura-print-report')).toBeVisible({ timeout: 30_000 });
  await captura(page, 'revisar-01-informe', panel);
  // Los voladizos miran hacia abajo: la cámara se pone por debajo ocultando la cama.
  await page.getByRole('button', { name: 'Sin cama', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Ocultar voladizos' })).toBeVisible();
  await page.evaluate(() => {
    const st = (window as any).__r3f.getState();
    st.camera.position.set(70, -45, 90);
    st.controls?.target?.set(0, 20, 0);
    st.controls?.update?.();
    st.invalidate();
  });
  await page.waitForTimeout(700);
  await captura(page, 'revisar-02-voladizos');
});

test('vista de corte', async ({ page }) => {
  await abrir(page);
  await cmd(page, 'create_primitive', { type: 'box', width: 50, height: 40, depth: 50, name: 'Caja', position: [-20, 0, 0], color: '#38bdf8' });
  await cmd(page, 'create_primitive', { type: 'cylinder', radius: 18, height: 40, segments: 64, name: 'Pilar', position: [45, 0, 0], color: '#f97316' });
  const caja = await page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
  await cmd(page, 'hollow_object', { objectId: caja, wallThickness: 3 });
  await seleccionar(page, []);
  await encuadrar(page, 'scene');
  const panel = page.getByTestId('section-view-panel');
  // Ahuecar deja encendida la vista temporal del interior, que fija el plano horizontal: se apaga y se abre la normal.
  const boton = page.getByRole('button', { name: 'Vista de corte', exact: true });
  if (await panel.isVisible()) await boton.click();
  await expect(panel).toBeHidden();
  await boton.click();
  await expect(panel).toBeVisible();
  const posicion = panel.getByRole('spinbutton', { name: 'Posición (Z)' }).or(panel.getByRole('textbox', { name: 'Posición (Z)' })).first();
  await posicion.fill('20');
  await posicion.press('Enter');
  await expect(panel.getByTestId('section-summary-item')).toHaveCount(2);
  await page.waitForTimeout(500);
  await captura(page, 'vista-de-corte-01-horizontal');
  await panel.getByRole('radio', { name: 'Vertical de frente' }).check();
  await expect(panel.getByRole('slider', { name: 'Posición (Y)' })).toBeVisible();
  await expect(panel.getByTestId('section-summary-item')).toHaveCount(2);
  await page.waitForTimeout(500);
  await captura(page, 'vista-de-corte-02-vertical');
});
