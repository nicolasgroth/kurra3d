/**
 * @file e2e/vista-de-corte.spec.ts
 * @description Recorrido principal de la Vista de corte (módulo `kura.section-view`, lote 2): con dos cubos de 20 mm
 * se enciende con la tecla X, se escribe la posición con coma decimal y el resumen da 1 contorno y 400 mm² por pieza;
 * se cambia a vertical de frente (el plano sigue pasando por las piezas), se mueve el deslizador, se invierte el lado
 * y se apaga el relleno; nada de eso deja pasos para deshacer; al apagar el módulo en Ajustes › Módulos desaparece el
 * botón y la vista se apaga. Panel a 1024 px.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { expect, test, type Page } from '@playwright/test';
import { abrir, cmd, pasos } from './qa25a-helpers';

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const boton = (page: Page) => page.getByRole('toolbar', { name: 'Vista' }).getByRole('button', { name: 'Vista de corte', exact: true });
const panel = (page: Page) => page.getByTestId('section-view-panel');
const resumen = (page: Page) => page.getByTestId('section-summary-item');
const vacio = (page: Page) => page.locator('body').click({ position: { x: 4, y: 4 } }).catch(() => undefined);

test.describe('Vista de corte', () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test('tecla X, posición con coma, orientación, deslizador, invertir y apagar el módulo', async ({ page }) => {
    test.setTimeout(120000);
    const errs = await abrir(page);
    await page.evaluate(() => localStorage.removeItem('kura3d-modules'));
    await cmd(page, 'create_primitive', { type: 'box', width: 20, height: 20, depth: 20, name: 'Cubo A', position: [-30, 0, 0] });
    await cmd(page, 'create_primitive', { type: 'box', width: 20, height: 20, depth: 20, name: 'Cubo B', position: [30, 0, 0] });
    const pasosAntes = await pasos(page);
    const objetosAntes = await S(page, (s) => JSON.stringify(s.objects.map((o: any) => [o.id, o.position, o.rotation, o.scale, o.mesh.positions.length])));

    // Encender con X: botón pulsado y panel abierto, que cabe en la ventana de 1024 px.
    await vacio(page);
    await page.keyboard.press('x');
    await expect(boton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(panel(page)).toBeVisible();
    const caja = (await panel(page).boundingBox())!;
    expect(caja.x).toBeGreaterThanOrEqual(0);
    expect(caja.x + caja.width).toBeLessThanOrEqual(1024);

    // Posición escrita con coma decimal: el plano horizontal corta los dos cubos por la mitad.
    const posicion = panel(page).getByRole('textbox', { name: 'Posición (Z)' }).or(panel(page).getByRole('spinbutton', { name: 'Posición (Z)' })).first();
    await posicion.fill('10,5');
    await posicion.press('Enter');
    await expect.poll(() => S(page, (s) => s.sectionPlane.heightMm)).toBe(10.5);
    await expect(resumen(page)).toHaveCount(2);
    await expect(resumen(page).first()).toContainText('1 contorno · 400,0 mm² · cerrada');
    await expect(resumen(page).nth(1)).toContainText('Cubo B');

    // Vertical de frente: el plano pasa por el centro de lo visible y sigue cortando las dos piezas.
    await panel(page).getByRole('radio', { name: 'Vertical de frente' }).check();
    await expect(panel(page).getByRole('slider', { name: 'Posición (Y)' })).toBeVisible();
    await expect(resumen(page)).toHaveCount(2);
    await expect(resumen(page).first()).toContainText('400,0 mm²');

    // El deslizador mueve el plano a lo largo del eje y la tapa se recalcula al soltar.
    const deslizador = panel(page).getByRole('slider', { name: 'Posición (Y)' });
    const antes = Number(await deslizador.inputValue());
    await deslizador.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => Number(await deslizador.inputValue())).toBe(antes + 1);
    await expect(resumen(page).first()).toContainText('400,0 mm²');

    // Inclinado con giro: aparecen inclinación y giro.
    await panel(page).getByRole('radio', { name: 'Inclinado' }).check();
    await expect(panel(page).getByRole('slider', { name: 'Inclinación' })).toBeVisible();
    await expect(panel(page).getByRole('slider', { name: 'Giro' })).toBeVisible();
    await panel(page).getByRole('radio', { name: 'Horizontal' }).check();

    // Invertir lado y quitar el relleno: solo cambia la vista.
    const invertir = panel(page).getByRole('button', { name: 'Invertir lado' });
    await invertir.click();
    await expect(invertir).toHaveAttribute('aria-pressed', 'true');
    await panel(page).getByRole('checkbox', { name: 'Rellenar la sección' }).uncheck();
    await expect(resumen(page)).toHaveCount(2);
    expect(await pasos(page)).toBe(pasosAntes);
    expect(await S(page, (s) => JSON.stringify(s.objects.map((o: any) => [o.id, o.position, o.rotation, o.scale, o.mesh.positions.length])))).toBe(objetosAntes);

    // Apagar el módulo en Ajustes › Módulos: el botón desaparece y la vista se apaga.
    await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
    await page.getByRole('tab', { name: 'Módulos' }).click();
    const sw = page.getByRole('switch', { name: 'Vista de corte' });
    await sw.click();
    await expect(sw).not.toBeChecked();
    await page.keyboard.press('Escape');
    await expect(boton(page)).toHaveCount(0);
    expect(await S(page, (s) => s.sectionPlane.enabled)).toBe(false);
    await page.evaluate(() => localStorage.removeItem('kura3d-modules'));
    expect(errs.filter((e) => !/WebGL|GPU/i.test(e))).toEqual([]);
  });
});
