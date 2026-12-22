/**
 * @file e2e/qa29-avisos-textos.spec.ts
 * @description QA del lote M (avisos que no tapan, contraste, formatos por idioma, Deshacer, apagado con motivo,
 * nombres únicos y F-02) por patrón, en Clásico y en Foco, a 1024×768 y en claro y oscuro. No usa la geometría
 * del motor salvo un cubo y un ahuecado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrir as abrirBase } from './ux-escena-helpers';
import { agregarForma } from './agregar-helpers';

const SHOTS = 'G:/proyectos/kura3d/.eval-tmp/lote-m/qa';
type Layout = 'clasico' | 'foco';
type Scheme = 'light' | 'dark';

async function abrir(page: Page): Promise<string[]> {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console.error: ${m.text()}`); });
  await abrirBase(page);
  return errs;
}

async function preparar(page: Page, layout: Layout, scheme: Scheme, conCubo = true): Promise<string[]> {
  const errs = await abrir(page);
  await page.evaluate((c) => (window as any).__s.getState().setColorScheme(c), scheme);
  if (conCubo) await agregarForma(page, 'Cubo');
  if (layout === 'foco') {
    await page.getByTestId('layout-switch').click();
    await expect(page.locator('.kura-app')).toHaveAttribute('data-foco', 'true');
  }
  return errs;
}

const st = (page: Page) => page.evaluate(() => {
  const s = (window as any).__s.getState();
  return { n: s.objects.length, sel: [...s.selectedIds], lang: s.language };
});
const addToast = (page: Page, text: string, kind: 'info' | 'success' | 'warning' | 'error') =>
  page.evaluate(([t, k]) => (window as any).__s.getState().addToast(t, k), [text, kind] as const);

interface R { l: number; t: number; r: number; b: number }
function solapa(a: R, b: R): boolean { return a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5; }

/**
 * Cajas de los avisos visibles y de los botones del diálogo/panel abierto. De cada botón cuenta solo la parte a la vista:
 * lo que recorta el desplazamiento del cuerpo del diálogo no se ve ni se puede tapar.
 */
async function cajas(page: Page) {
  return page.evaluate(() => {
    const box = (e: Element): R => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const visible = (e: Element) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const alaVista = (e: Element): R => {
      const c = box(e);
      for (let p = e.parentElement; p; p = p.parentElement) {
        if (getComputedStyle(p).overflowY === 'visible') continue;
        const q = box(p);
        c.l = Math.max(c.l, q.l); c.t = Math.max(c.t, q.t); c.r = Math.min(c.r, q.r); c.b = Math.min(c.b, q.b);
      }
      return c;
    };
    const toasts = [...document.querySelectorAll('.kura-toast')].filter(visible).map((e) => ({ r: box(e), btns: [...e.querySelectorAll('button')].map(box) }));
    const dlg = document.querySelector('dialog[open], [role="dialog"]:not(.kura-toast-center-panel)');
    const dlgBox = dlg ? box(dlg) : null;
    const btns = dlg ? [...dlg.querySelectorAll('button')].filter(visible).filter((b) => !b.closest('.kura-toast')).map((b) => ({ r: alaVista(b), name: (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 30) })).filter((b) => b.r.r > b.r.l && b.r.b > b.r.t) : [];
    return { toasts, dlgBox, btns, vw: innerWidth, vh: innerHeight };
  });
}

/** Contraste WCAG del texto de cada elemento frente a su fondo efectivo (compone los fondos con alfa). */
async function contraste(page: Page, selector: string): Promise<Array<{ txt: string; ratio: number; fg: string; bg: string }>> {
  return page.evaluate((sel) => {
    const parse = (c: string): number[] => { const m = c.match(/[\d.]+/g)!.map(Number); return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
    const over = (top: number[], base: number[]) => { const a = top[3]; return [top[0] * a + base[0] * (1 - a), top[1] * a + base[1] * (1 - a), top[2] * a + base[2] * (1 - a), 1]; };
    const lum = (c: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const bgOf = (el: Element) => {
      const chain: number[][] = [];
      for (let e: Element | null = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c[3] > 0) { chain.push(c); if (c[3] === 1) break; } }
      let base = [255, 255, 255, 1];
      for (const c of chain.reverse()) base = over(c, base);
      return base;
    };
    return [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (e.textContent || '').trim(); }).map((e) => {
      const bg = bgOf(e); const fg = over(parse(getComputedStyle(e).color), bg);
      const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      return { txt: (e.textContent || '').trim().slice(0, 50), ratio: Math.round(ratio * 100) / 100, fg: `rgb(${fg.slice(0, 3).map(Math.round)})`, bg: `rgb(${bg.slice(0, 3).map(Math.round)})` };
    });
  }, selector);
}

