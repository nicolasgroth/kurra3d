/**
 * @file e2e/docs/capturas-superficie.spec.ts
 * @description Capturas de la guía «Texto, textura y piezas sobre un modelo»: proyectar un texto en una cara, aplicar
 * textura, sumar o restar piezas y esculpir; y del panel «Detectar estructuras» de «Grupos y escena». Piezas creadas
 * en la app (nunca modelos de terceros).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrir, captura, clicMundo, cmd, encuadrar, seleccionar } from './helpers';

const inspector = (page: Page) => page.locator('#kura-inspector-panel');

const triangulos = (page: Page) =>
  page.evaluate(() => (window as any).__s.getState().objects.reduce((n: number, o: any) => n + o.mesh.indices.length / 3, 0) as number);

/** Si la pieza tiene parámetros, la app avisa que la operación los quita: se acepta con el botón del diálogo. */
async function aceptarParametros(page: Page): Promise<void> {
  const igual = page.getByRole('button', { name: / igual$/ });
  if (await igual.isVisible({ timeout: 1500 }).catch(() => false)) await igual.click();
}

async function caja(page: Page): Promise<string> {
  const c = await cmd(page, 'create_primitive', { type: 'box', width: 60, height: 30, depth: 40, name: 'Caja', position: [0, 0, 0], color: '#38bdf8' });
  await seleccionar(page, [c.id]);
  await encuadrar(page, 'fit');
  return c.id;
}

test('proyectar texto en una cara', async ({ page }) => {
  await abrir(page);
  await caja(page);
  const antes = await triangulos(page);
  await inspector(page).getByRole('button', { name: 'Proyectar texto o SVG en la superficie' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('Proyectar texto o SVG').first()).toBeVisible();
  await dlg.getByRole('textbox', { name: 'Texto', exact: true }).fill('KURRA');
  await page.waitForTimeout(600);
  await captura(page, 'superficie-01-proyectar', dlg);
  await dlg.locator('select').nth(2).selectOption({ index: 0 });
  await dlg.getByRole('button', { name: 'Proyectar', exact: true }).click();
  await page.waitForTimeout(500);
  const igual = page.getByRole('button', { name: / igual$/ });
  if (await igual.isVisible().catch(() => false)) await igual.click();
  await expect.poll(() => triangulos(page), { timeout: 60_000 }).toBeGreaterThan(antes);
  await encuadrar(page, 'fit');
  await captura(page, 'superficie-02-texto');
});

test('textura superficial', async ({ page }) => {
  await abrir(page);
  const c = await cmd(page, 'create_primitive', { type: 'cylinder', radius: 20, height: 45, segments: 96, name: 'Mango', position: [0, 0, 0], color: '#f97316' });
  await seleccionar(page, [c.id]);
  await encuadrar(page, 'fit');
  const antes = await triangulos(page);
  await inspector(page).getByRole('button', { name: 'Textura superficial…' }).click();
  await inspector(page).getByRole('heading', { name: 'Textura superficial' }).waitFor();
  await inspector(page).locator('select').first().selectOption({ label: 'Moleteado' });
  const prof = inspector(page).getByRole('spinbutton', { name: 'Profundidad' }).or(inspector(page).getByRole('textbox', { name: 'Profundidad' })).first();
  await prof.fill('0,8');
  await prof.press('Enter');
  await inspector(page).getByRole('button', { name: 'Aplicar textura' }).click();
  await aceptarParametros(page);
  await expect.poll(() => triangulos(page), { timeout: 60_000 }).toBeGreaterThan(antes);
  await captura(page, 'superficie-03-textura');
});

test('sumar o restar piezas y esculpir', async ({ page }) => {
  await abrir(page);
  const id = await caja(page);
  await inspector(page).getByRole('button', { name: 'Piezas: sumar o restar…' }).click();
  await inspector(page).getByRole('heading', { name: 'Piezas: sumar o restar' }).waitFor();
  await inspector(page).getByRole('button', { name: /Restar pieza/ }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(2);
  await captura(page, 'superficie-04-piezas');
  // Esculpir sobre la caja, sin el negativo recién agregado.
  await page.evaluate((i) => {
    const st = (window as any).__s;
    st.setState({ objects: st.getState().objects.filter((o: any) => o.id === i), selectedIds: [i], activeAction: null });
  }, id);
  await encuadrar(page, 'fit');
  const antes = await triangulos(page);
  await page.getByRole('toolbar', { name: /Herramientas/ }).getByRole('button', { name: /Esculpir/ }).click();
  await clicMundo(page, [15, 30, 10]);
  await aceptarParametros(page);
  await expect.poll(() => triangulos(page), { timeout: 60_000 }).toBeGreaterThan(antes);
  await captura(page, 'superficie-05-esculpir');
});

test('detectar estructuras', async ({ page }) => {
  await abrir(page);
  const base = await cmd(page, 'create_primitive', { type: 'box', width: 50, height: 20, depth: 40, name: 'Base', position: [0, 0, 0], color: '#94a3b8' });
  const torre = await cmd(page, 'create_primitive', { type: 'cylinder', radius: 10, height: 40, segments: 64, name: 'Torre', position: [0, 0, 10], color: '#94a3b8' });
  await cmd(page, 'boolean_operation', { operation: 'union', targetId: base.id, toolIds: [torre.id], resultName: 'Pieza' });
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
  await seleccionar(page, [await page.evaluate(() => (window as any).__s.getState().objects[0].id as string)]);
  await encuadrar(page, 'fit');
  await inspector(page).getByRole('button', { name: 'Detectar estructuras' }).click();
  await inspector(page).getByRole('button', { name: 'Detectar sub-partes' }).click();
  await expect(inspector(page).getByRole('button', { name: 'Separar todas' })).toBeVisible({ timeout: 30_000 });
  await inspector(page).getByRole('button', { name: 'Colorear estructuras' }).click();
  await page.waitForTimeout(800);
  await captura(page, 'estructuras-01-detectadas');
});
