/**
 * @file e2e/foco-inspector.spec.ts
 * @description Verifica los cambios de selección, diseño, ayudas y notas de placa.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test } from '@playwright/test';
import { enlazarStores } from './store-link';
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
  const titulo = panel.locator('[data-foco-section="group"]');
  await expect(titulo).toHaveCSS('text-transform', 'uppercase');
  await expect(panel.locator('.foco-filaments .kura-filament-chip').first()).toHaveCSS('text-transform', 'none');
  const alinear = panel.locator('.kura-align-grid');
  const barra = page.getByTestId('floating-action-bar');
  const accesos = barra.locator('[data-action="boolean"], [data-action="align"]');
  await cambiar.click();
  await expect(placas).toBeHidden();
  await expect(alinear).toBeVisible();
  await expect(accesos).toHaveCount(0);
  // Invocar el atajo global sin activar el botón de cambio de disposición.
  await page.keyboard.press('F8');
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().selectedIds)).toEqual([a.id, b.id]);
  expect(await pasos(page)).toBe(historial);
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
    const cuerpo = await boton.getAttribute('aria-controls');
    await expect(panel.locator(`[id="${cuerpo}"] :is(button, input):visible`).first()).toBeVisible();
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

  // La navegación por propiedades y el menú de variantes no deben mover la pieza.
  await page.locator('.foco-dock:visible .foco-more').click();
  const objeto = page.getByTestId('panel-object');
  const transformar = objeto.locator('[data-fold="transform"]');
  await expect(transformar).toHaveCSS('text-transform', 'uppercase');
  await transformar.focus();
  await page.keyboard.press('ArrowDown');
  await expect(objeto.locator('[data-fold="geometry"]')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(objeto.locator('[data-fold="identity"]')).toBeFocused();
  const opciones = objeto.locator('.kura-op-variant').first();
  await expect(opciones).toBeVisible();
  expect(await opciones.locator('svg').evaluate(icono => icono.getBoundingClientRect().width)).toBeGreaterThanOrEqual(10);
  await opciones.click();
  await expect(objeto.locator('.kura-op-variants')).toBeVisible();
  expect(await pasos(page)).toBe(historial);
});

test('Clásico predeterminado, notas y cambio de diseño a 1024 px en los seis idiomas', async ({ page }, info) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  // Una ventana nueva sin la opción de vista previa debe partir en Clásico.
  const url = new URL(process.env.KURA_URL!);
  url.searchParams.delete('foco');
  await page.goto(url.href);
  const cambiar = page.getByTestId('layout-switch');
  const espacios = page.locator('.foco-spaces');
  await expect(cambiar).toHaveAccessibleName('Cambiar a Foco', { timeout: 60_000 });
  await expect(espacios).toHaveCount(0);
  await expect(cambiar).toHaveAccessibleDescription(/amplía el visor/);
  await cambiar.hover();
  await expect(page.getByRole('tooltip')).toContainText('herramientas de la pieza seleccionada');
  await cambiar.click();
  await expect(espacios).toBeVisible();
  await expect(page.getByTestId('layout-announcement')).toHaveText('Modo Foco activo.');
  await expect(page.getByTestId('status-help')).not.toContainText('Cambiar a Foco');
  const intro = page.locator('.kura-toast').filter({ hasText: 'En Foco, selecciona' });
  await intro.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(intro).toBeHidden();
  await page.reload();
  await page.getByText('Manifold WASM Listo').first().waitFor({ timeout: 60_000 });
  await expect(espacios).toBeVisible();
  await enlazarStores(page);
  await espacios.locator('[data-mode="print"]').click();
  await cmd(page, 'create_primitive', { type: 'box', width: 20, height: 20, depth: 20 });
  const antes = await pasos(page);
  const nota = 'PETG negro · dos copias <sin soportes> & 文';
  const ficha = page.getByTestId('foco-single-plate');
  const lapiz = page.getByTestId('plate-details-open');
  await lapiz.click();
  await page.getByLabel('Descripción (opcional)').fill(nota);
  await page.getByTestId('plate-details-save').click();
  await expect(ficha).toContainText(nota);
  await expect(ficha).toHaveAccessibleDescription(nota);
  await expect(page.locator('.kura-plate-chip-caption')).toHaveCount(1);
  await ficha.hover();
  await expect(page.getByRole('tooltip')).toContainText(nota);
  await ficha.click();
  await expect(page.getByTestId('foco-plate-summary')).toBeVisible();
  const traducciones = new Set<string>();
  for (const idioma of ['es', 'en', 'de', 'fr', 'hi', 'zh']) {
    await page.evaluate(lang => (window as any).__s.getState().setLanguage(lang), idioma);
    await expect.poll(() => ficha.getAttribute('aria-label')).not.toBeNull();
    await expect.poll(async () => traducciones.has((await ficha.getAttribute('aria-label'))!)).toBe(false);
    traducciones.add((await ficha.getAttribute('aria-label'))!);
    await expect(cambiar).toHaveAttribute('aria-keyshortcuts', 'F8');
    await expect(cambiar).toHaveAttribute('data-help-heading', / · F8$/);
    for (const control of [cambiar, ficha, lapiz, page.getByTestId('plate-add-first')]) {
      await expect(control).toBeInViewport({ ratio: 0.95 });
    }
    for (const barra of [page.locator('.kura-topbar').first(), page.getByTestId('plate-strip')]) {
      expect(await barra.evaluate(el => el.scrollWidth - el.clientWidth), idioma).toBeLessThanOrEqual(1);
    }
    if (idioma === 'es') await page.screenshot({ path: info.outputPath('placa-1024.png') });
  }
  expect(traducciones.size).toBe(6);
  await page.evaluate(() => (window as any).__s.getState().setLanguage('es'));
  expect(await pasos(page)).toBe(antes + 1);
  await page.getByTestId('plate-add-first').click();
  const original = page.locator('.kura-plate-chip-main').filter({ hasText: nota });
  await original.click();
  await expect(original).toHaveAttribute('aria-pressed', 'true');
  // El clic cierra la ayuda. Salir de la ficha y volver a entrar dispara un nuevo pointerover.
  await lapiz.hover();
  await original.hover();
  await expect(page.getByRole('tooltip')).toContainText(nota);
  await cambiar.click();
  await expect(espacios).toHaveCount(0);
  await expect(original).toContainText(nota);
  await expect(cambiar).toHaveAccessibleName('Cambiar a Foco');
  await expect(page.getByTestId('layout-announcement')).toHaveText('Modo Clásico activo.');
  await cambiar.press('Enter');
  await expect(espacios).toBeVisible();
  await expect(intro).toHaveCount(0);
  await expect(cambiar).toBeFocused();
});

test('El selector anuncia el resultado sin dejar la ayuda anterior tras Intro, Espacio o F8', async ({ page }) => {
  await abrir(page);
  const selector = page.getByTestId('layout-switch');
  const estado = page.getByTestId('layout-announcement');
  const ayuda = page.getByRole('tooltip');
  await selector.focus();
  for (const [tecla, destino] of [['Enter', 'Foco'], ['Space', 'Clásico'], ['F8', 'Foco'], ['F8', 'Clásico']]) {
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(selector).toBeFocused();
    await expect(ayuda).toBeVisible();
    await expect(ayuda).toContainText('Cambiar de disposición · F8');
    await page.keyboard.press(tecla);
    await expect(estado).toHaveText(`Modo ${destino} activo.`);
    await expect(page.getByTestId('status-help')).toHaveText(`Modo ${destino} activo.`);
    await expect(ayuda.filter({ hasText: `Cambiar a ${destino}` })).toHaveCount(0);
    await expect(selector).toBeFocused();
  }
});