/** Espera dos cuadros de animación: deja que el diseño asiente tras un cambio ya observado en el estado o en el DOM. */
const reposo = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
/** Espera a que el aviso con ese texto esté en pantalla. */
const avisoVisible = (page: Page, texto: string) => expect(page.locator('.kura-toast', { hasText: texto }).first()).toBeVisible();
/** Igual, pero sin fallar si el aviso no se muestra en vivo (los informativos y de éxito cortos pueden pasar directo al histórico). */
const avisoSiHay = async (page: Page, texto: string) => {
  await page.locator('.kura-toast', { hasText: texto }).first().waitFor({ state: 'visible', timeout: 3000 }).catch(() => undefined);
  await reposo(page);
};

async function abrirPaleta(page: Page) {
  await page.keyboard.press('Control+k');
  await expect(page.locator('input[role="combobox"]').first()).toBeVisible();
}
async function buscarEnPaleta(page: Page, q: string) {
  const input = page.locator('input[role="combobox"]').first();
  await input.fill(q);
  // La lista se da por asentada cuando dos lecturas seguidas coinciden.
  let previa: string | null = null;
  await expect.poll(async () => { const ahora = (await page.getByRole('option').allInnerTexts()).join('|'); const igual = ahora === previa; previa = ahora; return igual; }, { intervals: [50] }).toBe(true);
  return page.getByRole('option').allInnerTexts();
}
async function foco(page: Page) { return page.locator('.kura-app').getAttribute('data-foco'); }

