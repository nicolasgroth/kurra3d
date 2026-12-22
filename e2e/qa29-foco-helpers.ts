/**
 * @file e2e/qa29-foco-helpers.ts
 * @description Ayudantes del recorrido de foco del lote K: abre la web a 1024×768 en Clásico o Foco, describe el elemento
 * con foco, mide el anillo (contorno, contraste y recorte), da la vuelta de Tab en un modal y abre superficies por teclado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, type Page } from '@playwright/test';
import { abrirAccionPorTeclado } from './qa28-helpers';
import { abrirWeb } from './qa26-helpers';

export type Disposicion = 'clasico' | 'foco';

export async function preparar(page: Page, disposicion: Disposicion, cubo = true): Promise<string[]> {
  const errs = await abrirWeb(page, { ancho: 1024, alto: 768 });
  if (cubo) await crearCubo(page);
  if (disposicion === 'foco') {
    await page.getByTestId('layout-switch').click();
    await expect(page.locator('.kura-app')).toHaveAttribute('data-foco', 'true');
  }
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
  return errs;
}

export async function crearCubo(page: Page): Promise<void> {
  await page.evaluate(() => (window as any).__s.getState().createStarterCube());
  await expect.poll(() => nPiezas(page)).toBeGreaterThan(0);
  await seleccionarTodo(page);
}
export const seleccionarTodo = (page: Page) =>
  page.evaluate(() => { const st = (window as any).__s; st.setState({ selectedIds: st.getState().objects.slice(0, 1).map((o: any) => o.id) }); });
export const nPiezas = (page: Page) => page.evaluate(() => (window as any).__s.getState().objects.length as number);

/** Descripción estable del elemento con foco (etiqueta, nombre y contenedor). */
export const quien = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null;
    if (!e || e === document.body) return 'BODY';
    const nombre = (e.getAttribute('aria-label') || (e as HTMLInputElement).labels?.[0]?.textContent || e.textContent || e.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    const cls = String(e.className && typeof e.className === 'string' ? e.className : '').split(' ').slice(0, 2).join('.');
    return `${e.tagName}${cls ? `.${cls}` : ''}«${nombre}»`;
  });

export const focoEn = (page: Page, selector: string) => page.evaluate((s) => !!document.activeElement?.closest(s), selector);
export const esperarFocoEn = (page: Page, selector: string, message?: string) =>
  expect.poll(async () => ((await focoEn(page, selector)) ? 'dentro' : await quien(page)), { timeout: 10_000, message }).toBe('dentro');
/** El foco, asentado (dos lecturas iguales separadas), no está en BODY. Devuelve dónde quedó. */
export async function focoAsentado(page: Page): Promise<string> {
  let previo = '';
  let iguales = 0;
  await expect.poll(async () => { const a = await quien(page); iguales = a === previo ? iguales + 1 : 0; previo = a; return iguales >= 3; }, { intervals: [120], timeout: 10_000 }).toBe(true);
  return previo;
}

/** Problema con el anillo de foco del elemento activo ('' si se ve): contorno ≥2 px, contraste ≥3 y sin recorte. */
export const problemaAnillo = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null;
    if (!e || e === document.body) return 'foco en BODY';
    const rgb = (c: string) => { const m = (c.match(/[\d.]+/g) ?? ['0', '0', '0', '0']).map(Number); if (c.startsWith('color(srgb')) { m[0] *= 255; m[1] *= 255; m[2] *= 255; } return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
    const lum = (c: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const fondo = (el: Element | null): number[] => { for (; el; el = el.parentElement) { const c = rgb(getComputedStyle(el).backgroundColor); if (c[3] > 0.9) return c; } return [255, 255, 255, 1]; };
    const nombre = (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 30);
    let n: HTMLElement | null = e;
    for (let i = 0; i < 3 && n; i++, n = n.parentElement) {
      const c = getComputedStyle(n);
      const w = parseFloat(c.outlineWidth);
      if (c.outlineStyle === 'none' || !(w >= 2) || rgb(c.outlineColor)[3] === 0) continue;
      const off = parseFloat(c.outlineOffset) || 0;
      const L1 = lum(rgb(c.outlineColor)); const L2 = lum(fondo(off < 0 ? n : n.parentElement));
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      if (ratio < 3) return `«${nombre}»: anillo con contraste ${ratio.toFixed(2)}`;
      const r = n.getBoundingClientRect();
      const fuera = off + w;
      const caja = { l: r.left - fuera, t: r.top - fuera, r: r.right + fuera, b: r.bottom + fuera };
      for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const q = p.getBoundingClientRect();
        // Recortado de verdad: dos lados o más del anillo quedan fuera del contenedor que recorta.
        const lados = [caja.l < q.left - 1, caja.t < q.top - 1, caja.r > q.right + 1, caja.b > q.bottom + 1].filter(Boolean).length;
        if (lados >= 2) return `«${nombre}»: anillo recortado en ${lados} lados por .${String(p.className).split(' ')[0]}`;
      }
      if (caja.r > innerWidth + 1 && caja.l < 0) return `«${nombre}»: anillo fuera de la ventana`;
      return '';
    }
    return `«${nombre}»: sin contorno de 2 px`;
  });

