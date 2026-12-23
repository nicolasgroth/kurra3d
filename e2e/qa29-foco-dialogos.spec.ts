/**
 * @file e2e/qa29-foco-dialogos.spec.ts
 * @description Lote K: foco del teclado en diálogos y paneles, en Clásico y en Foco a 1024×768. Dirigido por tablas de
 * superficies (nombre, cómo se abre, selector, foco inicial, modal): agregar un diálogo es agregar una fila. Reglas:
 * 1 encierro, 2 retorno, 3 foco inicial y Enter sin efecto, 4 anillo medido, 5 orden de Tab, 6 Esc en paneles compartidos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { sinRuido28 } from './qa28-helpers';
import { stlCubes } from './ux-escena-helpers';
import * as f from './qa29-foco-helpers';
import { botonArchivo, crearPrimitiva, guardarDescarga, recargar } from './qa26-helpers';
import { llegarA } from './qa28-helpers';

test.use({ trace: 'off' });

interface Superficie {
  nombre: string;
  /** Selector de la superficie abierta. */
  sel: string;
  /** Abre por teclado o desde su botón real y devuelve la descripción de quien abrió (adonde debe volver). */
  abrir: (page: Page) => Promise<string>;
  /** Selector del control con el foco inicial (por defecto, cualquiera dentro). */
  inicial?: string;
  /** El que abrió no sobrevive: basta con que el foco no caiga en BODY. */
  sinRetornoFijo?: boolean;
  /** Panel de herramienta que no toma el foco al abrirse (queda en su botón del riel). */
  sinEntrada?: boolean;
  /** Se cierra solo con Esc o con su botón del riel. */
  sinBoton?: boolean;
  antes?: (page: Page) => Promise<void>;
  cerrarCon?: RegExp;
}

const DIALOGO = 'dialog[open]';
const conPlaca = async (page: Page) => {
  if ((await page.getByTestId('plate-bed-open').count()) === 0) {
    await page.evaluate(() => { const s = (window as any).__s.getState(); if (s.plates.length === 0) s.addPlate?.(); });
    if ((await page.getByTestId('plate-bed-open').count()) === 0) await page.getByTestId('plate-add-first').first().click();
  }
  await expect(page.getByTestId('plate-bed-open').first()).toBeVisible();
};

/** Una pieza que no cabe (el cubo inicial cabe y «Ajustar» no tiene opciones que ofrecer). */
const conPiezaGrande = async (p: Page) => {
  const id = () => p.evaluate(() => (window as any).__s.getState().objects.find((o: any) => o.name === 'Caja grande')?.id ?? '');
  if (!(await id())) await crearPrimitiva(p, 'box', 'Caja grande', [0, 0, 90], { width: 400, height: 40, depth: 40 });
  await p.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), await id());
};

/** Pieza parada de canto: Orientar propone otra posición (el cubo ya está bien puesto y no propone ninguna). */
const conPiezaParada = async (p: Page) => {
  const id = () => p.evaluate(() => (window as any).__s.getState().objects.find((o: any) => o.name === 'Placa parada')?.id ?? '');
  if (!(await id())) await crearPrimitiva(p, 'box', 'Placa parada', [0, 0, -90], { width: 6, height: 60, depth: 40 });
  await p.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), await id());
};

const MODALES: Superficie[] = [
  {
    // En Foco la versión no está en la barra a 1024 px: se abre desde la paleta.
    nombre: 'Acerca de', sel: `${DIALOGO}:has(.kura-about, [class*="about"])`,
    abrir: async (p) => ((await p.getByRole('button', { name: /^Versión .*Acerca de/ }).first().isVisible()) ? f.porBoton(p, /^Versión .*Acerca de/) : f.porPaleta(p, 'Acerca de')),
  },
  { nombre: 'Ajustes', sel: DIALOGO, abrir: (p) => f.porBoton(p, /^Ajustes$/) },
  { nombre: 'Atajos (F1)', sel: DIALOGO, abrir: async (p) => { await p.getByRole('button', { name: /^Ajustes$/ }).first().focus(); const q = await f.quien(p); await p.keyboard.press('F1'); return q; } },
  { nombre: 'Paleta de comandos', sel: DIALOGO, inicial: 'input[role="combobox"]', abrir: async (p) => { await p.getByRole('button', { name: /^Ajustes$/ }).first().focus(); const q = await f.quien(p); await p.keyboard.press('Control+k'); return q; } },
  { nombre: 'Exportar', sel: DIALOGO, inicial: '.kura-export-options input[type="radio"]:checked', abrir: (p) => f.porBoton(p, /^Exportar$/) },
  { nombre: 'Importar SVG', sel: DIALOGO, abrir: (p) => f.porInsertar(p, /SVG/) },
  { nombre: 'Ajustar a la impresora', sel: DIALOGO, inicial: '.kura-fit-options input[type="radio"]:checked', antes: conPiezaGrande, abrir: (p) => f.porAccion(p, /^Preparar/, /^Ajustar a la impresora/) },
  { nombre: 'Cama de la placa', sel: DIALOGO, inicial: 'input[type="radio"]:checked', antes: conPlaca, abrir: (p) => f.porBoton(p, '[data-testid="plate-bed-open"]') },
  { nombre: 'Detalles de la placa', sel: DIALOGO, inicial: 'input, textarea', antes: conPlaca, abrir: (p) => f.porBoton(p, '[data-testid="plate-details-open"]') },
  {
    nombre: 'Otra unidad', sel: DIALOGO, inicial: '.kura-unit-options input[type="radio"]:checked',
    antes: async (p) => {
      const id = () => p.evaluate(() => (window as any).__s.getState().objects.find((o: any) => /diminuto/.test(o.name))?.id ?? '');
      if (!(await id())) {
        const chooser = p.waitForEvent('filechooser');
        await p.getByRole('button', { name: 'Importar', exact: true }).first().click();
        await (await chooser).setFiles({ name: 'diminuto.stl', mimeType: 'model/stl', buffer: Buffer.from(stlCubes([[0, 0, 0]], 0.02)) });
        await expect.poll(id).not.toBe('');
      }
      await p.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), await id());
    },
    abrir: async (p) => {
      // En Foco el enlace vive en el inspector completo, no en la edición rápida.
      const completo = p.getByRole('button', { name: /^Inspector completo · / }).first();
      if (await completo.waitFor({ timeout: 1_500 }).then(() => true, () => false)) await completo.click();
      await expect(p.locator('.kura-unit-doubt-link').first()).toBeVisible();
      return f.porBoton(p, '.kura-unit-doubt-link');
    },
  },
];