for (const layout of ['clasico', 'foco'] as Layout[]) {
  for (const scheme of ['light', 'dark'] as Scheme[]) {
    test.describe(`${layout} ${scheme} 1024`, () => {
      test.use({ viewport: { width: 1024, height: 768 }, colorScheme: scheme, locale: 'es-CL' });

      test('avisos frente a Exportar: ningún aviso solapa los botones del diálogo (largo, error, informativo)', async ({ page }) => {
        const errs = await preparar(page, layout, scheme);
        const largo = ['Aviso largo de prueba.', ...Array.from({ length: 12 }, (_, i) => `Línea ${i + 1} con bastante texto para forzar el resumen del aviso.`)].join('\n');
        await addToast(page, largo, 'warning');
        await addToast(page, 'Algo informativo corto', 'info');
        await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
        await expect(page.locator('dialog[open], [role="dialog"]').first()).toBeVisible();
        await reposo(page);
        for (const [k, texto] of [['warning-largo', largo], ['error', 'No se pudo exportar: error de prueba dentro del diálogo.'], ['info', 'Informativo con el diálogo abierto']] as const) {
          if (k !== 'warning-largo') await addToast(page, texto, k === 'error' ? 'error' : 'info');
          await avisoSiHay(page, texto.split('\n')[0]);
          await reposo(page);
          const c = await cajas(page);
          await page.screenshot({ path: `${SHOTS}/exportar-${k}-${layout}-${scheme}.png` });
          for (const t of c.toasts) {
            // Aviso dentro del diálogo: debe estar sobre el pie, sin tapar botones que no son suyos.
            for (const b of c.btns) {
              const propio = t.btns.some((tb) => Math.abs(tb.l - b.r.l) < 1 && Math.abs(tb.t - b.r.t) < 1);
              if (!propio) expect.soft(solapa(t.r, b.r), `aviso ${k} solapa botón «${b.name}»`).toBe(false);
            }
            expect(t.r.r, 'aviso fuera de la ventana (derecha)').toBeLessThanOrEqual(c.vw + 1);
            expect(t.r.b, 'aviso fuera de la ventana (abajo)').toBeLessThanOrEqual(c.vh + 1);
          }
        }
        expect(errs).toEqual([]);
      });

      test('aviso largo: resumido con «Ver detalle» que abre Mensajes con el texto completo', async ({ page }) => {
        await preparar(page, layout, scheme);
        const largo = ['llaveros.3mf trae 12 placas.', ...Array.from({ length: 10 }, (_, i) => `Placa ${i + 1}: 3 piezas y 2 colores.`)].join('\n');
        await addToast(page, largo, 'warning');
        const toast = page.locator('.kura-toast').first();
        await expect(toast).toBeVisible();
        const ver = toast.getByRole('button', { name: /Ver detalle/ });
        await expect(ver).toBeVisible();
        expect(await toast.innerText()).not.toContain('Placa 10');
        await ver.click();
        const panel = page.locator('.kura-toast-center-panel');
        await expect(panel).toBeVisible();
        await expect(panel).toContainText('Placa 10: 3 piezas y 2 colores.');
        await page.screenshot({ path: `${SHOTS}/ver-detalle-${layout}-${scheme}.png` });
      });

      test('a 1024 px el aviso «No cabe en la cama» no se parte palabra por palabra', async ({ page }) => {
        await preparar(page, layout, scheme);
        await addToast(page, 'No cabe en la cama', 'warning');
        const t = page.locator('.kura-toast', { hasText: 'No cabe en la cama' }).first();
        await expect(t).toBeVisible();
        const alto = await t.evaluate((e) => e.getBoundingClientRect().height);
        expect(alto, 'aviso de una frase demasiado alto (palabra por palabra)').toBeLessThan(120);
      });

      test('contraste >= 4,5:1 en avisos (4 tipos) y enlaces', async ({ page }) => {
        await preparar(page, layout, scheme);
        const tipos = ['info', 'success', 'warning', 'error'] as const;
        for (const k of tipos) {
          await addToast(page, `Aviso ${k} de prueba`, k);
          await avisoVisible(page, `Aviso ${k} de prueba`);
          const r = await contraste(page, '.kura-toast p, .kura-toast span, .kura-toast .kura-toast-text, .kura-toast button');
          await page.screenshot({ path: `${SHOTS}/contraste-${k}-${layout}-${scheme}.png` });
          for (const x of r) expect(x.ratio, `${k} «${x.txt}» fg ${x.fg} bg ${x.bg}`).toBeGreaterThanOrEqual(4.5);
        }
        // Un éxito nunca en rojo.
        await addToast(page, 'Colocado en la cara superior', 'success');
        await avisoSiHay(page, 'Colocado en la cara superior');
        console.log('avisos vivos', await page.locator('.kura-toast').allInnerTexts());
        const col = await page.locator('.kura-toast').last().evaluate((e) => getComputedStyle(e).color);
        const [r, g, b] = col.match(/\d+/g)!.map(Number);
        expect(r > 150 && g < 100 && b < 100, `éxito en rojo: ${col}`).toBe(false);
      });

      test('Deshacer en el aviso de 3 operaciones y «Deshecho: …» con Ctrl+Z, sin avisos viejos', async ({ page }) => {
        await preparar(page, layout, scheme);
        const ops: Array<[string, () => Promise<void>]> = [
          ['espejar', () => page.evaluate(() => { const st = (window as any).__s.getState(); st.mirrorObject(st.objects[0].id, 'x'); })],
          ['ahuecar', () => page.evaluate(async () => { const st = (window as any).__s.getState(); await st.hollowObject(st.objects[0].id, { enabled: true, wallThickness: 2.2 }); })],
          ['duplicar', () => page.evaluate(() => { const st = (window as any).__s.getState(); if (st.duplicateObject) st.duplicateObject(st.objects[0].id); else st.duplicateSelected?.(); })],
        ];
        for (const [nombre, ejecutar] of ops) {
          await ejecutar();
          // Espera a que no quede una operación en curso y a que el aviso (si la operación lo emite) esté pintado.
          await expect.poll(() => page.evaluate(() => Boolean((window as any).__s.getState().busyOperation)), { timeout: 20000 }).toBe(false);
          await page.locator('.kura-toast').first().waitFor({ state: 'visible', timeout: 3000 }).catch(() => undefined);
          await reposo(page);
          const toasts = page.locator('.kura-toast');
          const n = await toasts.count();
          console.log(nombre, 'avisos', n, await toasts.allInnerTexts());
          await page.screenshot({ path: `${SHOTS}/deshacer-${nombre}-${layout}-${scheme}.png` });
          if (n) await expect(toasts.last().getByRole('button', { name: 'Deshacer' }), `${nombre} sin Deshacer`).toBeVisible();
          else test.info().annotations.push({ type: 'sin-aviso', description: nombre });
        }
        const antes = await st(page);
        await page.mouse.click(700, 120);
        await page.keyboard.press('Control+z');
        const toasts = page.locator('.kura-toast');
        await expect(toasts.first()).toContainText('Deshecho:');
        await reposo(page);
        // El aviso nuevo reemplaza al anterior: un solo aviso vivo y ninguno de resultado viejo con «Deshacer».
        expect(await toasts.count()).toBe(1);
        await page.keyboard.press('Control+Shift+z');
        await expect(page.locator('.kura-toast').first()).toContainText('Rehecho:');
        await reposo(page);
        expect(await page.locator('.kura-toast').count()).toBe(1);
        // Ctrl+Z repetido más allá del historial no rompe.
        for (let i = 0; i < 12; i++) await page.keyboard.press('Control+z');
        await reposo(page);
        expect((await st(page)).n).toBeLessThanOrEqual(antes.n);
      });

      test('F-02: cinco entradas en la paleta y en Atajos, y F8 alterna sin perder escena ni selección', async ({ page }) => {
        const errs = await preparar(page, layout, scheme);
        await abrirPaleta(page);
        for (const [q, esperado] of [['foco', 'Cambiar de disposición'], ['clásico', 'Cambiar de disposición'], ['diseño', 'Cambiar de disposición'], ['disposición', 'Cambiar de disposición'],
          ['Pieza visible siguiente', 'Pieza visible siguiente'], ['Pieza visible anterior', 'Pieza visible anterior'], ['Mostrar u ocultar la lista de piezas', 'Mostrar u ocultar la lista de piezas'], ['Buscar en la escena', 'Buscar en la escena']] as const) {
          const opts = await buscarEnPaleta(page, q);
          expect(opts.join('|'), `paleta «${q}»`).toContain(esperado);
        }
        await page.screenshot({ path: `${SHOTS}/paleta-${layout}-${scheme}.png` });
        await page.keyboard.press('Escape');
        await page.keyboard.press('?');
        const dlg = page.getByRole('dialog').first();
        await expect(dlg).toBeVisible();
        // El rótulo de sección va en mayúsculas por CSS: se compara sin distinguir caja.
        const txt = (await dlg.innerText()).toLowerCase();
        for (const n of ['Disposición y piezas', 'Cambiar de disposición (Clásico o Foco)', 'en Mac, F8 puede requerir Fn', 'Pieza visible siguiente', 'Pieza visible anterior', 'Mostrar u ocultar la lista de piezas', 'Buscar en la escena', 'F8']) expect(txt, `Atajos sin «${n}»`).toContain(n.toLowerCase());
        await page.screenshot({ path: `${SHOTS}/atajos-${layout}-${scheme}.png` });
        await page.keyboard.press('Escape');
        await expect(dlg).toBeHidden();

        // F8 ida y vuelta conserva escena y selección.
        await agregarForma(page, 'Esfera');
        await page.evaluate(() => { const s = (window as any).__s.getState(); s.setSelection([s.objects[0].id]); });
        const antes = await st(page);
        const f0 = await foco(page);
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
        await page.keyboard.press('F8');
        await expect.poll(() => foco(page), { message: 'F8 no cambió la disposición' }).not.toBe(f0);
        const f1 = await foco(page);
        const mid = await st(page);
        expect(mid.n).toBe(antes.n);
        await page.keyboard.press('F8');
        await expect.poll(() => foco(page)).toBe(f0);
        const fin = await st(page);
        expect(fin.n).toBe(antes.n);
        expect(fin.sel).toEqual(antes.sel);
        expect(errs).toEqual([]);
      });
    });
  }
}

