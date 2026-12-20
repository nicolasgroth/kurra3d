/**
 * @file e2e/qa28-helpers.ts
 * @description Ayudantes de los recorridos QA28 (lote 7, interfaz Clásica, solo teclado a 1024 × 768): abre la web a ese
 * tamaño, agrega piezas, describe el elemento con foco, mide si el foco se ve (contorno, sombra o cambio de estilo en el
 * propio control o su contenedor), abre una acción del menú Acciones solo con teclas y avanza con Tab hasta un control.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, type Page } from '@playwright/test';
import { abrirWeb, crearPrimitiva } from './qa26-helpers';

export const sinRuido28 = (errs: string[]) => errs.filter((e) => !/favicon|WebGL|GPU|GL_|THREE\.Clock/i.test(e));

/** Web limpia a 1024 × 768 (el mínimo soportado). */
export const abrir1024 = (page: Page) => abrirWeb(page, { ancho: 1024, alto: 768 });

/** Agrega el cubo inicial por el store y, con `dos`, un segundo cubo separado. Devuelve los ids. */
export async function conPiezas(page: Page, dos = false, grande = false): Promise<string[]> {
  if (grande) await crearPrimitiva(page, 'box', 'Caja grande', [0, 0, 0], { width: 400, height: 40, depth: 40 });
  else await page.evaluate(() => (window as any).__s.getState().createStarterCube());
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
  if (dos) await crearPrimitiva(page, 'box', 'Caja B', [70, 0, 0], { width: 20, height: 20, depth: 20 });
  const ids = await page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => o.id as string));
  await page.evaluate((i) => (window as any).__s.setState({ selectedIds: i }), dos ? ids : [ids[0]]);
  return ids;
}

export interface Parada { tag: string; rol: string; nombre: string; x: number; y: number; r: number; b: number; foco: boolean; id: string }

/** Describe el elemento con foco; `foco` indica si hay algo que cambie al tenerlo (se compara con el desenfocado). */
export async function activo(page: Page, medirFoco = false): Promise<Parada> {
  return page.evaluate((medir) => {
    const e = document.activeElement as HTMLElement;
    const r = e.getBoundingClientRect();
    const firma = (n: Element) => {
      const c = getComputedStyle(n);
      return [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderTopColor, c.backgroundColor, c.textDecorationLine].join('|');
    };
    const cadena = (el: HTMLElement) => { const l: Element[] = [el]; let p = el.parentElement; for (let i = 0; i < 3 && p; i++, p = p.parentElement) l.push(p); return l; };
    let foco = true;
    if (medir && e !== document.body) {
      const c = getComputedStyle(e);
      const contorno = c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0 && c.outlineColor !== 'rgba(0, 0, 0, 0)';
      if (!contorno) {
        const con = cadena(e).map(firma);
        e.blur();
        const sin = cadena(e).map(firma);
        e.focus();
        foco = con.some((f, i) => f !== sin[i]);
      }
    }
    const nombre = (e.getAttribute('aria-label') || e.textContent || (e as HTMLInputElement).value || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    return { tag: e.tagName, rol: e.getAttribute('role') ?? '', nombre, x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom), foco, id: e.id };
  }, medirFoco);
}

/** Texto accesible aproximado del elemento con foco (etiqueta, texto o nombre del campo). */
export const nombreActivo = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    const lab = (e as HTMLInputElement).labels?.[0]?.textContent;
    return (e.getAttribute('aria-label') || lab || e.textContent || '').trim().replace(/\s+/g, ' ');
  });

export const enBody = (page: Page) => page.evaluate(() => document.activeElement === document.body || document.activeElement === null);

/** Rol ARIA o de etiqueta del elemento con foco. */
export const rolActivo = (page: Page): Promise<string> =>
  page.evaluate(() => { const e = document.activeElement as HTMLElement; return e.getAttribute('role') ?? e.tagName.toLowerCase(); });

/** Avanza con Tab (o atrás) hasta un elemento con ese rol que esté dentro del inspector (x ≥ 700). */
export async function llegarARolEnPanel(page: Page, rol: string, atras = false, max = 60): Promise<boolean> {
  for (let i = 0; i < max; i++) {
    const a = await activo(page);
    if ((await rolActivo(page)) === rol && a.x >= 700) return true;
    await page.keyboard.press(atras ? 'Shift+Tab' : 'Tab');
  }
  return false;
}

/** Pulsa Tab (o Shift+Tab) hasta que el elemento con foco coincida con `rx`; devuelve true si llegó. */
export async function llegarA(page: Page, rx: RegExp, opciones: { max?: number; atras?: boolean } = {}): Promise<boolean> {
  const tecla = opciones.atras ? 'Shift+Tab' : 'Tab';
  for (let i = 0; i < (opciones.max ?? 80); i++) {
    if (rx.test(await nombreActivo(page))) return true;
    await page.keyboard.press(tecla);
  }
  return rx.test(await nombreActivo(page));
}

/** Llega a un control probando hacia adelante y, si no está, hacia atrás. */
export async function llegarAmbos(page: Page, rx: RegExp, max = 80): Promise<boolean> {
  if (await llegarA(page, rx, { max })) return true;
  return llegarA(page, rx, { max, atras: true });
}

/** Navega el menú Acciones solo con teclado: foco en el disparador, Enter, flechas hasta el grupo y el ítem, Enter. */
export async function abrirAccionPorTeclado(page: Page, grupo: RegExp, item: RegExp): Promise<void> {
  await page.locator('.kura-topbar .kura-actions-trigger').focus();
  await page.keyboard.press('Enter');
  const menu = page.locator('.kura-actions-layer > [role="menu"]');
  await expect(menu).toBeVisible();
  const itemActivo = () => page.evaluate(() => (document.activeElement as HTMLElement)?.textContent?.trim().replace(/\s+/g, ' ') ?? '');
  for (let i = 0; i < 12 && !grupo.test(await itemActivo()); i++) await page.keyboard.press('ArrowDown');
  expect(await itemActivo()).toMatch(grupo);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.kura-actions-layer [role="menu"]').nth(1)).toBeVisible();
  for (let i = 0; i < 14 && !item.test(await itemActivo()); i++) await page.keyboard.press('ArrowDown');
  expect(await itemActivo()).toMatch(item);
  await page.keyboard.press('Enter');
}

/** Espera a que el panel recién abierto tenga el foco dentro (o falla con el estado). */
export const focoDentro = (page: Page, selector: string) =>
  expect.poll(() => page.evaluate((s) => !!document.activeElement?.closest(s), selector), { timeout: 15_000 }).toBe(true);

/** Revisa que el elemento con foco esté dentro de la ventana 1024 × 768 y no tapado por otro; devuelve el problema o ''. */
export async function problemaDeDisposicion(page: Page): Promise<string> {
  return page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    if (!e || e === document.body) return 'sin foco';
    const r = e.getBoundingClientRect();
    const nombre = (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40);
    if (r.width === 0 || r.height === 0) return `«${nombre}» sin tamaño`;
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return `«${nombre}» fuera de la ventana (${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`;
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (h && !(e === h || e.contains(h) || h.contains(e))) return `«${nombre}» tapado por ${h.tagName}.${String(h.className).slice(0, 30)}`;
    return '';
  });
}

/** Sin scroll horizontal del documento. */
export const sinScrollHorizontal = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1);

/** Escribe un valor en el campo con foco (selecciona todo, teclea y confirma con Tab). */
export async function escribirEnCampo(page: Page, valor: string): Promise<void> {
  await page.keyboard.press('Control+A');
  await page.keyboard.type(valor);
  await page.keyboard.press('Tab');
}
