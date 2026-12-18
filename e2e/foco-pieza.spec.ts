/**
 * @file e2e/foco-pieza.spec.ts
 * @description Prueba el arrastre, la cancelación y el historial de una única pieza.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect } from '@playwright/test';
import { abrir, cmd, pasos, seleccionar } from './qa25a-helpers';

test.use({ locale: 'es-CL', hasTouch: true, viewport: { width: 1024, height: 768 } });

test('Mover una pieza guarda un paso al soltar y Escape cancela el arrastre', async ({ page }) => {
  await abrir(page);
  if (!await page.locator('.foco-spaces').isVisible()) await page.getByTestId('layout-switch').click();
  const pieza = await cmd(page, 'create_primitive', {
    type: 'box', width: 12, height: 12, depth: 12, position: [0, 6, 0],
  });
  await seleccionar(page, [pieza.id]);
  await page.keyboard.press('m');
  const panel = page.getByTestId('foco-transform');
  const x = panel.getByRole('spinbutton', { name: 'Mover X' });
  await panel.getByRole('button', { name: 'Aumentar Mover X' }).tap();
  await expect(x).toHaveValue('1');
  await panel.getByRole('button', { name: 'Disminuir Mover X' }).tap();
  await expect(x).toHaveValue('0');
  const n = await pasos(page);

  async function arrastrar() {
    await x.scrollIntoViewIfNeeded();
    const box = await x.boundingBox();
    if (!box) throw new Error('Mover X fuera de pantalla');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 40, { steps: 5 });
  }

  await arrastrar();
  await expect(x).toHaveValue('5');
  expect(await pasos(page)).toBe(n);
  await page.mouse.up();
  await expect.poll(() => pasos(page)).toBe(n + 1);
  await expect(x).toHaveValue('5');

  await arrastrar();
  await expect(x).toHaveValue('10');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(x).toHaveValue('5');
  expect(await pasos(page)).toBe(n + 1);
  await x.blur();
  await page.keyboard.press('Control+z');
  await expect.poll(() => pasos(page)).toBe(n);
  await expect(x).toHaveValue('0');

  await page.locator('.foco-dock .foco-more').click();
  const inspector = page.locator('#kura-inspector-panel');
  const actions = inspector.locator('.foco-action-row').first();
  for (const name of ['Apoyar en la cama', 'Centrar en cama', 'Reiniciar rot/escala']) {
    const button = actions.getByRole('button', { name, exact: true });
    await expect(button).toBeVisible();
    await expect(button.locator('.foco-action-label')).toBeHidden();
    await expect(button).toHaveCSS('width', '44px');
    await expect(button).toHaveCSS('height', '44px');
  }
  await actions.getByRole('button', { name: 'Centrar en cama' }).hover();
  await expect(page.getByRole('tooltip')).toContainText('Centrar en cama');
  await page.mouse.move(300, 325);
  await inspector.getByRole('button', { name: 'Relativo', exact: true }).click();
  const dx = inspector.locator('#kura-precision-translate input').first();
  await dx.fill('2cm');
  const box = await dx.boundingBox();
  if (!box) throw new Error('Falta el desplazamiento relativo');
  const session = await page.context().newCDPSession(page);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  for (const cancel of [true, false]) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, y: point.y - 16 }] });
    await session.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
    await expect(dx).toHaveValue(cancel ? '2cm' : '22');
    expect(await pasos(page)).toBe(n);
  }
  await session.detach();
  await inspector.locator('.kura-precision-apply').click();
  await expect(dx).toHaveValue('0');
  await expect.poll(() => pasos(page)).toBe(n + 1);
  await inspector.getByRole('button', { name: 'Absoluto', exact: true }).click();
  await expect(inspector.locator('#kura-precision-translate input').first()).toHaveValue('22');
  // Recuperar X en relativo prepara -22. El objeto solo cambia al confirmar el delta.
  await inspector.getByRole('button', { name: 'Relativo', exact: true }).click();
  await inspector.locator('#kura-precision-translate .foco-axis-reset').first().tap();
  await expect(dx).toHaveValue('-22');
  expect(await pasos(page)).toBe(n + 1);
  await inspector.locator('.kura-precision-apply').click();
  await expect.poll(() => pasos(page)).toBe(n + 2);
  await inspector.getByRole('button', { name: 'Absoluto', exact: true }).click();
  await expect(inspector.locator('#kura-precision-translate input').first()).toHaveValue('0');
});