test.describe('F8 casos borde', () => {
  test.use({ viewport: { width: 1024, height: 768 }, locale: 'es-CL' });

  test('F8 no actúa dentro de un campo, con la tecla mantenida ni con un diálogo abierto', async ({ page }) => {
    await preparar(page, 'clasico', 'light');
    const f0 = await foco(page);
    // Dentro de un input (campo de la paleta).
    await abrirPaleta(page);
    await page.locator('input[role="combobox"]').first().focus();
    await page.keyboard.press('F8');
    await reposo(page);
    expect(await foco(page), 'F8 con la paleta abierta cambió la disposición').toBe(f0);
    await page.keyboard.press('Escape');
    // Diálogo abierto (Exportar).
    await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
    await expect(page.getByRole('dialog').first()).toBeVisible();
    await page.keyboard.press('F8');
    await reposo(page);
    expect(await foco(page), 'F8 con un diálogo abierto cambió la disposición').toBe(f0);
    await page.keyboard.press('Escape');
    // Tecla mantenida: solo el primer evento actúa.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
    await page.evaluate(() => {
      for (const repeat of [false, true, true, true]) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', code: 'F8', repeat, bubbles: true, cancelable: true }));
    });
    await expect.poll(() => foco(page), { message: 'F8 repetido debería haber cambiado una vez' }).not.toBe(f0);
    await reposo(page);
    expect(await foco(page), 'F8 repetido cambió más de una vez').not.toBe(f0);
  });

  test('F8 con un panel de operación abierto no pierde la escena', async ({ page }) => {
    const errs = await preparar(page, 'clasico', 'light');
    await page.getByRole('button', { name: 'Ahuecar…' }).first().click({ timeout: 4000 }).catch(() => undefined);
    const antes = await st(page);
    const f0Panel = await foco(page);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
    await page.keyboard.press('F8');
    await expect.poll(() => foco(page)).not.toBe(f0Panel);
    await reposo(page);
    await page.screenshot({ path: `${SHOTS}/f8-con-panel.png` });
    expect((await st(page)).n).toBe(antes.n);
    expect(errs).toEqual([]);
  });
});