const PANEL = '.kura-op-panel';
const paleta = (texto: string) => (p: Page) => f.porPaleta(p, texto);
const OPERACIONES: Superficie[] = [
  { nombre: 'Corte por plano', sel: PANEL, abrir: paleta('Corte por plano') },
  { nombre: 'Dividir para la cama', sel: PANEL, abrir: (p) => f.porAccion(p, /^Preparar/, /^Dividir para imprimir/) },
  { nombre: 'Molde', sel: PANEL, abrir: (p) => f.porAccion(p, /^Preparar/, /^Generar molde/) },
  { nombre: 'Proyectar', sel: PANEL, abrir: (p) => f.porAccion(p, /^Preparar/, /^Proyectar/) },
  { nombre: 'Rosca', sel: PANEL, abrir: (p) => f.porInsertar(p, /Rosca/) },
  { nombre: 'Imagen a 3D', sel: PANEL, abrir: (p) => f.porInsertar(p, /Imagen/) },
  { nombre: 'Texto 3D', sel: PANEL, inicial: '#kura-text3d-input', abrir: (p) => f.porAgregar(p, /^Texto 3D/) },
  { nombre: 'Imán', sel: PANEL, abrir: paleta('Alojamiento de imán') },
  { nombre: 'Torreta', sel: PANEL, abrir: paleta('Torreta para tornillo') },
  { nombre: 'Ojal', sel: PANEL, abrir: paleta('Colgar en el muro') },
  { nombre: 'Paso de cable', sel: PANEL, abrir: paleta('Paso de cable') },
  { nombre: 'Patrón', sel: PANEL, abrir: (p) => f.porAccion(p, /^Posición y tipo/, /^Patrón/) },
  { nombre: 'Repartir en placas', sel: PANEL, antes: conPlaca, abrir: (p) => f.porBoton(p, '[data-testid="plate-arrange"]') },
  { nombre: 'Asistentes', sel: PANEL, inicial: '#kura-asis-first', abrir: paleta('Asistentes') },
  { nombre: 'Medir (riel)', sel: '.kura-ctx-tool, .kura-measure-panel', sinRetornoFijo: true, sinEntrada: true, sinBoton: true, abrir: (p) => f.porBoton(p, '#kura-tool-rail button[aria-label^="Medir"]') },
];

const ACCION = '.kura-ctx-action';
const ACCIONES: Superficie[] = [
  { nombre: 'Ahuecar', sel: ACCION, abrir: (p) => f.porAccion(p, /^Preparar/, /^Ahuecar/) },
  { nombre: 'Simplificar', sel: ACCION, abrir: (p) => f.porAccion(p, /^Malla/, /^Simplificar/) },
  { nombre: 'Suavizar', sel: ACCION, abrir: (p) => f.porAccion(p, /^Malla/, /^Suavizar/) },
  { nombre: 'Orientar (con propuesta)', sel: ACCION, antes: conPiezaParada, inicial: '[role="option"][aria-selected="true"]', abrir: (p) => f.porAccion(p, /^Preparar/, /^Orientar/) },
  { nombre: 'Revisar si se puede imprimir', sel: ACCION, abrir: (p) => f.porAccion(p, /^Analizar/, /^Revisar si se puede/) },
];

/** Regla 2: Enter en un campo numérico confirma y deja el foco en ese campo, a la vista. Mira hasta tres por superficie. */
async function enterEnCampos(p: Page, sel: string): Promise<string[]> {
  const problemas: string[] = [];
  const campos = p.locator(sel).first().locator('.kura-precision-field:visible:enabled');
  for (let i = 0; i < Math.min(3, await campos.count()); i++) {
    const campo = campos.nth(i);
    await campo.focus();
    const antes = await f.quien(p);
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('Enter');
    const quedo = await f.focoAsentado(p);
    if (quedo !== antes) problemas.push(`Enter en ${antes}: foco en ${quedo}`);
    else {
      const tapa = await campo.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const encima = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return el.contains(encima) ? '' : `${encima?.tagName}.${encima?.getAttribute('class')} y=${Math.round(r.y)}`;
      });
      if (tapa) problemas.push(`Enter en ${antes}: el campo quedó tapado por ${tapa}`);
    }
  }
  return problemas;
}

