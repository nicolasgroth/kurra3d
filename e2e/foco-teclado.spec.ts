/**
 * @file e2e/foco-teclado.spec.ts
 * @description Comprueba el foco y Escape en la lista de piezas y en Proyecto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test } from '@playwright/test';
import { abrir, cmd, pasos, seleccionar } from './qa25a-helpers';

test.use({ locale: 'es-CL', viewport: { width: 1024, height: 768 } });

test.beforeEach(async ({ page }) => {
  await abrir(page);
  // Activar con teclado evita dejar el puntero sobre una ayuda al cambiar la barra de ancho.
  if (!await page.locator('.foco-spaces').isVisible()) await page.getByTestId('layout-switch').press('Enter');
  await expect(page.locator('.foco-spaces')).toBeVisible();
});

test('O enfoca el buscador y Escape primero borra y luego cierra la lista', async ({ page }) => {
  const pieza = await cmd(page, 'create_primitive', { type: 'box', name: 'Cubo', width: 12, height: 12, depth: 12 });
  await seleccionar(page, [pieza.id]);
  const antes = await pasos(page);
  const boton = page.locator('button[aria-keyshortcuts="O"]');
  const buscar = page.getByPlaceholder('Buscar objeto…');
  await page.keyboard.press('o');
  await expect(buscar).toBeFocused();
  await page.keyboard.type('cubo');
  await expect(buscar).toHaveValue('cubo');
  await page.keyboard.press('Escape');
  await expect(buscar).toHaveValue('');
  await expect(page.getByRole('tree')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(buscar).toBeHidden();
  await expect(boton).toHaveAttribute('aria-pressed', 'false');
  await expect(boton).toBeFocused();
  expect(await page.evaluate(() => (window as any).__s.getState().selectedIds)).toEqual([pieza.id]);
  expect(await pasos(page)).toBe(antes);

  const contador = page.locator('.foco-counter');
  await contador.focus();
  await page.keyboard.press('o');
  await expect(buscar).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('tree')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(boton).toBeFocused();
  await contador.press('Enter');
  await expect(buscar).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('tree')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(contador).toBeFocused();
});

test('M, R y S desde Proyecto conservan la selección y el historial', async ({ page }) => {
  const pieza = await cmd(page, 'create_primitive', { type: 'box', width: 12, height: 12, depth: 12 });
  await seleccionar(page, [pieza.id]);
  const antes = await pasos(page);
  const boton = page.locator('.kura-topbar .kura-project-trigger');
  const titulo = page.getByRole('heading', { name: 'Proyecto', exact: true });
  for (const [tecla, herramienta] of [['m', 'Mover'], ['r', 'Rotar'], ['s', 'Escalar']]) {
    await boton.press('Enter');
    await expect(titulo).toBeFocused();
    await page.keyboard.press(tecla);
    await expect(titulo).toBeHidden();
    await expect(page.getByRole('region', { name: herramienta, exact: true })).toBeVisible();
    expect(await page.evaluate(() => (window as any).__s.getState().selectedIds)).toEqual([pieza.id]);
    expect(await pasos(page)).toBe(antes);
  }
});

test('Esc distingue una lista vacía, la edición del nombre y la lista de piezas', async ({ page }) => {
  const lista = page.locator('#kura-shapes-panel');
  const boton = page.locator('button[aria-keyshortcuts="O"]');
  await page.keyboard.press('o');
  await expect(lista).toBeVisible();
  await expect(boton).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(lista).toBeHidden();

  const pieza = await cmd(page, 'create_primitive', { type: 'box', name: 'Original' });
  await seleccionar(page, [pieza.id]);
  await page.keyboard.press('F2');
  const campo = page.locator('.kura-scene-rename');
  await expect(campo).toBeFocused();
  await campo.fill('Cambio descartado');
  await page.keyboard.press('Escape');
  await expect(campo).toBeHidden();
  await expect(lista.getByText('Original', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(lista).toBeHidden();
  await expect(boton).toBeFocused();
});

test('El inspector devuelve el foco a su origen y Proyecto conserva su editor a 1440 px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const pieza = await cmd(page, 'create_primitive', { type: 'box', name: 'Base' });
  await seleccionar(page, [pieza.id]);
  const detalles = page.locator('[data-foco-details]');
  const inspector = page.locator('#kura-inspector-panel');
  const proyecto = page.locator('.kura-topbar .kura-project-trigger');
  await detalles.press('Enter');
  const titulo = inspector.locator('.kura-ctx-heading');
  await expect(inspector).toHaveAttribute('data-context', 'object');
  await expect(titulo).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(detalles).toBeFocused();
  await expect(inspector).toBeHidden();

  const ficha = page.locator('.foco-dock .foco-more');
  await ficha.press('Enter');
  await expect(titulo).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ficha).toBeFocused();

  await proyecto.press('Enter');
  await expect(inspector).toHaveAttribute('data-context', 'project');
  const lapiz = inspector.getByRole('button', { name: 'Cambiar nombre del proyecto' });
  await lapiz.press('Enter');
  const nombre = inspector.locator('.kura-project-name-edit input');
  await expect(nombre).toBeFocused();
  await nombre.fill('Descartar');
  await page.keyboard.press('Escape');
  await expect(lapiz).toBeFocused();
  await expect(inspector).toHaveAttribute('data-context', 'project');
});
