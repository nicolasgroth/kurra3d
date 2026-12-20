/**
 * @file e2e/qa28-teclado-paneles.spec.ts
 * @description QA28 (lote 7, interfaz Clásica, 1024 × 768, solo teclado): abrir y operar los paneles de herramienta sin
 * ratón. Ahuecar, Dividir, Simplificar, Comprobar imprimibilidad, Patrón, Proyectar texto, Cortar, Medir y Alinear y
 * distribuir: el foco entra al panel, se llega a un campo numérico y se cambia su valor, se llega a Aplicar y a Volver,
 * Escape (dos tiempos desde un campo numérico) cierra y devuelve el foco (nunca al cuerpo de la página) y ningún control queda fuera de la ventana ni tapado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import {
  abrir1024, abrirAccionPorTeclado, activo, conPiezas, enBody, escribirEnCampo, llegarAmbos, llegarARolEnPanel, nombreActivo,
  problemaDeDisposicion, sinRuido28, sinScrollHorizontal,
} from './qa28-helpers';

interface Panel {
  nombre: string;
  grupo: RegExp;
  item: RegExp;
  dos?: boolean;
  grande?: boolean;
  /** Nombre del campo numérico; sin nombre accesible se llega por rol (spinbutton). */
  numerico: RegExp | null;
  valor: string;
  aplicar: RegExp;
}

const PANELES: Panel[] = [
  { nombre: 'Ahuecar', grupo: /^Preparar/, item: /^Ahuecar/, numerico: /^Grosor de pared$/, valor: '3', aplicar: /^Aplicar ahuecado$/ },
  { nombre: 'Dividir para imprimir', grupo: /^Preparar/, item: /^Dividir para imprimir/, grande: true, numerico: /^Ancho X \(mm\)$/, valor: '150', aplicar: /^Dividir$/ },
  { nombre: 'Simplificar', grupo: /^Malla/, item: /^Simplificar/, numerico: /^Arista objetivo \(mm\)$/, valor: '0.8', aplicar: /^Simplificar$/ },
  { nombre: 'Comprobar imprimibilidad', grupo: /^Analizar/, item: /^Revisar si se puede/, numerico: /^Pared mínima$/, valor: '1.2', aplicar: /^Validar imprimibilidad$/ },
  { nombre: 'Patrón', grupo: /^Posición y tipo/, item: /^Patrón/, numerico: /^Piezas en total$/, valor: '4', aplicar: /^Aplicar patrón$/ },
  { nombre: 'Proyectar texto o SVG', grupo: /^Preparar/, item: /^Proyectar texto/, numerico: null, valor: '20', aplicar: /^Proyectar sobre/ },
];

const volver = (page: Page) => page.getByRole('button', { name: 'Volver', exact: true });
const enPanel = (a: { x: number; y: number }) => a.x >= 700 && a.y >= 50 && a.y < 700;

let errs: string[] = [];

