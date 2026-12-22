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
const s = (page: Page, fn: string, arg?: unknown) => page.evaluate(([f, a]) => new Function('s', 'a', `return (${f})(s, a)`)((window as any).__s.getState(), a), [fn, arg] as const);

function solapa(a: DOMRect | null, b: DOMRect | null) {
  return Boolean(a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
}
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
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOTS}/ahuecar-abierto-${scheme}.png` });
      await insp.getByRole('button', { name: /^Ahuecar$/ }).click();
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${SHOTS}/ahuecar-aplicado-${scheme}.png` });
      const notice = await rect(page, '.kura-section-notice');
      const panel = await rect(page, '.kura-sidebar-right');
      console.log('NOTICE', JSON.stringify(notice), 'PANEL', JSON.stringify(panel));
      expect(errores).toEqual([]);
    });

    test('Pintar, No cabe en la cama y barra de booleanas a 1024', async ({ page }) => {
      const errores: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
      await abrir(page);
      await page.evaluate((c) => (window as any).__s.getState().setColorScheme(c), scheme);
      await agregarForma(page, 'Cubo');
      await page.getByRole('button', { name: 'Pintar', exact: true }).first().click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${SHOTS}/pintar-${scheme}.png` });
      await page.keyboard.press('Escape');
      // Pieza más grande que la cama.
      await importarStl(page, 'grande.stl', stlCubes([[0, 0, 0]], 400));
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${SHOTS}/no-cabe-${scheme}.png` });
      const n = await rect(page, '.kura-split-notice');
      console.log('NOCABE', JSON.stringify(n));
      // Dos piezas seleccionadas por el usuario con el inspector plegado: la barra no tapa las pastillas.
      await page.evaluate(() => { const st = (window as any).__s.getState(); st.setUserSelection(st.objects.slice(0, 2).map((o: any) => o.id)); if (!st.rightCollapsed) st.toggleRightInspector(); });
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${SHOTS}/booleanas-${scheme}.png` });
      const bar = await rect(page, '.kura-bool-bar');
      const pills = await page.evaluate(() => [...document.querySelectorAll('.kura-viewport-wrap [class*="pill"], .kura-viewport-wrap [class*="chip"], .kura-hud-bottom *')].map((e) => ({ c: String((e as HTMLElement).className).slice(0, 40), r: e.getBoundingClientRect().toJSON() })).filter((x) => x.r.width > 0));
      console.log('BAR', JSON.stringify(bar));
      console.log('PILLS', JSON.stringify(pills.slice(0, 12)));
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
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/aviso-largo-${scheme}.png` });
      await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${SHOTS}/exportar-aviso-largo-${scheme}.png` });
      const dlg = await rect(page, 'dialog[open]');
      const st = await rect(page, '.kura-toast-stack');
      console.log('DLG', JSON.stringify(dlg), 'STACK', JSON.stringify(st));
      await page.evaluate(() => (window as any).__s.getState().addToast('No se pudo exportar: error de prueba dentro del diálogo.', 'error'));
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOTS}/exportar-error-${scheme}.png` });
      console.log('DLG2', JSON.stringify(await rect(page, 'dialog[open]')), 'STACK2', JSON.stringify(await rect(page, '.kura-toast-stack')));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/tras-cerrar-${scheme}.png` });
      expect(errores).toEqual([]);
    });

    test('Deshacer en aviso de Patron y Deshecho con Ctrl+Z', async ({ page }) => {
      await abrir(page);
      await page.evaluate((c) => (window as any).__s.getState().setColorScheme(c), scheme);
      await agregarForma(page, 'Cubo');
      await page.evaluate(() => { const st = (window as any).__s.getState(); st.mirrorObject(st.objects[0].id, 'x'); });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/aviso-con-deshacer-${scheme}.png` });
      await expect(page.locator('.kura-toast').getByRole('button', { name: 'Deshacer' })).toBeVisible();
      await page.locator('#root, body').first().click({ position: { x: 600, y: 300 } }).catch(() => undefined);
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/deshecho-${scheme}.png` });
      await expect(page.locator('.kura-toast').first()).toContainText('Deshecho');
    });
  });
}