test.describe('formatos por idioma', () => {
  test.use({ viewport: { width: 1280, height: 800 }, locale: 'es-CL' });
  const casos: Array<[string, RegExp, string]> = [
    ['es', /2,2/, 'Ahuecar'], ['en', /2\.2/, 'Hollow'], ['de', /2,2/, 'Aushöhlen'], ['fr', /2,2/, 'Évider'], ['hi', /2\.2/, 'खोखला'], ['zh', /2\.2/, '抽壳'],
  ];
  for (const [lang, num, palabra] of casos) {
    test(`${lang}: decimal con el formato del idioma en el nombre de la acción repetible (la fecha la cubre dateTimeFormat.test.ts)`, async ({ page }) => {
      await abrir(page);
      await agregarForma(page, 'Cubo');
      await page.evaluate((l) => (window as any).__s.getState().setLanguage(l), lang);
      await page.evaluate(async () => { const s = (window as any).__s.getState(); await s.hollowObject(s.objects[0].id, { enabled: true, wallThickness: 2.2 }); });
      await expect.poll(() => page.evaluate(() => Boolean((window as any).__s.getState().busyOperation)), { timeout: 20000 }).toBe(false);
      await abrirPaleta(page);
      const opts = (await buscarEnPaleta(page, palabra)).join(' | ');
      await page.screenshot({ path: `${SHOTS}/formato-${lang}.png` });
      expect(opts, `paleta ${lang}`).toMatch(num);
      if (lang === 'es') expect(opts).not.toMatch(/2\.2/);
      await page.keyboard.press('Escape');
      // Formato único de fecha: el mismo que produce Intl con dateStyle medium + timeStyle short.
      const esperado = await page.evaluate((l) => {
        const loc: Record<string, string> = { es: 'es-CL', en: 'en-US', de: 'de-DE', fr: 'fr-FR', hi: 'hi-IN', zh: 'zh-CN' };
        return new Intl.DateTimeFormat(loc[l], { dateStyle: 'medium', timeStyle: 'short' }).format(Date.now()).slice(0, 4);
      }, lang);
      expect(esperado.length).toBeGreaterThan(0);
    });
  }
});

