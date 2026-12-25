/**
 * @file e2e/qa28-teclado-menus.spec.ts
 * @description QA28 (lote 7, interfaz Clásica, 1024 × 768, solo teclado): menús de la barra superior (Insertar, Acciones,
 * Idioma, Más, Historial) y diálogos modales (Exportar, Ajustes, Acerca de, puente MCP). Los menús abren con Enter y
 * Espacio, se recorren con flechas y cierran con Escape devolviendo el foco al disparador; los diálogos llevan el foco
 * adentro, lo retienen con Tab y Mayús+Tab, cierran con Escape y devuelven el foco al botón que los abrió.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrir1024, activo, conPiezas, enBody, nombreActivo, sinRuido28 } from './qa28-helpers';

let page: Page;
let errs: string[] = [];
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ locale: 'es-CL' })).newPage();
  errs = await abrir1024(page);
  await conPiezas(page, false);
});
test.afterAll(async () => { await page.context().close(); });

const barra = () => page.locator('.kura-topbar');
const disparador = (nombre: RegExp) => barra().getByRole('button', { name: nombre }).first();
const popups = () => page.locator('[role="menu"]:visible, [role="listbox"]:visible');

const MENUS: Array<{ nombre: string; rx: RegExp; rol: 'menu' | 'listbox' }> = [
  { nombre: 'Insertar', rx: /^Insertar/, rol: 'menu' },
  { nombre: 'Acciones', rx: /^Acciones$/, rol: 'menu' },
  { nombre: 'Idioma', rx: /^Idioma/, rol: 'menu' },
  { nombre: 'Más', rx: /^Más$/, rol: 'menu' },
  { nombre: 'Historial de acciones', rx: /^Historial de acciones/, rol: 'listbox' },
];

for (const m of MENUS) {
  test.describe(`menú ${m.nombre}`, () => {
    test('abre con Enter, mueve el foco con flechas y Escape lo cierra devolviendo el foco al disparador', async () => {
      const d = disparador(m.rx);
      await d.focus();
      await expect(d).toHaveAttribute('aria-expanded', 'false');
      await page.keyboard.press('Enter');
      await expect(d).toHaveAttribute('aria-expanded', 'true');
      await expect(popups().first()).toBeVisible();
      const dentro = () => page.evaluate(() => !!document.activeElement?.closest('[role="menu"], [role="listbox"]'));
      expect(await dentro(), 'el foco debe entrar al menú abierto').toBe(true);
      if (m.rol === 'menu') {
        const a = await nombreActivo(page);
        await page.keyboard.press('ArrowDown');
        const b = await nombreActivo(page);
        expect(b).not.toBe(a);
        await page.keyboard.press('ArrowUp');
        expect(await nombreActivo(page)).toBe(a);
      }
      await page.keyboard.press('Escape');
      await expect(popups()).toHaveCount(0);
      await expect(d).toHaveAttribute('aria-expanded', 'false');
      expect(await enBody(page)).toBe(false);
      await expect(d).toBeFocused();
    });

    test('abre con Espacio', async () => {
      const d = disparador(m.rx);
      await d.focus();
      await page.keyboard.press('Space');
      await expect(d).toHaveAttribute('aria-expanded', 'true');
      await expect(popups().first()).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(popups()).toHaveCount(0);
      await expect(d).toBeFocused();
    });
  });
}

test('Insertar: Enter sobre «Cubo» agrega una pieza, cierra el menú y el foco no cae al cuerpo', async () => {
  const antes = await page.evaluate(() => (window as any).__s.getState().objects.length);
  await disparador(/^Insertar/).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Cubo', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(antes + 1);
  await expect(popups()).toHaveCount(0);
  expect(await enBody(page), 'foco en body tras elegir un ítem de Insertar').toBe(false);
});

test('Acciones: la flecha derecha abre el submenú, la izquierda y Escape lo cierran de a un nivel', async () => {
  await disparador(/^Acciones$/).focus();
  await page.keyboard.press('Enter');
  const grupo = await nombreActivo(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.kura-actions-layer [role="menu"]')).toHaveCount(2);
  await expect.poll(() => nombreActivo(page), 'el submenú toma el foco después de dibujarse').not.toBe(grupo);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.kura-actions-layer [role="menu"]')).toHaveCount(1);
  expect(await nombreActivo(page)).toBe(grupo);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.kura-actions-layer [role="menu"]')).toHaveCount(2);
  await expect.poll(() => nombreActivo(page), 'el submenú toma el foco después de dibujarse').not.toBe(grupo);
  await page.keyboard.press('Escape');
  await expect(page.locator('.kura-actions-layer [role="menu"]')).toHaveCount(1);
  expect(await nombreActivo(page)).toBe(grupo);
  await page.keyboard.press('Escape');
  await expect(popups()).toHaveCount(0);
  await expect(disparador(/^Acciones$/)).toBeFocused();
});

test('Idioma: elegir «English» con flechas y Enter cambia el idioma y el menú se cierra; se restaura', async () => {
  await disparador(/^Idioma/).focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 8 && (await nombreActivo(page)) !== 'English'; i++) await page.keyboard.press('ArrowDown');
  expect(await nombreActivo(page)).toBe('English');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().language)).toBe('en');
  await expect(popups()).toHaveCount(0);
  expect(await enBody(page)).toBe(false);
  await page.evaluate(() => (window as any).__s.getState().setLanguage('es'));
  await expect(disparador(/^Idioma/)).toBeVisible();
});

// QA28-5: un tooltip sin dueño vigente (el botón ya cedió el foco a la lista, cierre pendiente) consumía el primer Escape;
// ya no (`HelpTooltipLayer`, prueba `helpTooltipEscape.test.tsx`).
test('Historial con varias acciones: Escape cierra el listbox y devuelve el foco al botón', async () => {
  const d = disparador(/^Historial de acciones/);
  await d.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox', { name: 'Historial de acciones' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="listbox"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(d).toBeFocused();
});

// ---------------------------------------------------------------------------------------------------------------
// Diálogos modales
// ---------------------------------------------------------------------------------------------------------------
const DIALOGOS: Array<{ nombre: string; rx: RegExp }> = [
  { nombre: 'Exportar', rx: /^Exportar$/ },
  { nombre: 'Ajustes', rx: /^Ajustes$/ },
  { nombre: 'Acerca de', rx: /^Versión .*Acerca de/ },
  { nombre: 'puente MCP', rx: /^Puente MCP/ },
];

for (const dlg of DIALOGOS) {
  test.describe(`diálogo ${dlg.nombre}`, () => {
    const modal = () => page.locator('[role="dialog"]:visible, dialog[open]').last();
    // Un <dialog> modal nativo deja el resto de la página inerte: al salir por el último control el foco pasa un instante
    // al navegador (body) y vuelve; eso no es escapar del diálogo.
    const dentro = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"], dialog[open]') || (document.activeElement === document.body && !!document.querySelector('dialog:modal')));

    test('abre con Enter con el foco adentro y retiene el foco con Tab y Mayús+Tab', async () => {
      const d = disparador(dlg.rx);
      await d.focus();
      await page.keyboard.press('Enter');
      await expect(modal()).toBeVisible();
      expect(await dentro(), 'el foco debe entrar al diálogo').toBe(true);
      const fuera: string[] = [];
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        if (!(await dentro())) fuera.push(`Tab ${i + 1}: ${(await activo(page)).nombre}`);
      }
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Shift+Tab');
        if (!(await dentro())) fuera.push(`Mayús+Tab ${i + 1}: ${(await activo(page)).nombre}`);
      }
      expect(fuera, `el foco escapó del diálogo modal:\n${fuera.join('\n')}`).toEqual([]);
    });

    test('Escape lo cierra y el foco vuelve al botón que lo abrió', async () => {
      await page.keyboard.press('Escape');
      await expect(page.locator('[role="dialog"]:visible, dialog[open]')).toHaveCount(0);
      expect(await enBody(page)).toBe(false);
      await expect(disparador(dlg.rx)).toBeFocused();
    });
  });
}

test('Ajustes: las pestañas se cambian con flechas (tablist) y se restauran', async () => {
  await disparador(/^Ajustes$/).focus();
  await page.keyboard.press('Enter');
  const tabs = page.getByRole('tab');
  await expect(tabs.first()).toBeVisible();
  const sel = tabs.filter({ has: page.locator(':scope[aria-selected="true"]') });
  void sel;
  const activa = () => page.getByRole('tab', { selected: true }).first().textContent();
  await page.getByRole('tab', { selected: true }).first().focus();
  const a = await activa();
  await page.keyboard.press('ArrowRight');
  await expect.poll(activa).not.toBe(a);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(activa).toBe(a);
  await page.keyboard.press('Escape');
  await expect(disparador(/^Ajustes$/)).toBeFocused();
});

test('el panel Proyecto (Enter en «Proyecto») recibe el foco y no deja scroll horizontal', async () => {
  await disparador(/^Proyecto/).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('panel-project-file')).toBeVisible();
  expect(await enBody(page)).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('sin errores de consola', () => {
  expect(sinRuido28(errs)).toEqual([]);
});