/** Regla 2 (y 1 en los modales): abre, comprueba el foco inicial y la vuelta, cierra con Esc y con su botón. */
function casosDe(page: () => Page, s: Superficie, modal: boolean) {
  test(`${s.nombre}: foco inicial${modal ? ', encierro' : ''} y retorno con Esc y con botón`, async () => {
    const p = page();
    await f.limpiar(p);
    await f.seleccionarTodo(p);
    const problemas: string[] = [];
    for (const modo of s.sinBoton ? (['Escape'] as const) : (['Escape', 'boton'] as const)) {
      await s.antes?.(p);
      const origen = await s.abrir(p);
      const superficie = p.locator(s.sel).first();
      await expect(superficie, `${s.nombre} abre`).toBeVisible({ timeout: 20_000 });
      if (!s.sinEntrada) await f.esperarFocoEn(p, s.sel, 'el foco entra a la superficie');
      if (s.inicial) await f.esperarFocoEn(p, s.inicial, 'foco inicial').catch(async () => { problemas.push(`foco inicial: ${await f.quien(p)}`); });
      if (modo === 'Escape') {
        problemas.push(...(await enterEnCampos(p, s.sel)));
        if (modal) {
          for (const atras of [false, true]) {
            const v = await f.vueltaDeTab(p, atras);
            problemas.push(...v.fugas);
            if (!v.cerro) problemas.push(`${atras ? 'Mayús+Tab' : 'Tab'} no vuelve al inicio: ${v.paradas.slice(-6).join(' → ')}`);
          }
        }
        // Desde un campo de texto o numérico hay paneles que usan el primer Esc para revertir.
        for (let i = 0; i < 2 && (await superficie.isVisible().catch(() => false)); i++) {
          await p.keyboard.press('Escape');
          await superficie.waitFor({ state: 'hidden', timeout: 2_500 }).catch(() => undefined);
        }
      } else {
        const cerrar = superficie.getByRole('button', { name: s.cerrarCon ?? /^(Cerrar|Volver)$/ }).first();
        if ((await cerrar.count()) === 0) { problemas.push('sin botón Cerrar/Volver'); await p.keyboard.press('Escape'); }
        else { await cerrar.focus(); await p.keyboard.press('Enter'); }
      }
      await expect(superficie, `${s.nombre} se cierra con ${modo}`).toBeHidden();
      const quedo = await f.focoAsentado(p);
      if (quedo === 'BODY') problemas.push(`${modo}: foco en BODY`);
      else if (!s.sinRetornoFijo && quedo !== origen) problemas.push(`${modo}: foco en ${quedo}, abrió ${origen}`);
      await f.limpiar(p);
      await f.seleccionarTodo(p);
    }
    expect(problemas, problemas.join('\n')).toEqual([]);
  });
}

/** Página compartida por bloque: una sola carga. */
function conPagina(disposicion: f.Disposicion): { page: () => Page; errs: () => string[] } {
  let page: Page;
  let errs: string[] = [];
  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext({ locale: 'es-CL', viewport: { width: 1024, height: 768 } })).newPage();
    errs = await f.preparar(page, disposicion);
    page.setDefaultTimeout(15_000);
  });
  test.afterAll(async () => { await page.context().close(); });
  return { page: () => page, errs: () => errs };
}

const resumen = (p: Page) => p.evaluate(() => {
  const s = (window as any).__s.getState();
  return JSON.stringify([s.objects.map((o: any) => [o.id, o.scale, o.rotation, o.position, o.stats?.volumeMm3]), s.past.length]);
});