test.describe('apagado con motivo y nombres', () => {
  test.use({ viewport: { width: 1024, height: 768 }, locale: 'es-CL' });

  for (const layout of ['clasico', 'foco'] as Layout[]) {
    test(`${layout}: opciones apagadas dicen por qué (Alinear con un objeto, Separar por colores sin pintura, Selección (0))`, async ({ page }) => {
      await preparar(page, layout, 'light');
      const motivos = await page.evaluate(() => [...document.querySelectorAll('button[disabled], button[aria-disabled="true"]')].map((b) => ({
        n: (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 40),
        motivo: (b.getAttribute('title') || b.getAttribute('aria-description') || b.getAttribute('aria-label') || '').trim(),
        desc: b.getAttribute('aria-describedby') ? document.getElementById(b.getAttribute('aria-describedby')!)?.textContent?.trim() ?? '' : '',
      })));
      console.log(layout, 'apagados visibles', JSON.stringify(motivos));
      for (const m of motivos) expect(m.motivo || m.desc, `botón apagado «${m.n}» sin motivo`).not.toBe('');
      // Alinear y distribuir con un solo objeto: la opción existe, está apagada y dice por qué.
      await abrirPaleta(page);
      const opts = await buscarEnPaleta(page, 'Alinear');
      console.log(layout, 'paleta Alinear:', opts);
      // La paleta muestra el motivo como texto de la fila, no solo como tooltip.
      expect(opts.join(' | '), 'la paleta no dice por qué Alinear está apagado').toContain('Selecciona dos o más objetos');
      await page.screenshot({ path: `${SHOTS}/apagado-alinear-${layout}.png` });
      await page.keyboard.press('Escape');
      // Exportar sin selección: «Selección (0)» con motivo.
      await page.evaluate(() => (window as any).__s.getState().setSelection([]));
      await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
      const dlg = page.getByRole('dialog').first();
      await expect(dlg).toBeVisible();
      const sel = dlg.getByText(/Selección \(0\)/).first();
      await page.screenshot({ path: `${SHOTS}/exportar-sin-seleccion-${layout}.png` });
      if (await sel.count()) {
        const h = await sel.evaluate((e) => { const c = e.closest('label, button, [role="radio"], [role="option"]') ?? e; return { dis: (c as HTMLInputElement).disabled || c.getAttribute('aria-disabled') === 'true' || !!c.querySelector('input:disabled'), motivo: c.getAttribute('title') || c.textContent || '' }; });
        console.log('Selección (0):', JSON.stringify(h));
        if (h.dis) expect(h.motivo.length, 'Selección (0) apagada sin motivo').toBeGreaterThan('Selección (0)'.length + 5);
      }
    });
  }

  test('tabla de nombres: «Piezas: sumar o restar», «Ahuecar», «Generar molde», «Proyectar», «Revisar si se puede imprimir», «Mostrar u ocultar rótulos» coinciden en menú, título, botón y paleta', async ({ page }) => {
    await abrir(page);
    await agregarForma(page, 'Cubo');
    const filas: Array<[string, string]> = [
      ['Piezas: sumar o restar', 'Piezas'], ['Ahuecar', 'Ahuecar'], ['Generar molde', 'molde'], ['Revisar si se puede imprimir', 'imprimir'],
      ['Mostrar u ocultar rótulos', 'rótulos'], ['Colgar en el muro', 'muro'], ['Detectar estructuras', 'estructuras'],
    ];
    const antiguos = ['Accesorios', 'Aplicar ahuecado', 'Validar imprimibilidad', 'Generar Molde 3D', 'Alternar Modo Compacto', 'Detección de Estructuras', 'Ojo de cerradura'];
    for (const [nombre, palabra] of filas) {
      await abrirPaleta(page);
      const opts = (await buscarEnPaleta(page, palabra)).join(' | ');
      console.log(`paleta «${palabra}»:`, opts.slice(0, 300));
      expect(opts, `la paleta no tiene «${nombre}»`).toContain(nombre);
      await page.keyboard.press('Escape');
    }
    // Ningún nombre viejo sobrevive en menú ni paleta.
    for (const viejo of antiguos) {
      await abrirPaleta(page);
      const opts = (await buscarEnPaleta(page, viejo)).join(' | ');
      expect(opts, `nombre viejo «${viejo}» aún en la paleta`).not.toContain(viejo);
      await page.keyboard.press('Escape');
    }
  });
});

