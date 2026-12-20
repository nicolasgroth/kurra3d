/**
 * @file e2e/qa-foco-clasico.spec.ts
 * @description QA de Foco sobre Clásico a 1024 px: menú Historial con teclado y atajos globales N/O.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrir, cmd } from './qa25a-helpers';

test.use({ locale: 'es-CL', viewport: { width: 1024, height: 768 } });

async function escena(page: Page) {
  await abrir(page);
  await expect(page.locator('.kura-app')).not.toHaveAttribute('data-foco', 'true');
  for (let i = 0; i < 3; i++) {
    await cmd(page, 'create_primitive', { type: 'box', size: [20, 20, 20], name: 'N' + i, position: [i * 30, 0, 0] });
  }
}

// Regresión detectada en la evaluación de 3a63163e. El portal vive al final de body.
for (const foco of [false, true]) {
  test(`${foco ? 'Foco' : 'Clásico'}: Tab y Mayús+Tab salen del Historial sin perder el foco`, async ({ page }) => {
    await escena(page);
    if (foco) await page.getByTestId('layout-switch').click();
    else await expect(page.locator('.kura-lang-trigger')).toBeVisible();
    const trigger = page.locator('.kura-history-trigger:visible');
    const menu = page.locator('.kura-history-pop');
    for (const key of ['Tab', 'Shift+Tab']) {
      await trigger.click();
      await expect(menu.getByRole('listbox')).toBeFocused();
      await page.keyboard.press(key);
      await expect(menu).toHaveCount(0, { timeout: 3000 });
      await expect(trigger).not.toBeFocused();
      expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
    }
    await trigger.click();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();

    // La paginación vive dentro del portal y debe poder recorrerse antes de salir.
    await page.evaluate(() => {
      const store = (window as any).__s;
      store.setState({ past: Array(51).fill(store.getState().past[0]) });
    });
    await trigger.click();
    const pages = menu.locator('.kura-history-pages button:enabled');
    await expect(pages).toHaveCount(2);
    // Retroceder de página, avanzar y volver del paginador a la lista con Mayús+Tab.
    const list = menu.getByRole('listbox');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(list).toBeFocused();
    await expect(menu.locator('.kura-history-pages button').first()).toBeDisabled();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(pages.last()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(list).toBeFocused();
    await expect(menu.locator('.kura-history-pages button').last()).toBeDisabled();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(list).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(menu).toHaveCount(0);
    await trigger.click();
    for (const i of [0, 1]) {
      await page.keyboard.press('Tab');
      await expect(pages.nth(i)).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(menu).toHaveCount(0);
    await trigger.click();
    await trigger.click();
    await expect(menu).toHaveCount(0);
  });
}

test('Clásico: N/Mayús+N y O respetan la edición y los diálogos', async ({ page }) => {
  await escena(page);
  const sel = () => page.evaluate(() => JSON.stringify((window as any).__s.getState().selectedIds));
  await page.keyboard.press('n');
  const a = await sel();
  await page.keyboard.press('Shift+N');
  expect(await sel()).not.toBe(a);
  const sidebar = () => page.evaluate(() => (window as any).__s.getState().leftSidebarMode);
  const inicial = await sidebar();
  await page.keyboard.press('o');
  const panel = await sidebar();
  expect(panel).not.toBe(inicial);
  const antes = await sel();
  await page.keyboard.press('Control+k');
  const search = page.locator('.kura-palette-input');
  await expect(search).toBeFocused();
  await page.keyboard.type('non');
  await expect(search).toHaveValue('non');
  expect(await sel()).toBe(antes);
  expect(await sidebar()).toBe(panel);
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  await page.keyboard.press('F1');
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await page.keyboard.press('n');
  await page.keyboard.press('o');
  expect(await sel()).toBe(antes);
  expect(await sidebar()).toBe(panel);
  await expect(page.locator('dialog[open]')).toHaveCount(1);
});
