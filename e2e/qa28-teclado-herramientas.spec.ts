/**
 * @file e2e/qa28-teclado-herramientas.spec.ts
 * @description QA28 (lote 7, interfaz Clásica, 1024 × 768, solo teclado): herramientas de la barra vertical y menús de
 * posición. Cortar (panel con campos numéricos, Ejecutar corte y Volver), Medir (tarjeta flotante alcanzable, modos con
 * teclado, Escape sale de la herramienta) y Alinear y distribuir (submenú con dos piezas: Enter alinea y cierra).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import {
  abrir1024, abrirAccionPorTeclado, activo, conPiezas, enBody, escribirEnCampo, llegarAmbos, llegarARolEnPanel, nombreActivo,
  problemaDeDisposicion, sinRuido28, sinScrollHorizontal,
} from './qa28-helpers';

let page: Page;
let errs: string[] = [];
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ locale: 'es-CL' })).newPage();
  errs = await abrir1024(page);
  await conPiezas(page, true);
});
test.afterAll(async () => { await page.context().close(); });

const rail = () => page.getByRole('toolbar', { name: 'Herramientas' });
const volver = () => page.getByRole('button', { name: 'Volver', exact: true });
const herramienta = async (nombre: RegExp) => {
  const b = rail().getByRole('button', { name: nombre });
  await b.focus();
  await page.keyboard.press('Enter');
  return b;
};

test.describe('Cortar', () => {
  test('Enter en «Cortar» abre el panel con el foco adentro y la disposición cabe en 1024 px', async () => {
    await page.evaluate(() => { const s = (window as any).__s; s.setState({ selectedIds: [s.getState().objects[0].id] }); });
    await herramienta(/^Cortar/);
    await expect(page.locator('#cut-axis')).toBeVisible();
    await expect(page.locator('#cut-axis')).toBeFocused();
    expect(await sinScrollHorizontal(page)).toBe(true);
    const problemas: string[] = [];
    for (let i = 0; i < 40; i++) {
      const a = await activo(page);
      if (a.x < 700 || a.y >= 700) break;
      const pr = await problemaDeDisposicion(page);
      if (pr) problemas.push(pr);
      await page.keyboard.press('Tab');
    }
    expect(problemas, problemas.join('\n')).toEqual([]);
  });

  test('llega al campo de desplazamiento, cambia su valor y llega a Ejecutar corte y a Volver', async () => {
    expect(await llegarARolEnPanel(page, 'spinbutton') || await llegarARolEnPanel(page, 'spinbutton', true)).toBe(true);
    await expect(page.locator('#cut-offset-number')).toBeFocused();
    await escribirEnCampo(page, '5');
    await page.keyboard.press('Shift+Tab');
    expect((await page.locator('input:focus').inputValue()).replace(',', '.')).toBe('5');
    expect(await llegarAmbos(page, /Ejecutar Corte/i)).toBe(true);
    expect(await llegarAmbos(page, /^Volver$/)).toBe(true);
  });

  test('Escape desde un botón del panel lo cierra y el foco no cae al cuerpo', async () => {
    expect(await llegarAmbos(page, /^Volver$/)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(volver()).toHaveCount(0);
    expect(await enBody(page), 'foco en body tras cerrar Cortar con Escape').toBe(false);
  });
});

test.describe('Medir', () => {
  test('Enter en «Medir» activa la herramienta, el foco queda en el botón y la tarjeta se alcanza con Tab', async () => {
    const b = await herramienta(/^Medir/);
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('measure-panel')).toBeVisible();
    await expect(b).toBeFocused();
    let llego = false;
    for (let i = 0; i < 80 && !llego; i++) {
      await page.keyboard.press('Tab');
      llego = await page.evaluate(() => !!document.activeElement?.closest('[data-testid="measure-panel"]'));
    }
    expect(llego, 'la tarjeta de Medir no es alcanzable con Tab').toBe(true);
  });

  test('los modos de medida se eligen con teclado (aria-pressed) y la tarjeta cabe en la ventana', async () => {
    const modos = page.getByTestId('measure-panel').locator('.kura-measure-modes').first().getByRole('button');
    const n = await modos.count();
    expect(n).toBeGreaterThan(1);
    await modos.nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(modos.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await modos.nth(0).focus();
    await page.keyboard.press('Space');
    await expect(modos.nth(0)).toHaveAttribute('aria-pressed', 'true');
    const caja = await page.getByTestId('measure-panel').boundingBox();
    expect(caja && caja.x >= 0 && caja.y >= 0 && caja.x + caja.width <= 1024 && caja.y + caja.height <= 768).toBe(true);
    expect(await sinScrollHorizontal(page)).toBe(true);
  });

  test('Escape sale de la herramienta y el foco no cae al cuerpo', async () => {
    await page.getByTestId('measure-panel').locator('.kura-measure-modes').first().getByRole('button').first().focus();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('measure-panel')).toHaveCount(0);
    expect(await enBody(page), 'foco en body tras salir de Medir con Escape').toBe(false);
  });
});

test.describe('Alinear y distribuir (dos piezas)', () => {
  test('el submenú se abre con teclado; Enter en «Izq. (X)» alinea las dos piezas, cierra el menú y el foco no cae al cuerpo', async () => {
    await page.evaluate(() => { const s = (window as any).__s; s.setState({ selectedIds: s.getState().objects.map((o: any) => o.id) }); });
    await page.getByRole('button', { name: /^Seleccionar/ }).focus();
    await page.keyboard.press('Enter');
    const minX = () => page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => o.position[0] - 0));
    const antes = await minX();
    expect(Math.abs(antes[0] - antes[1])).toBeGreaterThan(1);
    await abrirAccionPorTeclado(page, /^Posición y tipo/, /^Alinear y distribuir/);
    await page.keyboard.press('ArrowRight');
    // El submenú toma el foco después de dibujarse.
    await expect.poll(() => nombreActivo(page)).toBe('Izq. (X)');
    await page.keyboard.press('Enter');
    await expect.poll(async () => { const p = await minX(); return Math.abs(p[0] - p[1]) < 0.01 || p[0] !== antes[0] || p[1] !== antes[1]; }).toBe(true);
    await expect(page.locator('.kura-actions-layer [role="menu"]')).toHaveCount(0);
    expect(await enBody(page), 'foco en body tras alinear').toBe(false);
  });
});

test('sin errores de consola', () => {
  expect(sinRuido28(errs)).toEqual([]);
});