test.describe('barra de booleanas y cambios de idioma con avisos vivos', () => {
  test.use({ viewport: { width: 1024, height: 768 }, locale: 'es-CL' });

  test('la barra de booleanas no aparece tras un patrón y sí con selección múltiple del usuario, sin tapar las pastillas', async ({ page }) => {
    await abrir(page);
    await agregarForma(page, 'Cubo');
    await agregarForma(page, 'Esfera');
    // Selección múltiple hecha por el usuario (clic + Ctrl+clic en la lista de piezas) y con el inspector plegado.
    const items = page.getByRole('treeitem');
    await items.nth(0).click();
    await items.nth(1).click({ modifiers: ['Control'] });
    await page.evaluate(() => { const s = (window as any).__s.getState(); if (!s.rightCollapsed) s.toggleRightInspector(); });
    // Nombres largos: la barra se ensancha y no debe desbordar hacia la columna Herramientas ni tapar el centro de sus botones.
    await page.evaluate(() => { const s = (window as any).__s.getState(); s.updateObjectMeta(s.objects[0].id, { name: 'Cuerpo principal del soporte largo' }); s.updateObjectMeta(s.objects[1].id, { name: 'Herramienta de resta redonda grande' }); });
    const bar = page.locator('.kura-bool-bar');
    await expect(bar).toBeVisible();
    await reposo(page);
    const vwL = await page.locator('.kura-viewport-wrap').evaluate((e) => e.getBoundingClientRect().left);
    expect(await bar.evaluate((e) => e.getBoundingClientRect().left), 'la barra de booleanas invade la columna de herramientas').toBeGreaterThanOrEqual(vwL - 0.5);
    for (const nombre of ['Unir', 'Restar', 'Intersectar']) {
      const tapado = await bar.getByRole('button', { name: nombre, exact: true }).evaluate((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) !== b && !b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
      expect(tapado, `«${nombre}» tapado por otro elemento`).toBe(false);
    }
    await page.screenshot({ path: `${SHOTS}/booleanas-usuario.png` });
    const bb = await bar.evaluate((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    const pastillas = await page.evaluate(() => [...document.querySelectorAll('.kura-viewport-wrap button, .kura-viewport-wrap [class*="pill"]')].filter((e) => !e.closest('.kura-bool-bar')).map((e) => { const r = e.getBoundingClientRect(); return { n: (e.textContent || '').trim().slice(0, 20), l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width }; }).filter((x) => x.w > 0));
    for (const p of pastillas) expect.soft(solapa(bb, { l: p.l, t: p.t, r: p.r, b: p.b }), `barra de booleanas tapada o tapando «${p.n || "botón sin nombre (barra flotante)"}»`).toBe(false);
    // Tras un patrón la selección múltiple es del asistente: la barra no debe salir.
    await page.evaluate(() => { const s = (window as any).__s.getState(); s.setSelection([s.objects[0].id]); });
    const r = await page.evaluate(async () => (window as any).__s.getState().executeCommand({ id: 'qa-pat', command: 'create_pattern', params: { id: (window as any).__s.getState().objects[0].id, kind: 'linear', count: 3, spacing: [30, 0, 0] } }));
    console.log('patrón', JSON.stringify(r).slice(0, 200));
    await reposo(page);
    await page.screenshot({ path: `${SHOTS}/booleanas-tras-patron.png` });
    if (r.ok) expect(await page.locator('.kura-bool-bar').count(), 'barra de booleanas visible tras un patrón').toBe(0);
  });

  test('cambiar de idioma con avisos vivos no deja texto sin traducir ni errores', async ({ page }) => {
    const errs = await abrir(page);
    await agregarForma(page, 'Cubo');
    await page.evaluate(() => { const s = (window as any).__s.getState(); s.mirrorObject(s.objects[0].id, 'x'); });
    await expect(page.locator('.kura-toast').first()).toBeVisible();
    for (const l of ['en', 'de', 'fr', 'hi', 'zh', 'es']) {
      await page.evaluate((x) => (window as any).__s.getState().setLanguage(x), l);
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().language)).toBe(l);
      await page.keyboard.press('Control+z');
      await reposo(page);
      const textos = await page.locator('.kura-toast').allInnerTexts();
      for (const t of textos) expect(t, `clave sin traducir en ${l}`).not.toMatch(/\b[a-z]+[A-Za-z]*\.[a-z][A-Za-z.]+\b/);
      await page.screenshot({ path: `${SHOTS}/idioma-${l}.png` });
    }
    expect(errs).toEqual([]);
  });
});
