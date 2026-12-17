import { expect, test } from '@playwright/test';
import { abrir, cmd, pasos, seleccionar } from './qa25a-helpers';

test.use({ locale: 'es-CL', viewport: { width: 1440, height: 900 } });

test('El inspector sigue la selección al alternar Placas, Foco y Clásico sin editar la escena', async ({ page }) => {
  await abrir(page);
  const cambiar = page.getByTestId('layout-switch');
  const placas = page.locator('.foco-spaces [data-mode="print"]');
  if (!await placas.isVisible()) await cambiar.click();
  await placas.click();
  await expect(placas).toHaveAttribute('aria-checked', 'true');

  const cubo = (name: string, color: string, x: number) => cmd(page, 'create_primitive', {
    type: 'box', width: 20, height: 20, depth: 20, position: [x, 10, 0], name, color,
  });
  const a = await cubo('Rojo', '#ff0000', -18);
  const b = await cubo('Azul', '#0000ff', 18);
  const historial = await pasos(page);
  await seleccionar(page, [b.id]);
  await page.getByTestId('foco-single-plate').click();
  const ficha = page.getByTestId('foco-plate-summary');
  await expect(ficha).toBeVisible();
  await expect(ficha.locator('dd')).toHaveText('2');

  const colores = page.locator('.foco-filaments:visible .kura-color-dot');
  await seleccionar(page, [a.id]);
  await expect(ficha).toBeHidden();
  await expect(colores).toHaveCount(1);
  await expect(colores).toHaveCSS('background-color', 'rgb(255, 0, 0)');

  await seleccionar(page, [a.id, b.id]);
  const panel = page.getByTestId('panel-multi');
  await expect(panel).toBeVisible();
  await expect(colores).toHaveCount(2);
  const alinear = panel.locator('.kura-align-grid');
  const barra = page.getByTestId('floating-action-bar');
  const accesos = barra.locator('[data-action="boolean"], [data-action="align"]');
  await cambiar.click();
  await expect(placas).toBeHidden();
  await expect(alinear).toBeVisible();
  await expect(accesos).toHaveCount(0);
  await cambiar.click();
  await expect(placas).toHaveAttribute('aria-checked', 'true');
  await expect(alinear).toBeHidden();

  const visor = page.locator('.kura-viewport-wrap canvas').first();
  for (const accion of ['boolean', 'align', 'group']) {
    const boton = panel.locator(`[data-foco-section="${accion}"]`);
    if (accion === 'group') {
      await boton.click();
    } else {
      await visor.hover({ position: { x: 100, y: 100 } });
      await expect(accesos).toHaveCount(2);
      await barra.locator(`[data-action="${accion}"]`).click();
    }
    await expect(boton).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.locator('.foco-section-content:visible')).toHaveCount(1);
    await expect(boton.locator('..').locator('.foco-section-content :is(button, input):visible').first()).toBeVisible();
    if (accion === 'align') await expect(alinear).toBeVisible();
    else await expect(alinear).toBeHidden();
    expect(await pasos(page)).toBe(historial);
  }

  await seleccionar(page, [b.id]);
  await expect(panel).toBeHidden();
  await visor.hover({ position: { x: 100, y: 100 } });
  await expect(barra).toBeVisible();
  await expect(accesos).toHaveCount(0);
  await expect(colores).toHaveCSS('background-color', 'rgb(0, 0, 255)');
  expect(await pasos(page)).toBe(historial);
});