function reglasExtra(disposicion: f.Disposicion) {
  test.describe('regla 3: opción elegida, flechas y Enter sin efecto', () => {
    const c = conPagina(disposicion);
    const radios = [...MODALES.filter((m) => ['Exportar', 'Ajustar a la impresora', 'Otra unidad'].includes(m.nombre))];
    for (const s of radios) {
      test(`${s.nombre}: flechas recorren las opciones y Enter no aplica ni exporta`, async () => {
        const p = c.page();
        await f.limpiar(p);
        await f.seleccionarTodo(p);
        await s.antes?.(p);
        await s.abrir(p);
        await f.esperarFocoEn(p, s.inicial!, 'foco inicial en la opción elegida');
        const marcado = () => p.evaluate(() => (document.activeElement as HTMLInputElement).closest('label')?.textContent?.trim() ?? '');
        const uno = await marcado();
        await p.keyboard.press('ArrowDown');
        const dos = await marcado();
        expect(dos, 'la flecha cambia de opción').not.toBe(uno);
        expect(await p.evaluate(() => (document.activeElement as HTMLInputElement).checked), 'la opción con foco queda marcada').toBe(true);
        const antes = await resumen(p);
        let descargas = 0;
        const contar = () => { descargas++; };
        p.on('download', contar);
        await p.keyboard.press('Enter');
        await p.keyboard.press('Enter');
        await p.evaluate(() => new Promise<void>((r) => setTimeout(r, 700)));
        await expect(p.locator('dialog[open]'), 'sigue abierto').toHaveCount(1);
        expect(await resumen(p), 'la escena no cambió').toBe(antes);
        expect(descargas, 'nada se exportó').toBe(0);
        p.off('download', contar);
        await f.limpiar(p);
      });
    }
    test('Otra unidad: pasar con Tab hasta «Aplicar» no cambia la opción elegida', async () => {
      const p = c.page();
      const s = MODALES.find((m) => m.nombre === 'Otra unidad')!;
      await f.limpiar(p);
      await s.antes!(p);
      await s.abrir(p);
      await f.esperarFocoEn(p, s.inicial!);
      const elegida = () => p.evaluate(() => document.querySelector('.kura-unit-options input[type="radio"]:checked')?.closest('label')?.textContent?.trim() ?? '');
      const antes = await elegida();
      expect(await llegarA(p, /^(Aplicar|Cambiar|Usar)/, { max: 10 }), `botón de aplicar (${await f.quien(p)})`).toBe(true);
      const despues = await elegida();
      await f.limpiar(p);
      expect(despues, 'Tab cambió la unidad elegida').toBe(antes);
    });
    test('Ajustar con una pieza que ya cabe (sin opciones): el foco inicial no queda en «Cerrar»', async () => {
      const p = c.page();
      await f.limpiar(p);
      await p.evaluate(() => { const st = (window as any).__s; st.setState({ selectedIds: [st.getState().objects.find((o: any) => o.name !== 'Caja grande' && !/diminuto/.test(o.name)).id] }); });
      await f.porAccion(p, /^Preparar/, /^Ajustar a la impresora/);
      await expect(p.locator('dialog[open] .kura-fit-status')).not.toHaveText(/^$/);
      const quedo = await f.focoAsentado(p);
      await f.limpiar(p);
      expect(quedo).not.toContain('«Cerrar»');
    });
    test('Orientar con una pieza ya bien puesta (cubo): el foco inicial va a la lista de resultados', async () => {
      const p = c.page();
      await f.limpiar(p);
      await f.seleccionarTodo(p);
      await f.porAccion(p, /^Preparar/, /^Orientar/);
      await expect(p.getByTestId('orient-option').first()).toBeVisible();
      await f.esperarFocoEn(p, '[role="option"]', 'foco inicial en la lista').finally(() => f.limpiar(p));
    });
    test('Orientar: parte en la opción elegida, flechas recorren, Enter y Espacio no aplican', async () => {
      const p = c.page();
      await f.limpiar(p);
      await conPiezaParada(p);
      const origen = await f.porAccion(p, /^Preparar/, /^Orientar/);
      await f.esperarFocoEn(p, '[role="option"][aria-selected="true"]', 'foco inicial en la opción elegida');
      const id = () => p.evaluate(() => (document.activeElement as HTMLElement).dataset.candidate ?? '');
      const uno = await id();
      const antes = await resumen(p);
      await p.keyboard.press('ArrowDown');
      await expect.poll(id).not.toBe(uno);
      expect(await f.problemaAnillo(p), 'anillo en la opción').toBe('');
      await p.keyboard.press('Enter');
      expect(await f.focoEn(p, '[role="option"]')).toBe(true);
      await p.keyboard.press('Space');
      await p.evaluate(() => new Promise<void>((r) => setTimeout(r, 500)));
      expect(await resumen(p), 'elegir no aplica').toBe(antes);
      await p.keyboard.press('Home');
      await expect.poll(id).toBe(uno);
      await p.keyboard.press('Escape');
      await expect(p.locator(ACCION)).toBeHidden();
      expect(await f.focoAsentado(p)).toBe(origen);
    });
    test('sin errores de consola', () => { expect(sinRuido28(c.errs())).toEqual([]); });
  });

  test.describe('regla 4: anillo medido en claro y oscuro', () => {
    const c = conPagina(disposicion);
    for (const tema of ['light', 'dark'] as const) {
      const poner = async () => {
        const p = c.page();
        await f.limpiar(p);
        await f.seleccionarTodo(p);
        await p.evaluate((t) => (window as any).__s.getState().setColorScheme(t), tema);
        return p;
      };
      test(`${tema}: campo numérico, Cerrar y opción de diálogo`, async () => {
        const p = await poner();
        await f.porAccion(p, /^Preparar/, /^Ahuecar/);
        await f.esperarFocoEn(p, ACCION);
        for (let i = 0; i < 25 && !(await p.evaluate(() => { const e = document.activeElement as HTMLInputElement; return e.tagName === 'INPUT' && (e.type === 'number' || e.getAttribute('role') === 'spinbutton' || e.inputMode === 'decimal'); })); i++) await p.keyboard.press('Tab');
        expect(await f.problemaAnillo(p), 'campo numérico').toBe('');
        await f.limpiar(p);
        await f.porBoton(p, /^Ajustes$/);
        const cerrar = p.locator('dialog[open]').getByRole('button', { name: 'Cerrar', exact: true }).first();
        for (let i = 0; i < 40 && !(await cerrar.evaluate((e) => e === document.activeElement)); i++) await p.keyboard.press('Shift+Tab');
        await expect(cerrar).toBeFocused();
        expect(await f.problemaAnillo(p), 'Cerrar').toBe('');
        await f.limpiar(p);
      });
      test(`${tema}: barra flotante con Alt+., Historial con ratón y árbol de Escena`, async () => {
        const p = await poner();
        const problemas: string[] = [];
        await p.locator('.kura-viewport-wrap canvas').first().focus();
        await p.keyboard.press('Alt+.');
        if (!(await f.focoEn(p, '.kura-floating-bar, [data-floating-bar], [role="toolbar"]'))) problemas.push(`Alt+.: foco en ${await f.quien(p)}`);
        problemas.push(await f.problemaAnillo(p));
        await p.keyboard.press('Escape');
        await p.locator('.kura-history-trigger').first().click();
        await f.esperarFocoEn(p, '.kura-history-list');
        problemas.push(await f.problemaAnillo(p));
        await p.keyboard.press('Escape');
        const arbol = p.locator('[role="tree"], [role="listbox"].kura-scene-list').first();
        if (await arbol.isVisible()) {
          await p.locator('.kura-scene-search-input').first().focus();
          for (let i = 0; i < 6 && !(await arbol.evaluate((e) => e === document.activeElement)); i++) await p.keyboard.press('Tab');
          if (await arbol.evaluate((e) => e === document.activeElement)) problemas.push(await f.problemaAnillo(p));
          else problemas.push(`no llegué al árbol: ${await f.quien(p)}`);
        } else if (disposicion === 'clasico') problemas.push('árbol de Escena no visible');
        expect(problemas.filter(Boolean)).toEqual([]);
      });
      test(`${tema}: interruptores de Módulos, anillo y 24 px`, async () => {
        const p = await poner();
        await f.porBoton(p, /^Ajustes$/);
        await p.getByRole('tab', { name: /Módulos/ }).focus();
        await p.keyboard.press('Enter');
        const sw = p.locator('dialog[open] [role="switch"], dialog[open] input[type="checkbox"]');
        await expect(sw.first()).toBeVisible();
        const chicos = await sw.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { n: e.getAttribute('aria-label') ?? e.id, w: r.width, h: r.height }; }).filter((x) => x.w < 24 || x.h < 24));
        expect(chicos, 'interruptores bajo 24 px').toEqual([]);
        for (let i = 0; i < 30 && !(await f.focoEn(p, '[role="switch"], input[type="checkbox"]')); i++) await p.keyboard.press('Tab');
        expect(await f.problemaAnillo(p), 'interruptor').toBe('');
        await f.limpiar(p);
      });
    }
    test('sin errores de consola', () => { expect(sinRuido28(c.errs())).toEqual([]); });
  });

  test.describe('regla 2: acciones sobre la pieza', () => {
    const c = conPagina(disposicion);
    const reponer = async () => {
      const p = c.page();
      await f.limpiar(p);
      if ((await f.nPiezas(p)) === 0) await f.crearCubo(p);
      await f.seleccionarTodo(p);
      return p;
    };
    test('Aplicar en Suavizar deja el foco fuera de BODY y un segundo Enter no repite', async () => {
      const p = await reponer();
      // Una esfera: en el cubo «Conservar aristas» fija todos los vértices y Aplicar no cambia nada.
      await crearPrimitiva(p, 'sphere', 'Bola', [90, 0, 0], {});
      await p.evaluate(() => { const st = (window as any).__s; st.setState({ selectedIds: [st.getState().objects.at(-1).id] }); });
      await f.porAccion(p, /^Malla/, /^Suavizar/);
      await f.esperarFocoEn(p, ACCION);
      expect(await llegarA(p, /^Aplicar$/, { max: 40 }), 'botón de aplicar').toBe(true);
      const pasos = () => p.evaluate(() => (window as any).__s.getState().past.length as number);
      const antes = await pasos();
      await p.keyboard.press('Enter');
      await expect.poll(pasos, { timeout: 30_000 }).toBe(antes + 1);
      expect(await f.focoAsentado(p)).not.toBe('BODY');
    });
    for (const [nombre, item] of [['Duplicar', /^Duplicar/], ['Eliminar', /^(Eliminar|Borrar)/]] as const) {
      test(`${nombre} desde la barra flotante con teclado`, async () => {
        const p = await reponer();
        await p.locator('.kura-viewport-wrap canvas').first().focus();
        await p.keyboard.press('Alt+.');
        await expect.poll(() => f.quien(p)).not.toContain('CANVAS');
        for (let i = 0; i < 12 && !item.test(await p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? '')); i++) await p.keyboard.press('ArrowRight');
        const n = await f.nPiezas(p);
        await p.keyboard.press('Enter');
        const esperado = nombre === 'Duplicar' ? n + 1 : n - 1;
        await expect.poll(() => f.nPiezas(p)).toBe(esperado);
        const quedo = await f.focoAsentado(p);
        expect(quedo).not.toBe('BODY');
        // Duplicar sigue a la vista con la copia seleccionada: el foco queda en el mismo botón (criterio 2). Eliminar desaparece
        // con la pieza, y la guarda no puede dejar el foco en algo que un segundo Enter repita.
        if (nombre === 'Eliminar') {
          await p.keyboard.press('Enter');
          await p.evaluate(() => new Promise<void>((r) => setTimeout(r, 600)));
          expect(await f.nPiezas(p), `segundo Enter (foco en ${quedo}) no repite`).toBe(esperado);
        }
        await p.keyboard.press('Control+z');
        await expect.poll(() => f.nPiezas(p)).toBe(n);
        expect(await f.focoAsentado(p), 'foco tras Ctrl+Z').not.toBe('BODY');
      });
    }
    test('Duplicar doce veces seguidas desde la barra flotante conserva el foco en su botón', async () => {
      test.setTimeout(120_000);
      const p = await reponer();
      await p.locator('.kura-viewport-wrap canvas').first().focus();
      const enDuplicar = () => p.evaluate(() => document.activeElement?.getAttribute('data-action') ?? document.activeElement?.tagName);
      const irADuplicar = async () => {
        await p.keyboard.press('Alt+.');
        await expect.poll(() => f.focoEn(p, '.kura-floating-bar')).toBe(true);
        for (let i = 0; i < 12 && (await enDuplicar()) !== 'duplicate'; i++) await p.keyboard.press('ArrowRight');
        expect(await enDuplicar()).toBe('duplicate');
      };
      const perdidas: string[] = [];
      await irADuplicar();
      for (let vez = 1; vez <= 12; vez++) {
        const n = await f.nPiezas(p);
        await p.keyboard.press('Enter');
        await expect.poll(() => f.nPiezas(p)).toBe(n + 1);
        await f.focoAsentado(p);
        const quedo = await enDuplicar();
        if (quedo !== 'duplicate') perdidas.push(`vez ${vez}: ${await f.quien(p)}`);
        // La mitad de las veces se vuelve a entrar a la barra desde el visor, como haría una persona.
        if (quedo !== 'duplicate' || vez % 2 === 0) {
          await p.locator('.kura-viewport-wrap canvas').first().focus();
          await irADuplicar();
        }
      }
      expect(perdidas).toEqual([]);
    });
    test('Enter en la posición del inspector aplica, pasa el foco al visor y Ctrl+Z lo deshace', async () => {
      const p = c.page();
      await f.limpiar(p);
      await f.seleccionarTodo(p);
      // En Foco la posición está en el inspector completo.
      const completo = p.getByRole('button', { name: /^Inspector completo · / }).first();
      if (await completo.isVisible()) await completo.click();
      const campo = p.locator('#kura-inspector-panel .kura-precision-field:visible:enabled, .foco-dock .kura-precision-field:visible:enabled').first();
      await expect(campo).toBeVisible();
      const antes = await resumen(p);
      await campo.focus();
      await p.keyboard.type('12');
      await p.keyboard.press('Enter');
      await expect.poll(() => resumen(p)).not.toBe(antes);
      expect(await f.focoAsentado(p)).toMatch(/^CANVAS/);
      await p.keyboard.press('Control+z');
      await expect.poll(() => resumen(p)).toBe(antes);
    });
    test('Ctrl+Z tras colocar un agregado no deja el foco en BODY', async () => {
      const p = await reponer();
      await f.porPaleta(p, 'Alojamiento de imán');
      await f.esperarFocoEn(p, PANEL);
      const pasos = () => p.evaluate(() => (window as any).__s.getState().past.length as number);
      const antes = await pasos();
      expect(await llegarA(p, /^(Colocar|Agregar|Crear|Aplicar)/, { max: 30 }), `botón de colocar (${await f.quien(p)})`).toBe(true);
      await p.keyboard.press('Enter');
      await expect.poll(pasos, { timeout: 30_000 }).toBeGreaterThan(antes);
      const trasColocar = await f.focoAsentado(p);
      expect(trasColocar, 'tras colocar').not.toBe('BODY');
      await p.keyboard.press('Control+z');
      await expect.poll(pasos).toBe(antes);
      expect(await f.focoAsentado(p), 'tras Ctrl+Z').not.toBe('BODY');
      await f.limpiar(p);
    });
    test('Historial: elegir un paso con Enter devuelve el foco a su botón', async () => {
      const p = await reponer();
      const d = p.locator('.kura-history-trigger').first();
      await d.focus();
      const origen = await f.quien(p);
      await p.keyboard.press('Enter');
      await f.esperarFocoEn(p, '.kura-history-list');
      await p.keyboard.press('ArrowUp');
      await p.keyboard.press('Enter');
      await expect(p.locator('.kura-history-pop')).toBeHidden();
      const quedo = await f.focoAsentado(p);
      expect(quedo).not.toBe('BODY');
      if (await d.isEnabled()) expect(quedo).toBe(origen);
      await p.evaluate(() => (window as any).__s.getState().redo());
    });
    test('cargar un .kura desde el selector de archivos no deja el foco en BODY', async () => {
      const p = await reponer();
      const { bytes } = await guardarDescarga(p);
      const ya = p.getByRole('button', { name: 'Ya lo guardé', exact: true });
      if (await ya.isVisible().catch(() => false)) await ya.click();
      // Con un cambio pendiente sale la pregunta (diálogo de decisión): encierro, retorno al cancelar y luego seguir.
      const guardadas = await f.nPiezas(p);
      await crearPrimitiva(p, 'box', 'Sin guardar', [-90, 0, 0], { width: 10, height: 10, depth: 10 });
      const abrir = await botonArchivo(p, 'Abrir proyecto…');
      const pregunta = p.locator('dialog[open]');
      await abrir.focus();
      const origen = await f.quien(p);
      await p.keyboard.press('Enter');
      await f.esperarFocoEn(p, 'dialog[open]', 'el foco entra a la pregunta');
      for (const atras of [false, true]) {
        const v = await f.vueltaDeTab(p, atras);
        expect(v.fugas).toEqual([]);
        expect(v.cerro, v.paradas.join(' → ')).toBe(true);
      }
      await p.keyboard.press('Escape');
      await expect(pregunta).toHaveCount(0);
      expect(await f.focoAsentado(p), 'al cancelar la pregunta').toBe(origen);
      const chooser = p.waitForEvent('filechooser');
      await p.keyboard.press('Enter');
      await f.esperarFocoEn(p, 'dialog[open]');
      expect(await llegarA(p, /^Descartar$/, { max: 8 }), 'botón Descartar').toBe(true);
      await p.keyboard.press('Enter');
      await (await chooser).setFiles({ name: 'vuelta.kura', mimeType: 'application/octet-stream', buffer: bytes });
      await expect.poll(() => f.nPiezas(p), { timeout: 30_000 }).toBe(guardadas);
      await expect.poll(() => f.nPiezas(p)).toBeGreaterThan(0);
      const quedo = await f.focoAsentado(p);
      test.info().annotations.push({ type: 'foco tras abrir .kura', description: quedo });
      expect(quedo).not.toBe('BODY');
    });
    test('sin errores de consola', () => { expect(sinRuido28(c.errs())).toEqual([]); });
  });

  test.describe('secuencias que podrían perder el foco', () => {
    const c = conPagina(disposicion);
    const partir = async () => {
      const p = c.page();
      await f.limpiar(p);
      if ((await f.nPiezas(p)) === 0) await f.crearCubo(p);
      await f.seleccionarTodo(p);
      return p;
    };
    test('Esc repetido y Enter repetido al abrir y cerrar no dejan BODY ni cambian la escena', async () => {
      const p = await partir();
      const antes = await resumen(p);
      const origen = await f.porBoton(p, /^Exportar$/);
      await f.esperarFocoEn(p, 'dialog[open]');
      for (let i = 0; i < 4; i++) await p.keyboard.press('Escape');
      await expect(p.locator('dialog[open]')).toHaveCount(0);
      expect(await f.focoAsentado(p)).toBe(origen);
      // Enter mantenido sobre el botón que abre: el diálogo queda abierto y nada se exporta.
      await p.keyboard.down('Enter');
      for (let i = 0; i < 5; i++) await p.keyboard.down('Enter');
      await p.keyboard.up('Enter');
      await expect(p.locator('dialog[open]')).toHaveCount(1);
      await f.esperarFocoEn(p, 'dialog[open]');
      expect(await resumen(p)).toBe(antes);
    });
    test('un diálogo abierto con la paleta sobre otro foco vuelve a quien estaba antes de la paleta', async () => {
      const p = await partir();
      const origen = await f.porPaleta(p, 'Atajos');
      await expect(p.locator('dialog[open]')).toHaveCount(1);
      await f.esperarFocoEn(p, 'dialog[open]');
      await p.keyboard.press('Escape');
      await expect(p.locator('dialog[open]')).toHaveCount(0);
      expect(await f.focoAsentado(p)).toBe(origen);
    });
    test('con ratón, un diálogo abierto desde el menú contextual del visor devuelve el foco al visor', async () => {
      const p = await partir();
      const lienzo = p.locator('.kura-viewport-wrap canvas').first();
      await lienzo.focus();
      const origen = await f.quien(p);
      const r = (await lienzo.boundingBox())!;
      // Zona vacía del visor, lejos de la pieza y de las barras.
      await p.mouse.click(r.x + r.width * 0.25, r.y + r.height * 0.3, { button: 'right' });
      await p.getByRole('menuitem', { name: 'Agregar forma' }).click();
      await p.getByRole('menuitem', { name: /SVG/ }).first().click();
      await f.esperarFocoEn(p, 'dialog[open]');
      await p.keyboard.press('Escape');
      await expect(p.locator('dialog[open]')).toHaveCount(0);
      expect(await f.focoAsentado(p)).toBe(origen);
    });
    for (const nombre of ['Ajustes', 'Exportar', 'Acerca de', 'Atajos (F1)']) {
      test(`${nombre}: el «Deshacer» del aviso se alcanza con el ratón y queda fuera del Tab`, async () => {
        const p = await partir();
        // Otra pieza: Exportar se apaga con la escena vacía.
        await crearPrimitiva(p, 'box', `Sobra ${nombre}`, [70, 0, 0], {});
        await p.evaluate(() => { const st = (window as any).__s; st.getState().dismissAllToasts?.(); st.setState({ selectedIds: [st.getState().objects.at(-1).id] }); });
        const n = await f.nPiezas(p);
        await p.locator('.kura-viewport-wrap canvas').first().focus();
        await p.keyboard.press('Delete');
        await expect.poll(() => f.nPiezas(p)).toBe(n - 1);
        const deshacer = p.locator('.kura-toast').getByRole('button', { name: 'Deshacer' }).first();
        await expect(deshacer).toBeVisible();
        const origen = await MODALES.find((m) => m.nombre === nombre)!.abrir(p);
        await f.esperarFocoEn(p, DIALOGO);
        await expect.poll(() => deshacer.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }), { message: 'nada tapa «Deshacer»' }).toBe(true);
        expect((await f.vueltaDeTab(p, false)).paradas.join(' ')).not.toContain('Deshacer');
        await deshacer.click();
        await expect.poll(() => f.nPiezas(p)).toBe(n);
        await expect(p.locator(DIALOGO)).toHaveCount(1);
        await p.keyboard.press('Escape');
        await expect(p.locator(DIALOGO)).toHaveCount(0);
        expect(await f.focoAsentado(p)).toBe(origen);
      });
    }
    test('un aviso con botones queda fuera del Tab con un modal abierto y vuelve al orden al cerrarlo', async () => {
      const p = await partir();
      await p.evaluate(() => (window as any).__s.getState().addToast('Aviso de prueba', 'warning', { label: 'Hacer algo', run: () => undefined }));
      const boton = p.locator('.kura-toast button').first();
      await expect(boton).toBeVisible();
      expect(await boton.evaluate((e) => (e as HTMLElement).tabIndex)).toBe(0);
      await f.porBoton(p, /^Exportar$/);
      await f.esperarFocoEn(p, 'dialog[open]');
      const v = await f.vueltaDeTab(p, false);
      expect(v.fugas).toEqual([]);
      expect(v.paradas.join(' ')).not.toContain('Hacer algo');
      await p.keyboard.press('Escape');
      await expect(p.locator('dialog[open]')).toHaveCount(0);
      await expect.poll(() => boton.evaluate((e) => (e as HTMLElement).tabIndex)).toBe(0);
      // Cerrar el aviso con el foco dentro: el foco no cae a BODY.
      const cerrar = p.locator('.kura-toast').filter({ hasText: 'Aviso de prueba' }).getByRole('button', { name: 'Cerrar' });
      await cerrar.focus();
      await p.keyboard.press('Enter');
      await expect(cerrar).toHaveCount(0);
      expect(await f.focoAsentado(p)).not.toBe('BODY');
    });
    test('cambiar de panel, borrar la selección o cambiar de disposición con un panel abierto', async () => {
      const p = await partir();
      const problemas: string[] = [];
      const anotar = async (paso: string) => { const q = await f.focoAsentado(p); if (q === 'BODY') problemas.push(`${paso}: BODY`); };
      await f.porAccion(p, /^Preparar/, /^Ahuecar/);
      await f.esperarFocoEn(p, ACCION);
      await f.porAccion(p, /^Malla/, /^Simplificar/);
      await f.esperarFocoEn(p, ACCION);
      await anotar('de Ahuecar a Simplificar');
      await p.evaluate(() => (window as any).__s.setState({ selectedIds: [] }));
      await anotar('selección vacía con Simplificar abierto');
      await f.seleccionarTodo(p);
      await f.limpiar(p);
      await f.porPaleta(p, 'Corte por plano');
      await f.esperarFocoEn(p, PANEL);
      await p.evaluate(() => { const s = (window as any).__s.getState(); s.deleteObjects?.(s.selectedIds); });
      await anotar('pieza borrada con Corte abierto');
      await p.keyboard.press('Escape');
      await anotar('Esc tras borrar la pieza');
      await f.limpiar(p);
      if ((await f.nPiezas(p)) === 0) await f.crearCubo(p);
      await f.seleccionarTodo(p);
      await f.porAccion(p, /^Preparar/, /^Ahuecar/);
      await f.esperarFocoEn(p, ACCION);
      for (const vez of ['ida', 'vuelta']) {
        await p.keyboard.press('F8');
        await anotar(`F8 (${vez}) con Ahuecar abierto`);
      }
      expect(problemas).toEqual([]);
    });
    test('sin errores de consola', () => { expect(sinRuido28(c.errs())).toEqual([]); });
  });

  test.describe('regla 5: orden de Tab', () => {
    const c = conPagina(disposicion);
    test('primer Tab en los saltos, luego la barra, cubo un solo tope con flechas y sin BODY', async () => {
      const p = c.page();
      await p.evaluate(() => (window as any).__s.setState({ selectedIds: [] }));
      await p.reload();
      await p.getByText('Manifold WASM Listo').waitFor({ timeout: 60_000 });
      const d = p.getByRole('button', { name: 'Descartar', exact: true }).first();
      if (await d.isVisible().catch(() => false)) await d.click();
      await p.reload();
      await p.getByText('Manifold WASM Listo').waitFor({ timeout: 60_000 });
      const orden: string[] = [];
      for (let i = 0; i < 90; i++) {
        await p.keyboard.press('Tab');
        const q = await f.quien(p);
        const zona = await p.evaluate(() => { const e = document.activeElement as HTMLElement; return e.closest('.kura-skip-link') ? 'salto' : e.closest('.kura-viewcube-keys') ? 'cubo' : e.closest('.kura-topbar') ? 'barra' : e === document.body ? 'BODY' : 'resto'; });
        if (q === 'BODY') break;
        if (orden.length > 5 && orden[0].endsWith(q)) break;
        orden.push(`${zona}|${q}`);
      }
      const zonas = orden.map((o) => o.split('|')[0]);
      expect(zonas.slice(0, 3), orden.slice(0, 4).join(' / ')).toEqual(['salto', 'salto', 'salto']);
      expect(zonas[3]).toBe('barra');
      expect(zonas.filter((z) => z === 'cubo'), 'cubo: un solo tope').toHaveLength(1);
      expect(zonas.indexOf('cubo')).toBe(zonas.lastIndexOf('barra') + 1);
      await p.locator('.kura-viewcube-keys button').first().focus();
      const a = await f.quien(p);
      await p.keyboard.press('ArrowRight');
      expect(await f.quien(p)).not.toBe(a);
      await p.keyboard.press('ArrowLeft');
      expect(await f.quien(p)).toBe(a);
    });
    test('clic en un área vacía de un panel y Tab sigue desde ese punto', async () => {
      const p = c.page();
      await recargar(p, true);
      if ((await f.nPiezas(p)) === 0) await f.crearCubo(p);
      await f.seleccionarTodo(p);
      let probadas = 0;
      for (const sel of ['#kura-inspector-panel', '.kura-topbar']) {
        const zona = p.locator(sel).first();
        if (!(await zona.isVisible())) continue;
        const punto = await zona.evaluate((z) => {
          const r = z.getBoundingClientRect();
          for (let y = r.bottom - 6; y > r.top; y -= 7) for (let x = r.left + 6; x < r.right; x += 11) {
            const h = document.elementFromPoint(x, y) as HTMLElement | null;
            if (h && z.contains(h) && !h.closest('button, a, input, select, textarea, label, summary, [tabindex], canvas')) return { x, y };
          }
          return null;
        });
        if (!punto) continue;
        probadas++;
        await p.mouse.click(punto.x, punto.y);
        await p.keyboard.press('Tab');
        expect(await f.focoEn(p, '.kura-skip-link'), `${sel}: Tab tras clic en vacío saltó a los enlaces (${await f.quien(p)})`).toBe(false);
      }
      expect(probadas, 'zonas vacías probadas').toBeGreaterThan(0);
    });
    test('sin errores de consola', () => { expect(sinRuido28(c.errs())).toEqual([]); });
  });

  test.describe('regla 6: Esc en paneles compartidos', () => {
    const c = conPagina(disposicion);
    for (const seleccion of [true, false]) {
      for (const plegado of [false, true]) {
        test(`Proyecto ${seleccion ? 'con' : 'sin'} selección, inspector ${plegado ? 'plegado' : 'abierto'}: Esc cierra, suelta el pin y vuelve al botón`, async () => {
          const p = c.page();
          await f.limpiar(p);
          await p.evaluate((s) => (window as any).__s.setState({ projectPanelPin: null, selectedIds: s ? (window as any).__s.getState().objects.slice(0, 1).map((o: any) => o.id) : [] }), seleccion);
          const plegar = p.locator('.kura-panel-edge-btn.is-right, [data-foco-details]').first();
          const hay = await plegar.isVisible();
          const panel = p.locator('#kura-inspector-panel');
          if (plegado) {
            test.skip(!hay, 'sin control para plegar el inspector');
            if (await panel.isVisible()) await plegar.click();
          }
          const boton = p.locator('.kura-project-trigger').first();
          await boton.focus();
          await p.keyboard.press('Enter');
          await expect(p.getByTestId('panel-project-file')).toBeVisible();
          await p.keyboard.press('Escape');
          await expect.poll(() => p.evaluate(() => (window as any).__s.getState().projectPanelPin ?? null)).toBeNull();
          await expect(boton).toBeFocused();
          if (plegado && hay && !(await panel.isVisible())) await plegar.click().catch(() => undefined);
        });
      }
    }
    test('buscador de Escena: Esc con texto lo borra y conserva el foco; vacío no hace nada más', async () => {
      const p = c.page();
      await f.limpiar(p);
      await f.seleccionarTodo(p);
      const b = p.locator('.kura-scene-search-input').first();
      test.skip(!(await b.isVisible()), 'sin buscador en esta disposición');
      await b.focus();
      await p.keyboard.type('Kur');
      await p.keyboard.press('Escape');
      await expect(b).toHaveValue('');
      await expect(b).toBeFocused();
      const antes = await resumen(p);
      await p.keyboard.press('Escape');
      await expect(b).toBeFocused();
      expect(await resumen(p)).toBe(antes);
    });
    test('sin errores de consola', () => { expect(sinRuido28(c.errs())).toEqual([]); });
  });
}

for (const disposicion of ['clasico', 'foco'] as const) {
  test.describe(`${disposicion} 1024`, () => {
    test.use({ viewport: { width: 1024, height: 768 }, locale: 'es-CL' });

    for (const [grupo, filas, modal] of [['modales', MODALES, true], ['paneles de operación', OPERACIONES, false], ['paneles de acción', ACCIONES, false]] as const) {
      test.describe(grupo, () => {
        let page: Page;
        let errs: string[] = [];
        test.beforeAll(async ({ browser }) => {
          page = await (await browser.newContext({ locale: 'es-CL', viewport: { width: 1024, height: 768 } })).newPage();
          errs = await f.preparar(page, disposicion);
          page.setDefaultTimeout(15_000);
        });
        test.afterAll(async () => { await page.context().close(); });
        for (const s of filas) casosDe(() => page, s, modal);
        test(`${grupo}: sin errores de consola`, () => { expect(sinRuido28(errs)).toEqual([]); });
      });
    }
    reglasExtra(disposicion);
  });
}
