/**
 * @file e2e/foco-rotulos.spec.ts
 * @description Rótulos del riel, menús y operaciones de Foco en el navegador.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test } from '@playwright/test';
import { abrir, cmd, seleccionar, pasos } from './qa25a-helpers';

test.use({ locale: 'es-CL', viewport: { width: 1440, height: 900 } });

test('Rótulos de Foco en seis anchos y seis idiomas', async ({ page }, info) => {
  await page.addInitScript(() => {
    localStorage.setItem('kurra-studio-layout', 'foco');
    localStorage.setItem('kurra-foco-labels', 'on');
  });
  await abrir(page);
  await expect(page.locator('[data-foco-labels]')).toBeVisible();
  const box = await cmd(page, 'create_primitive', { type: 'box', width: 20, height: 20, depth: 20 });
  await seleccionar(page, [box.id]);
  const antes = await pasos(page);
  await page.evaluate(() => (window as any).__s.getState().setActiveAction('hollow'));
  const acciones = page.locator('.kura-ctx-action button.foco-action');
  await expect(acciones).toHaveCount(2);
  const nombres = await acciones.locator('.foco-action-label').allTextContents();
  expect(nombres).toHaveLength(2);
  for (const [i, nombre] of nombres.entries()) {
    expect(nombre.trim()).not.toBe('');
    await expect(acciones.nth(i)).toHaveAccessibleName(nombre);
  }
  for (const width of [1440, 1280, 1240, 1141, 1111, 1024]) {
    await page.setViewportSize({ width, height: width === 1024 ? 768 : 900 });
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh']) {
      await page.evaluate(l => (window as any).__s.getState().setLanguage(l), lang);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      await expect.poll(() => page.evaluate(() => {
        const visibles = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s)).filter(el => el.getClientRects().length);
        const barra = visibles('.kura-topbar')[0];
        const menus = visibles('.kura-insert-trigger, .kura-actions-trigger');
        const riel = visibles('.kura-tool-rail-label');
        const panel = visibles('.kura-ctx-action .foco-action-label');
        const impresora = visibles('.kura-bed-card .kura-bed-name')[0];
        const cortes = [barra, ...menus, ...riel, ...panel, ...visibles('.kura-bed-badge, .kura-hud-bottom')]
          .filter(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().width > el.parentElement!.clientWidth + 1)
          .map(el => el.className + ' ' + el.scrollWidth + '/' + el.clientWidth);
        const rotulados = menus.filter(el => el.innerText.trim() === el.getAttribute('aria-label')
          && el.querySelector('.kura-btn-label') && getComputedStyle(el, '::after').content === 'none');
        const archivos = visibles('.kura-topbar-cluster .kura-btn-label').filter(el => el.innerText.trim());
        const [medidas, cama] = visibles('.kura-hud-bottom > .kura-hud-card, .kura-hud-bottom-end')
          .map(el => el.getBoundingClientRect());
        if (medidas.right > cama.left && medidas.bottom > cama.top && cama.bottom > medidas.top) cortes.push('HUD');
        return {
          riel: riel.length, archivos: archivos.length, menus: rotulados.length, panel: panel.length, cortes,
          impresora: !!impresora && impresora.clientWidth > 0 && getComputedStyle(impresora).textOverflow === 'ellipsis'
            && !!impresora.parentElement?.title.includes(impresora.innerText),
        };
      }), { message: `Foco en ${lang} a ${width} px` }).toEqual({ riel: 9, archivos: 3, menus: 2, panel: 2, impresora: true, cortes: [] });
      if ((lang === 'de' || lang === 'es') && (width === 1024 || width === 1440)) {
        await page.screenshot({ path: info.outputPath(`rotulos-${width}-${lang}.png`) });
      }
    }
  }
  await page.evaluate(() => (window as any).__s.getState().setLanguage('es'));
  await page.locator('.kura-topbar-more > button').click();
  await page.getByRole('menuitemcheckbox', { name: 'Ocultar rótulos' }).click();
  await expect(page.locator('.kura-ctx-action .foco-action-label:visible')).toHaveCount(0);
  for (const [i, nombre] of nombres.entries()) {
    await expect(acciones.nth(i)).toBeVisible();
    await expect(acciones.nth(i)).toHaveAccessibleName(nombre);
  }
  expect(await pasos(page)).toBe(antes);
});

test('El riel, la tarjeta de pieza y el grupo comparten los iconos con y sin rótulos', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kurra-studio-layout', 'foco'));
  await abrir(page);
  const crear = (x: number) => cmd(page, 'create_primitive', {
    type: 'box', width: 12, height: 12, depth: 12, position: [x, 6, 0],
  });
  const a = await crear(-20);
  const b = await crear(20);
  await seleccionar(page, [a.id]);
  const antes = await pasos(page);
  const rotulos = page.locator('.kura-tool-rail-label:visible');
  await expect(rotulos).toHaveCount(0);
  const modos = { M: 'move', R: 'rotate', S: 'scale' };
  // Comparamos los trazos del SVG, sin exigir el mismo tamaño en las tres superficies.
  const icono = (selector: string) => page.locator(selector).evaluate(el => el.innerHTML);
  const riel = (tool: string) => icono(`.kura-tool-rail [data-help="tool.${tool}"] svg`);
  async function comprobar(fila: string, conTexto: boolean) {
    for (const [key, tool] of Object.entries(modos)) {
      const boton = `${fila} [aria-keyshortcuts="${key}"]`;
      await expect(page.locator(boton)).toHaveAccessibleName(/.+/);
      await expect(page.locator(boton + ' .foco-action-label')).toBeVisible({ visible: conTexto });
      expect(await icono(boton + ' svg')).toBe(await riel(tool));
    }
  }
  async function comprobarEditor() {
    for (const [key, tool] of Object.entries(modos)) {
      await page.keyboard.press(key.toLowerCase());
      await expect(page.locator('.ft-heading kbd')).toHaveText(key);
      expect(await icono('.ft-heading > svg')).toBe(await riel(tool));
    }
    // Volver a Seleccionar explícitamente. Esc puede descartar primero una ayuda.
    await page.locator('.kura-tool-rail [data-help="tool.select"]').press('Enter');
    await expect(page.locator('.foco-shortcuts')).toBeVisible();
  }
  await comprobar('.foco-shortcuts', false);
  await comprobarEditor();
  await seleccionar(page, [a.id, b.id]);
  await page.getByTestId('panel-multi').locator('[data-foco-section=group]').click();
  await comprobar('.foco-group-modes', false);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.locator('.kura-topbar-more > button').click();
  await page.getByRole('menuitemcheckbox', { name: 'Mostrar rótulos' }).click();
  await expect(rotulos).toHaveCount(9);
  await comprobar('.foco-group-modes', true);
  await seleccionar(page, [a.id]);
  await comprobar('.foco-shortcuts', true);
  await comprobarEditor();
  expect(await pasos(page)).toBe(antes);
});