for (const p of PANELES) {
  test.describe(`panel ${p.nombre} solo con teclado`, () => {
    test.describe.configure({ mode: 'serial' });
    let page: Page;
    test.beforeAll(async ({ browser }) => {
      page = await (await browser.newContext({ locale: 'es-CL' })).newPage();
      errs = await abrir1024(page);
      await conPiezas(page, p.dos, p.grande);
    });
    test.afterAll(async () => { await page.context().close(); });

    test('se abre desde Acciones, el foco entra al panel y la disposición cabe en 1024 px', async () => {
      await abrirAccionPorTeclado(page, p.grupo, p.item);
      await expect(volver(page)).toBeVisible({ timeout: 20_000 });
      await expect.poll(async () => enPanel(await activo(page)), { timeout: 10_000, message: 'el foco debe entrar al panel' }).toBe(true);
      expect(await sinScrollHorizontal(page)).toBe(true);
      // Recorre el panel con Tab: cada parada dentro de la ventana y sin tapar.
      const problemas: string[] = [];
      for (let i = 0; i < 70; i++) {
        const a = await activo(page);
        if (!enPanel(a)) break;
        const pr = await problemaDeDisposicion(page);
        if (pr) problemas.push(pr);
        await page.keyboard.press('Tab');
      }
      expect(problemas, problemas.join('\n')).toEqual([]);
      expect(await sinScrollHorizontal(page)).toBe(true);
    });

    test('llega a un campo numérico y cambia su valor con el teclado', async () => {
      const llego = p.numerico ? await llegarAmbos(page, p.numerico) : await llegarARolEnPanel(page, 'spinbutton') || await llegarARolEnPanel(page, 'spinbutton', true);
      expect(llego, 'campo numérico alcanzable').toBe(true);
      await expect(page.locator('input:focus')).toBeVisible();
      await page.keyboard.press('Control+A');
      await page.keyboard.type(p.valor);
      expect((await page.locator('input:focus').inputValue()).replace(',', '.')).toBe(p.valor);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      // El valor se confirmó (no volvió al anterior) y el campo sigue siendo alcanzable.
      expect((await page.locator('input:focus').inputValue()).replace(',', '.')).toBe(p.valor);
    });

    test('llega a Aplicar y a Volver con Tab / Mayús+Tab', async () => {
      if (p.nombre === 'Dividir para imprimir') await expect(page.getByRole('button', { name: 'Dividir', exact: true })).toBeEnabled({ timeout: 60_000 });
      expect(await llegarAmbos(page, p.aplicar), 'botón de aplicar alcanzable').toBe(true);
      expect(await llegarAmbos(page, /^Volver$/), 'botón Volver alcanzable').toBe(true);
    });

    test('Volver con Enter cierra el panel y el foco no cae al cuerpo', async () => {
      expect(await llegarAmbos(page, /^Volver$/)).toBe(true);
      await page.keyboard.press('Enter');
      await expect(volver(page)).toHaveCount(0);
      expect(await enBody(page), 'foco en body tras cerrar con Volver').toBe(false);
    });

    test('Escape con el foco en un botón del panel lo cierra y el foco vuelve a Acciones', async () => {
      await abrirAccionPorTeclado(page, p.grupo, p.item);
      await expect(volver(page)).toBeVisible({ timeout: 20_000 });
      await expect.poll(async () => enPanel(await activo(page)), { timeout: 10_000 }).toBe(true);
      expect(await llegarAmbos(page, /^Volver$/)).toBe(true);
      await page.keyboard.press('Escape');
      await expect(volver(page)).toHaveCount(0);
      expect(await enBody(page), 'foco en body tras Escape').toBe(false);
      expect(await nombreActivo(page)).toMatch(/^Acciones$/);
    });

    // Escape de dos tiempos: el primero revierte el campo (el foco se queda en él con el panel abierto) y el segundo cierra.
    test('Escape desde el campo numérico: el primero revierte y deja el foco en el campo; el segundo cierra y el foco vuelve a Acciones', async () => {
      await abrirAccionPorTeclado(page, p.grupo, p.item);
      await expect(volver(page)).toBeVisible({ timeout: 20_000 });
      await expect.poll(async () => enPanel(await activo(page)), { timeout: 10_000 }).toBe(true);
      expect(await llegarARolEnPanel(page, 'spinbutton') || await llegarARolEnPanel(page, 'spinbutton', true)).toBe(true);
      // Se marca el campo enfocado para seguir a ese mismo elemento (con `input:focus` cualquier otro campo enfocado pasaría).
      await page.evaluate(() => (document.activeElement as HTMLElement).setAttribute('data-qa28-campo', ''));
      const campo = page.locator('input[data-qa28-campo]');
      await expect(campo).toHaveCount(1);
      const antes = await campo.inputValue();
      // Edita sin confirmar y pulsa Escape: vuelve el valor anterior y el foco sigue en ese mismo campo.
      await page.keyboard.press('Control+A');
      await page.keyboard.type('9');
      expect(await campo.inputValue()).not.toBe(antes);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      expect(await enBody(page), 'foco en body tras el primer Escape en el campo').toBe(false);
      await expect(campo).toBeFocused();
      expect(await campo.inputValue()).toBe(antes);
      await expect(volver(page)).toHaveCount(1);
      // El segundo cierra el panel y el foco vuelve a Acciones.
      await page.keyboard.press('Escape');
      await expect(volver(page)).toHaveCount(0);
      expect(await enBody(page)).toBe(false);
      expect(await nombreActivo(page)).toMatch(/^Acciones$/);
    });

    test('sin errores de consola', async () => {
      expect(sinRuido28(errs)).toEqual([]);
    });
  });
}