/** Vuelta completa de Tab (o Mayús+Tab) dentro del modal de arriba; devuelve las fugas y si volvió al inicio. */
export async function vueltaDeTab(page: Page, atras: boolean, max = 60): Promise<{ fugas: string[]; cerro: boolean; paradas: string[] }> {
  const fugas: string[] = [];
  const paradas: string[] = [];
  const tecla = atras ? 'Shift+Tab' : 'Tab';
  await page.evaluate(() => (document.activeElement as HTMLElement).setAttribute('data-qa29-ini', ''));
  let cerro = false;
  for (let i = 0; i < max && !cerro; i++) {
    await page.keyboard.press(tecla);
    const r = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      // En un grupo de radio la parada es la opción marcada, que puede haber cambiado durante la vuelta.
      const ini = document.querySelector<HTMLInputElement>('[data-qa29-ini]');
      return { dentro: !!e && e !== document.body && !!e.closest('dialog[open]'), inicio: !!e?.hasAttribute('data-qa29-ini') || (ini?.type === 'radio' && (e as HTMLInputElement)?.type === 'radio' && (e as HTMLInputElement).name === ini.name) };
    });
    const q = await quien(page);
    paradas.push(q);
    if (!r.dentro) fugas.push(`${tecla} ${i + 1}: ${q}`);
    cerro = r.inicio;
  }
  await page.evaluate(() => document.querySelectorAll('[data-qa29-ini]').forEach((e) => e.removeAttribute('data-qa29-ini')));
  return { fugas, cerro, paradas };
}

export const barraSup = (page: Page) => page.locator('.kura-topbar');

/** Abre desde un botón real (por teclado) y devuelve la descripción de quien abre. */
export async function porBoton(page: Page, selectorONombre: RegExp | string): Promise<string> {
  const b = typeof selectorONombre === 'string' ? page.locator(selectorONombre).first() : page.getByRole('button', { name: selectorONombre }).first();
  await b.focus();
  const q = await quien(page);
  await page.keyboard.press('Enter');
  return q;
}

/** Abre el menú de `disparador` y recorre con flechas hasta `item`; devuelve la descripción del disparador. */
export async function porMenu(page: Page, disparador: ReturnType<Page['locator']>, item: RegExp): Promise<string> {
  await disparador.focus();
  const q = await quien(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('[role="menu"]:visible').first()).toBeVisible();
  const vistos: string[] = [];
  for (let i = 0; i < 30; i++) {
    const t = await page.evaluate(() => (document.activeElement as HTMLElement).textContent?.trim().replace(/\s+/g, ' ') ?? '');
    if (item.test(t)) { await page.keyboard.press('Enter'); return q; }
    vistos.push(t);
    await page.keyboard.press('ArrowDown');
  }
  throw new Error(`no está ${item} en el menú: ${vistos.join(' | ')}`);
}
export const porInsertar = (page: Page, item: RegExp) => porMenu(page, barraSup(page).getByRole('button', { name: /^Insertar/ }).first(), item);
export const porAgregar = (page: Page, item: RegExp) => porMenu(page, page.locator('#kura-tool-rail').getByRole('button', { name: /^Agregar$/ }), item);

export async function porAccion(page: Page, grupo: RegExp, item: RegExp): Promise<string> {
  const d = page.locator('.kura-topbar .kura-actions-trigger');
  await d.focus();
  const q = await quien(page);
  await abrirAccionPorTeclado(page, grupo, item);
  return q;
}

/** Paleta: foco previo en `Ajustes` (queda como «quien abrió»), Ctrl+K, escribe y Enter. */
export async function porPaleta(page: Page, texto: string): Promise<string> {
  await barraSup(page).getByRole('button', { name: /^Ajustes$/ }).first().focus();
  const q = await quien(page);
  await page.keyboard.press('Control+k');
  const input = page.locator('input[role="combobox"]').first();
  await expect(input).toBeFocused();
  await input.fill(texto);
  await expect(page.locator('dialog[open] [role="option"]').first()).toBeVisible();
  await page.keyboard.press('Enter');
  return q;
}

export const abiertos = (page: Page) => page.locator('dialog[open], .kura-op-panel, .kura-ctx-action');

/** Cierra lo que haya quedado abierto (para que un caso fallido no arrastre al siguiente). */
export async function limpiar(page: Page): Promise<void> {
  for (let i = 0; i < 5 && (await abiertos(page).count()) > 0; i++) await page.keyboard.press('Escape');
  await page.evaluate(() => (window as any).__s.setState({ activeDialog: null, activeAction: null, activeTool: 'select' }));
}
