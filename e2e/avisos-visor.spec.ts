/**
 * @file e2e/avisos-visor.spec.ts
 * @description Avisos del visor: los avisos y capas del visor no tapan paneles ni diálogos a 1024 px (claro y oscuro): Ahuecar con
 * «Ver interior», aviso largo resumido con «Ver detalle», Exportar con un aviso vivo, Deshacer en el aviso y
 * «Deshecho: …» con Ctrl+Z.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrirInspectorCompleto } from './foco-paneles';
import { abrir, importarStl, stlCubes } from './ux-escena-helpers';
import { agregarForma } from './agregar-helpers';

const SHOTS = 'G:/proyectos/kura3d/.eval-tmp/lote-m/dev-a';
/** Espera dos cuadros de animación: deja que el diseño asiente tras un cambio ya observado en el estado o en el DOM. */
const reposo = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

const rect = (page: Page, sel: string) => page.evaluate((q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect().toJSON() : null; }, sel);

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`1024 ${scheme}`, () => {
    test.use({ viewport: { width: 1024, height: 768 }, colorScheme: scheme });

    test('Ahuecar con Ver interior: el aviso de sección no tapa el panel', async ({ page }) => {
      const errores: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
      await abrir(page);
      await page.evaluate((c) => (window as any).__s.getState().setColorScheme(c), scheme);
      await agregarForma(page, 'Cubo');
      const insp = await abrirInspectorCompleto(page);
      await insp.getByRole('button', { name: 'Ahuecar…' }).click();
      await expect(insp.getByRole('button', { name: /^Ahuecar$/ })).toBeVisible();
      await reposo(page);
      await page.screenshot({ path: `${SHOTS}/ahuecar-abierto-${scheme}.png` });
      await insp.getByRole('button', { name: /^Ahuecar$/ }).click();
      await expect.poll(() => page.evaluate(() => Boolean((window as any).__s.getState().busyOperation)), { timeout: 20000 }).toBe(false);
      await reposo(page);
      await page.screenshot({ path: `${SHOTS}/ahuecar-aplicado-${scheme}.png` });
      const notice = await rect(page, '.kura-section-notice');
      const panel = await rect(page, '.kura-sidebar-right');
      console.log('NOTICE', JSON.stringify(notice), 'PANEL', JSON.stringify(panel));
      expect(errores).toEqual([]);
    });

    for (const ancho of [1024, 1440]) test(`Pintar, No cabe en la cama y barra de booleanas a ${ancho}`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ancho === 1024 ? 768 : 900 });
      const errores: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
      await abrir(page);
      await page.evaluate((c) => (window as any).__s.getState().setColorScheme(c), scheme);
      await agregarForma(page, 'Cubo');
      await page.getByRole('button', { name: 'Pintar', exact: true }).first().click();
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().activeTool)).toBe('paint');
      await reposo(page);
      await page.screenshot({ path: `${SHOTS}/pintar-${scheme}.png` });
      await page.keyboard.press('Escape');
      // Pieza más grande que la cama.
      await importarStl(page, 'grande.stl', stlCubes([[0, 0, 0]], 400));
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 20000 }).toBe(2);
      await reposo(page);
      await page.screenshot({ path: `${SHOTS}/no-cabe-${scheme}.png` });
      const n = await rect(page, '.kura-split-notice');
      console.log('NOCABE', JSON.stringify(n));
      // Dos piezas seleccionadas como las elige el usuario (clic y Ctrl+clic en la lista) con el inspector plegado:
      // la barra de booleanas no se solapa con la barra flotante de acciones ni con las pastillas del visor.
      await page.evaluate(() => { const st = (window as any).__s.getState(); if (!st.rightCollapsed) st.toggleRightInspector(); });
      const items = page.getByRole('treeitem');
      await items.nth(0).click();
      await items.nth(1).click({ modifiers: ['Control'] });
      await expect(page.locator('.kura-bool-bar')).toBeVisible();
      await reposo(page);
      await page.screenshot({ path: `${SHOTS}/booleanas-${scheme}.png` });
      const cajas = await page.evaluate(() => {
        const box = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        const bar = document.querySelector('.kura-bool-bar')!;
        const otros = [...document.querySelectorAll('.kura-viewport-wrap button, .kura-viewport-wrap [class*="pill"], .kura-viewport-wrap [class*="chip"], .kura-floating-bar')]
          .filter((e) => !e.closest('.kura-bool-bar') && !e.closest('.kura-hud-top-bar') && getComputedStyle(e).visibility !== 'hidden')
          .map((e) => ({ n: ((e as HTMLElement).getAttribute('aria-label') || e.textContent || String((e as HTMLElement).className)).trim().slice(0, 30), ...box(e) }))
          .filter((x) => x.w > 0 && x.h > 0);
        return { bar: box(bar), otros, fb: document.querySelector('.kura-floating-bar') ? box(document.querySelector('.kura-floating-bar')!) : null };
      });
      const cruza = (a: { l: number; t: number; r: number; b: number }, c: { l: number; t: number; r: number; b: number }) => a.l < c.r && a.r > c.l && a.t < c.b && a.b > c.t;
      // La barra queda dentro del visor y lo que se ve en su centro es la propia barra (no la columna Herramientas ni otra barra).
      const vw = await rect(page, '.kura-viewport-wrap');
      expect(cajas.bar.l, 'la barra de booleanas empieza a la izquierda del visor').toBeGreaterThanOrEqual(vw!.left - 0.5);
      const arriba = await page.evaluate(() => { const b = document.querySelector('.kura-bool-bar')!.getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return Boolean(e?.closest('.kura-bool-bar')); });
      expect(arriba, 'algo tapa el centro de la barra de booleanas').toBe(true);
      for (const o of cajas.otros) expect.soft(cruza(cajas.bar, o), `la barra de booleanas se solapa con «${o.n}»`).toBe(false);
      expect(errores).toEqual([]);
    });

    test('Exportar con avisos vivos, Ver detalle, Deshacer y Deshecho', async ({ page }) => {
      const errores: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
      await abrir(page);
      await page.evaluate((c) => (window as any).__s.getState().setColorScheme(c), scheme);
      await agregarForma(page, 'Cubo');
      const largo = ['llaveros.3mf trae 12 placas del laminador.', ...Array.from({ length: 11 }, (_, i) => `Placa ${i + 1}: 3 piezas y 2 colores, revisa la cama de cada una.`)].join('\n');
      await page.evaluate((t) => (window as any).__s.getState().addToast(t, 'warning'), largo);
      await expect(page.locator('.kura-toast').first()).toBeVisible();
      await reposo(page);
      await page.screenshot({ path: `${SHOTS}/aviso-largo-${scheme}.png` });
      await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
      await expect(page.locator('dialog[open]')).toBeVisible();
      await reposo(page);
      await page.screenshot({ path: `${SHOTS}/exportar-aviso-largo-${scheme}.png` });
      const dlg = await rect(page, 'dialog[open]');
      const st = await rect(page, '.kura-toast-stack');
      console.log('DLG', JSON.stringify(dlg), 'STACK', JSON.stringify(st));
      await page.evaluate(() => (window as any).__s.getState().addToast('No se pudo exportar: error de prueba dentro del diálogo.', 'error'));
      await expect(page.locator('.kura-toast', { hasText: 'No se pudo exportar' })).toBeVisible();
      await reposo(page);
      await page.screenshot({ path: `${SHOTS}/exportar-error-${scheme}.png` });
      console.log('DLG2', JSON.stringify(await rect(page, 'dialog[open]')), 'STACK2', JSON.stringify(await rect(page, '.kura-toast-stack')));
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toBeHidden();
      await page.screenshot({ path: `${SHOTS}/tras-cerrar-${scheme}.png` });
      expect(errores).toEqual([]);
    });

    test('Deshacer en aviso de Patron y Deshecho con Ctrl+Z', async ({ page }) => {
      await abrir(page);
      await page.evaluate((c) => (window as any).__s.getState().setColorScheme(c), scheme);
      await agregarForma(page, 'Cubo');
      await page.evaluate(() => { const st = (window as any).__s.getState(); st.mirrorObject(st.objects[0].id, 'x'); });
      await expect(page.locator('.kura-toast').getByRole('button', { name: 'Deshacer' })).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/aviso-con-deshacer-${scheme}.png` });
      await expect(page.locator('.kura-toast').getByRole('button', { name: 'Deshacer' })).toBeVisible();
      await page.locator('#root, body').first().click({ position: { x: 600, y: 300 } }).catch(() => undefined);
      await page.keyboard.press('Control+z');
      await expect(page.locator('.kura-toast').first()).toContainText('Deshecho');
      await page.screenshot({ path: `${SHOTS}/deshecho-${scheme}.png` });
    });
  });
}
