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
  await page.keyboard.press('Escape');
  await expect(buscar).toBeHidden();
  await expect(boton).toBeFocused();

  await page.keyboard.press('o');
  await expect(buscar).toBeFocused();
  await page.keyboard.type('cubo');
  await expect(buscar).toHaveValue('cubo');
  await page.keyboard.press('Escape');
  await expect(buscar).toHaveValue('');
  await expect(buscar).toBeFocused();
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

test('Cambiar de pieza en Clásico antes de F8 descarta el Proyecto anterior', async ({ page }) => {
  await page.keyboard.press('F8');
  await expect(page.locator('.foco-spaces')).toBeHidden();
  const a = await cmd(page, 'create_primitive', { type: 'box', name: 'Uno', position: [-25, 0, 0] });
  const b = await cmd(page, 'create_primitive', { type: 'box', name: 'Dos', position: [25, 0, 0] });
  await seleccionar(page, [a.id]);
  const antes = await pasos(page);
  const inspector = page.locator('#kura-inspector-panel');
  await page.locator('.kura-topbar .kura-project-trigger').press('Enter');
  await expect(inspector).toHaveAttribute('data-context', 'project');
  await page.getByRole('treeitem').filter({ hasText: 'Dos' }).click();
  await expect(inspector).toHaveAttribute('data-context', 'object');
  await page.keyboard.press('F8');
  const detalles = page.locator('[data-foco-details]');
  await expect(detalles).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.foco-dock .foco-more')).toBeVisible();
  await detalles.press('Enter');
  await expect(inspector.locator('.kura-ctx-heading')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(detalles).toBeFocused();
  await expect(inspector).toBeHidden();
  expect(await page.evaluate(() => (window as any).__s.getState().selectedIds)).toEqual([b.id]);
  expect(await pasos(page)).toBe(antes);
});

test('En un grupo Esc limpia el filtro, cierra la lista y luego sale del grupo', async ({ page }) => {
  const a = await cmd(page, 'create_primitive', { type: 'box', name: 'Uno', position: [-25, 0, 0] });
  const b = await cmd(page, 'create_primitive', { type: 'box', name: 'Dos', position: [25, 0, 0] });
  await seleccionar(page, [a.id, b.id]);
  await page.keyboard.press('Control+g');
  const grupo = () => page.evaluate(() => (window as any).__s.getState().groupContextId);
  await page.keyboard.press('n');
  await expect.poll(grupo).toBeTruthy();
  const dentro = await grupo();
  const antes = await pasos(page);
  const buscar = page.getByPlaceholder('Buscar objeto…');
  const seleccion = () => page.evaluate(() => (window as any).__s.getState().selectedIds);
  const piezas = await seleccion();
  for (const origen of ['tecla', 'contador', 'árbol']) {
    const boton = page.locator(origen === 'contador' ? '.foco-counter' : 'button[aria-keyshortcuts="O"]');
    if (origen !== 'contador') await page.keyboard.press('o');
    else await boton.press('Enter');
    await expect(buscar).toBeFocused();
    if (origen === 'contador') {
      await buscar.fill('Dos');
      await page.keyboard.press('Escape');
      await expect(buscar).toHaveValue('');
      await expect(buscar).toBeFocused();
    }
    if (origen === 'árbol') {
      await page.keyboard.press('Tab');
      await expect(page.getByRole('tree')).toBeFocused();
    }
    await page.keyboard.press('Escape');
    await expect(buscar).toBeHidden();
    await expect(boton).toBeFocused();
    expect(await grupo()).toBe(dentro);
    expect(await seleccion()).toEqual(piezas);
  }
  await page.keyboard.press('Escape');
  await expect.poll(grupo).toBeNull();
  expect(await pasos(page)).toBe(antes);
});

test('F8 desde Buscar y un eje conserva el filtro y confirma solo valores válidos', async ({ page }) => {
  const a = await cmd(page, 'create_primitive', { type: 'box', name: 'Cubo', position: [0, 6, 0] });
  await seleccionar(page, [a.id]);
  const antes = await pasos(page);
  const espacios = page.locator('.foco-spaces');
  const buscar = page.getByPlaceholder('Buscar objeto…');
  await page.keyboard.press('o');
  await expect(buscar).toBeFocused();
  await buscar.fill('Cubo');
  await page.keyboard.press('F8');
  await expect(espacios).toBeHidden();
  await expect(buscar).toHaveValue('Cubo');
  await buscar.press('F8');
  await expect(espacios).toBeVisible();
  await expect(buscar).toBeHidden();
  await expect(page.getByTestId('layout-switch')).toBeFocused();
  await page.keyboard.press('m');
  const x = page.getByTestId('foco-transform').getByRole('spinbutton', { name: 'Mover X' });
  await x.fill('23');
  await x.press('F8');
  await expect(espacios).toBeHidden();
  const posicion = () => page.evaluate(() => (window as any).__s.getState().objects[0].position[0]);
  expect(await posicion()).toBe(23);
  expect(await pasos(page)).toBe(antes + 1);
  await page.keyboard.press('F8');
  await expect(espacios).toBeVisible();
  await x.fill('7+');
  await x.press('F8');
  await expect(espacios).toBeHidden();
  await expect(page.locator('.kura-toast').filter({ hasText: 'último valor válido' })).toBeVisible();
  expect(await posicion()).toBe(23);
  expect(await pasos(page)).toBe(antes + 1);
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
  // El pie de Escalar debe ser alcanzable en la ficha compacta de 1024 × 768.
  const ayuda = page.getByTestId('foco-transform').locator('.ft-apply small').first();
  await ayuda.scrollIntoViewIfNeeded();
  await expect(ayuda).toBeInViewport({ ratio: 0.98 });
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

test('Proyecto devuelve el foco y conserva el contexto en Foco y Clásico', async ({ page }) => {
  const crear = (x: number) => cmd(page, 'create_primitive', {
    type: 'box', width: 12, height: 12, depth: 12, position: [x, 6, 0],
  });
  const a = await crear(-20);
  const b = await crear(20);
  const antes = await pasos(page);
  const proyecto = page.locator('.kura-topbar .kura-project-trigger');
  const inspector = page.locator('#kura-inspector-panel');
  const ficha = page.locator('.foco-dock .foco-more');
  async function abrirYCerrar(ids: string[]) {
    await proyecto.press('Enter');
    await expect(inspector.getByRole('heading', { name: 'Proyecto', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(proyecto).toBeFocused();
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().projectPanelPin)).toBeNull();
    expect(await page.evaluate(() => (window as any).__s.getState().selectedIds)).toEqual(ids);
    expect(await pasos(page)).toBe(antes);
  }
  for (const foco of [true, false]) {
    if (!foco) await page.getByTestId('layout-switch').press('Enter');
    await expect(page.locator('.foco-spaces')).toBeVisible({ visible: foco });
    for (const ids of [[], [a.id, b.id], [a.id]]) {
      await seleccionar(page, ids);
      await abrirYCerrar(ids);
      if (ids.length > 1) await expect(page.getByTestId('panel-multi')).toBeVisible();
      if (foco && ids.length === 1) await expect(ficha).toBeVisible();
    }
  }

  await page.getByTestId('layout-switch').press('Enter');
  await ficha.press('Enter');
  await expect(inspector).toHaveAttribute('data-context', 'object');
  await abrirYCerrar([a.id]);
  await expect(inspector).toHaveAttribute('data-context', 'object');
  await page.keyboard.press('Escape');
  await expect(ficha).toBeFocused();
  expect(await page.evaluate(() => (window as any).__s.getState().selectedIds)).toEqual([a.id]);
  expect(await pasos(page)).toBe(antes);
});
