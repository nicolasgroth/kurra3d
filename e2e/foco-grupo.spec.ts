/**
 * @file e2e/foco-grupo.spec.ts
 * @description Comprueba el ajuste manual de grupos con ratón y pantalla táctil.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Locator } from '@playwright/test';
import { abrir, cmd, pasos, seleccionar } from './qa25a-helpers';

test.use({ locale: 'es-CL', hasTouch: true, viewport: { width: 1024, height: 768 } });

async function centro(el: Locator) {
  await el.scrollIntoViewIfNeeded();
  const box = await el.boundingBox();
  if (!box) throw new Error('Falta el campo de ajuste en pantalla');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('Ajustar un conjunto con ratón y tacto solo transforma al aplicar', async ({ page }) => {
  await abrir(page);
  if (!await page.locator('.foco-spaces').isVisible()) await page.getByTestId('layout-switch').click();
  const crear = (x: number) => cmd(page, 'create_primitive', {
    type: 'box', width: 12, height: 12, depth: 12, position: [x, 6, 0],
  });
  const a = await crear(-20);
  const b = await crear(20);
  await seleccionar(page, [a.id, b.id]);
  const panel = page.getByTestId('panel-multi');
  await panel.locator('[data-foco-section=group]').click();
  const n = await pasos(page);
  const tools = panel.locator('.kura-group-card-actions button:visible, .foco-group-modes button:visible');
  await expect(tools).toHaveCount(5);
  const tops = await tools.evaluateAll(buttons => buttons.map(el => el.getBoundingClientRect().top));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
  const field = (axis: string) => panel.getByRole('spinbutton', { name: 'Mover (mm) ' + axis });
  const x = field('X');
  const pos = await centro(x);
  await page.mouse.move(pos.x, pos.y);
  await page.mouse.down();
  await page.mouse.move(pos.x, pos.y - 40, { steps: 5 });
  await expect(x).toHaveValue('5');
  await page.keyboard.down('Shift');
  await page.mouse.move(pos.x, pos.y - 48);
  await page.keyboard.up('Shift');
  await expect(x).toHaveValue('15');
  await page.mouse.up();

  // Enviar el gesto al navegador comprueba la captura y la cancelación del puntero táctil.
  const session = await page.context().newCDPSession(page);
  const swipe = async (el: Locator, dy: number, cancel: boolean) => {
    const point = await centro(el);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, y: point.y + dy }] });
    await session.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
  };
  await swipe(panel.locator('[data-axis="Y"] .foco-number-grip'), 24, false);
  await expect(field('Y')).toHaveValue('-3');
  await swipe(field('Z'), -40, false);
  await expect(field('Z')).toHaveValue('5');
  await swipe(field('Z'), 16, true);
  await expect(field('Z')).toHaveValue('5');
  await session.detach();
  const restore = panel.getByRole('button', { name: 'Restablecer Z' });
  await restore.tap();
  await expect(field('Z')).toHaveValue('0');
  await expect(restore).toBeDisabled();
  await expect(field('Y')).toHaveValue('-3');
  const button = panel.getByRole('button', { name: 'Disminuir Mover (mm) X' });
  expect(await button.evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(44);
  await button.tap();
  await expect(x).toHaveValue('14');
  await x.click();
  await page.keyboard.type('2,5');
  await expect(x).toHaveValue('2,5');
  // Un paso que cruza la escala mínima no se arrastra al soltar Shift.
  await panel.getByRole('button', { name: 'Escalar', exact: true }).click();
  const scale = panel.getByRole('spinbutton');
  await scale.fill('10');
  const pct = await centro(scale);
  await page.mouse.move(pct.x, pct.y);
  await page.mouse.down();
  await page.keyboard.down('Shift');
  await page.mouse.move(pct.x, pct.y + 8);
  await page.keyboard.up('Shift');
  await page.mouse.move(pct.x, pct.y + 16);
  await page.mouse.up();
  await expect(scale).toHaveValue('9');
  await panel.getByRole('button', { name: 'Mover', exact: true }).click();
  await expect(x).toHaveValue('2,5');
  expect(await pasos(page)).toBe(n);
  await panel.getByRole('button', { name: 'Aplicar', exact: true }).click();
  expect(await pasos(page)).toBe(n + 1);
  await expect(x).toHaveValue('0');
  await page.keyboard.press('Control+z');
  await expect.poll(() => pasos(page)).toBe(n);
});
