/**
 * @file e2e/qa29-avance-cancelar.spec.ts
 * @description Lote J (avance y cancelar en toda operación larga) con un modelo real de ~253 mil triángulos: el cuadro común
 * de avance aparece con nombre (nunca «Procesando»), fase, tiempo y Cancelar; Cancelar con botón (llegando por Tab) y con Esc
 * lo cierra en 2 s, deja escena, selección e historial idénticos, devuelve el foco y la operación siguiente funciona; a 1024 px
 * en Clásico y en Foco no tapa controles ni se parte; el reloj de 100 ms no se atrasa más de 1 s. Los umbrales de tiempo solo
 * se exigen con ventana (`--headed`): sin ella el visor dibuja por software y los infla (se anota en el informe).
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189/ npx playwright test qa29-avance-cancelar --workers=1 --headed`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { abrir } from './qa25a-helpers';

const MODELO = 'G:/proyectos/kura3d/.eval-tmp/modelos/Spiral+Phoenix+12cm+STL.stl';
/** Para cancelar Importar y Exportar: con `MODELO` terminan antes de contestar «¿Cancelar?». Este tiene 1,2 millones de triángulos. */
const MODELO_PESADO = 'G:/proyectos/kura3d/.eval-tmp/modelos/obj_1_Saitama_75mm_base.stl';
const EVID = 'G:/proyectos/kura3d/.eval-tmp/lote-j/qa2';
const CERRAR_MAX_MS = 2000;
const RELOJ_MAX_MS = 1000;
const CUADRO = '.kura-op-progress';

const conVentana = (info: TestInfo) => info.project.use.headless === false;

/** Umbral de tiempo: se exige con ventana; sin ella se anota y no falla. */
function umbral(info: TestInfo, ok: boolean, detalle: string) {
  if (conVentana(info)) expect(ok, detalle).toBe(true);
  else if (!ok) info.annotations.push({ type: 'sin-ventana', description: `umbral no cumplido (no exigido sin ventana): ${detalle}` });
}

async function cargar(page: Page, modelo = MODELO): Promise<{ id: string; errs: string[] }> {
  await page.setViewportSize({ width: 1280, height: 800 });
  // Sin selector de archivos del sistema: Guardar cae a la descarga del navegador (el selector nativo no se puede automatizar).
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  const errs = await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles(modelo);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 120_000 }).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyProgress === null), { timeout: 60_000 }).toBe(true);
  const id = await page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
  await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i], past: [], future: [], toasts: [] }), id);
  return { id, errs };
}

const foto = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__s.getState();
    return {
      objetos: s.objects.map((o: any) => [o.id, o.mesh.indices.length / 3, o.mesh.positions.length]),
      sel: [...s.selectedIds],
      past: s.past.length,
      future: s.future.length,
    };
  });

const ultimoAviso = (page: Page) => page.evaluate(() => (window as any).__s.getState().toasts.at(-1)?.text ?? null);

/** Lanza una operación del store sin esperarla (queda en `window.__p`). `cuerpo` es el texto de una función (s, id) => promesa. */
const lanzar = (page: Page, id: string, cuerpo: string) =>
  page.evaluate(([c, i]) => {
    const w = window as any;
    // eslint-disable-next-line no-new-func
    const fn = new Function('s', 'id', `return (${c})(s, id)`);
    w.__p = Promise.resolve(fn(w.__s.getState(), i)).catch((e) => ({ error: String(e) }));
  }, [cuerpo, id] as const);

const esperarFin = (page: Page) => page.evaluate(() => (window as any).__p);

interface Op { nombre: string; familia: string; ejecutar: string; fondo?: boolean; avisa?: boolean; modelo?: string }

/** Una operación de cada familia del inventario. `fondo` = análisis que no bloquea (backgroundProgress). */
const OPS: Op[] = [
  { nombre: 'Reparar', familia: 'motor', ejecutar: '(s,id)=>s.repairObjectMesh(id)', avisa: true },
  { nombre: 'Ahuecar', familia: 'motor', ejecutar: '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})', avisa: true },
  { nombre: 'Corte por plano', familia: 'motor', ejecutar: "(s,id)=>s.planeCutObject(id,{axis:'x',offset:0,connectorType:'none'})", avisa: true },
  { nombre: 'Orientar (aplicar)', familia: 'motor', ejecutar: '(s,id)=>s.applyOrientQuaternion(id,[0,0,0.7071068,0.7071068],true)', avisa: true },
  { nombre: 'Suavizar', familia: 'motor', ejecutar: "async (s,id)=>{ const m = await import('/src/store/smoothParams.ts'); return s.applySmooth(id, m.SMOOTH_UI_DEFAULTS); }", avisa: true },
  { nombre: 'Comprobar encaje', familia: 'análisis', ejecutar: '(s,id)=>s.checkFit({ids:[id]})', fondo: true },
  { nombre: 'Orientar (análisis)', familia: 'análisis', ejecutar: '(s,id)=>s.analyzeOrient(id)', fondo: true },
  { nombre: 'Ajustar (análisis)', familia: 'análisis', ejecutar: '(s,id)=>s.analyzeFitToBed([id])', fondo: true },
  { nombre: 'Exportar', familia: 'archivo', ejecutar: "(s)=>s.exportModel({format:'stl',scope:'scene'})", fondo: true, avisa: true, modelo: MODELO_PESADO },
  { nombre: 'Guardar', familia: 'archivo', ejecutar: '(s)=>s.saveProject(true)', avisa: true },
];

const hayProgreso = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__s.getState();
    return Boolean(s.busyProgress ?? s.backgroundProgress);
  });

/** Espera el cuadro; devuelve false si la operación terminó antes de mostrarlo (demasiado rápida). */
async function esperarCuadro(page: Page): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < 25_000) {
    if (await page.locator(CUADRO).isVisible()) return true;
    if (!(await hayProgreso(page)) && Date.now() - t0 > 1500) return false;
    await page.waitForTimeout(50);
  }
  return false;
}

/** Instala un reloj de 100 ms y anota el atraso máximo. */
const instalarReloj = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    w.__reloj = { max: 0, ultimo: performance.now() };
    w.__relojId = setInterval(() => {
      const n = performance.now();
      w.__reloj.max = Math.max(w.__reloj.max, n - w.__reloj.ultimo - 100);
      w.__reloj.ultimo = n;
    }, 100);
  });
const leerReloj = (page: Page) => page.evaluate(() => { const w = window as any; clearInterval(w.__relojId); return w.__reloj.max as number; });

const tagActivo = (page: Page) => page.evaluate(() => document.activeElement?.tagName ?? 'NONE');

async function enfocarOrigen(page: Page): Promise<string> {
  // Un control estable de la barra superior: ahí debe volver el foco al cerrarse el cuadro.
  const handle = page.locator('.kura-topbar .kura-actions-trigger');
  await handle.focus();
  return page.evaluate(() => { const e = document.activeElement as HTMLElement; e.setAttribute('data-qa-origen', '1'); return e.className; });
}
const origenEnfocado = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute('data-qa-origen') === '1');

for (const op of OPS) {
  for (const via of ['botón (Tab)', 'Esc'] as const) {
    test(`${op.familia}: ${op.nombre} - cuadro completo y Cancelar con ${via}`, async ({ page }, info) => {
      test.setTimeout(240_000);
      test.skip(!existsSync(op.modelo ?? MODELO), `falta el modelo para ${op.nombre}`);
      const { id, errs } = await cargar(page, op.modelo);
      const antes = await foto(page);
      await enfocarOrigen(page);
      await instalarReloj(page);
      await lanzar(page, id, op.ejecutar);
      const visto = await esperarCuadro(page);
      if (!visto) {
        info.annotations.push({ type: 'no-observable', description: `${op.nombre} terminó antes de 0,4 s: no se vio el cuadro con este modelo` });
        await esperarFin(page);
        test.skip(true, `${op.nombre}: demasiado rápida para observar el cuadro`);
        return;
      }
      const cuadro = page.locator(CUADRO);
      // 1. nombre (nunca «Procesando»), fase, tiempo y Cancelar.
      const texto = (await cuadro.innerText()).replace(/\s+/g, ' ');
      expect(texto, 'nombre de la operación').not.toMatch(/Procesando/i);
      expect(texto).toMatch(/\d+[.,]\d\s*s/);
      await expect(cuadro.getByRole('button', { name: 'Cancelar' })).toBeVisible();
      await expect(cuadro).toHaveAttribute('role', 'status');
      await expect.poll(async () => (await cuadro.locator('.kura-op-progress-phase, .kura-op-progress-step').count()), { timeout: 8000, message: 'fase en palabras' }).toBeGreaterThan(0);
      const barra = cuadro.getByRole('progressbar');
      if (await barra.count()) {
        const v = Number(await barra.getAttribute('aria-valuenow'));
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
      const bloqueada = await page.evaluate(() => { const s = (window as any).__s.getState(); return Boolean((s.busyProgress ?? s.backgroundProgress)?.cancellable === false); });
      if (bloqueada) {
        info.annotations.push({ type: 'tramo-escritura', description: `${op.nombre}: Cancelar apagado visto en el cuadro` });
        await page.screenshot({ path: `${EVID}/${op.nombre.replace(/\W+/g, '-')}-escritura.png` });
        await esperarFin(page);
        return;
      }
      await page.screenshot({ path: `${EVID}/${op.nombre.replace(/\W+/g, '-')}-${via.startsWith('Esc') ? 'esc' : 'btn'}.png` });

      let t0 = Date.now();
      if (via === 'Esc') {
        await page.keyboard.press('Escape');
      } else {
        // 3. Se llega a Cancelar con Tab (máx. 120 pulsaciones) y se activa con Enter.
        let llegado = false;
        let pulsaciones = 0;
        let siguiente = true;
        for (; pulsaciones < 120 && !llegado && siguiente; pulsaciones++) {
          await page.keyboard.press('Tab');
          const e = await page.evaluate(() => ({ cancelar: Boolean(document.activeElement?.closest('.kura-op-progress-cancel')), cuadro: Boolean(document.querySelector('.kura-op-progress')) }));
          llegado = e.cancelar;
          siguiente = e.cuadro;
        }
        if (!llegado && !siguiente) {
          info.annotations.push({ type: 'no-observable', description: `${op.nombre}: terminó mientras se recorría con Tab (${pulsaciones} pulsaciones)` });
          await esperarFin(page);
          test.skip(true, `${op.nombre}: demasiado rápida para llegar con Tab`);
          return;
        }
        expect(llegado, 'Cancelar alcanzable con Tab').toBe(true);
        info.annotations.push({ type: 'tabs-hasta-cancelar', description: `${op.nombre}: ${pulsaciones}` });
        await page.keyboard.press('Enter');
      }
      // Con el ajuste por defecto (encendido) sale «¿Cancelar …?»: se confirma y desde ahí cuentan los 2 s.
      if (!(await confirmarSiHayPregunta(page))) {
        // La operación acabó con la pregunta abierta: la pregunta se cerró sola (es lo correcto); no hay corte que medir.
        info.annotations.push({ type: 'no-observable', description: `${op.nombre}/${via}: terminó sola mientras se preguntaba` });
        await esperarFin(page);
        test.skip(true, `${op.nombre}: terminó antes de poder confirmar`);
        return;
      }
      t0 = Date.now();
      await expect(cuadro).toBeHidden({ timeout: 15_000 });
      const cerro = Date.now() - t0;
      umbral(info, cerro <= CERRAR_MAX_MS, `${op.nombre}/${via}: cerró en ${cerro} ms (máx. ${CERRAR_MAX_MS})`);
      info.annotations.push({ type: 'cierre-ms', description: `${op.nombre}/${via}: ${cerro} ms` });
      await esperarFin(page);
      const atraso = await leerReloj(page);
      info.annotations.push({ type: 'atraso-reloj-ms', description: `${op.nombre}/${via}: ${Math.round(atraso)} ms` });
      umbral(info, atraso <= RELOJ_MAX_MS, `${op.nombre}: reloj de 100 ms atrasado ${Math.round(atraso)} ms (máx. ${RELOJ_MAX_MS})`);

      // 2. «Operación cancelada», escena/selección/historial idénticos, sin error.
      if (op.avisa) expect(await ultimoAviso(page), `avisos: ${JSON.stringify(await page.evaluate(() => (window as any).__s.getState().toasts.map((t: any) => t.text)))}`).toBe('Operación cancelada.');
      expect(await foto(page), 'escena, selección e historial').toEqual(antes);
      expect(await page.evaluate(() => (window as any).__s.getState().lastOperationError)).toBeNull();
      expect(await page.evaluate(() => { const s = (window as any).__s.getState(); return [s.busyOperation, s.busyProgress, s.backgroundProgress]; })).toEqual([null, null, null]);
      // 3. Foco: nunca BODY; con Esc no se movió, con el botón vuelve al control de origen.
      expect(await tagActivo(page)).not.toBe('BODY');
      if (via === 'botón (Tab)') expect(await origenEnfocado(page), 'el foco vuelve al control de origen').toBe(true);

      // La operación siguiente funciona (mismo comando otra vez, y se cancela de nuevo).
      await lanzar(page, id, op.ejecutar);
      expect(await esperarCuadro(page), 'la operación siguiente muestra su cuadro').toBe(true);
      await cancelarOperacion(page);
      if (!(await cuadro.waitFor({ state: 'hidden', timeout: 1500 }).then(() => true, () => false))) {
        // El tooltip de ayuda del control con foco consume el primer Esc (WCAG 1.4.13): se anota como hallazgo.
        info.annotations.push({ type: 'hallazgo', description: `${op.nombre}/${via}: el primer Esc de la operación siguiente no canceló (lo consumió otro manejador; activo=${await tagActivo(page)})` });
        await cancelarOperacion(page);
      }
      await expect(cuadro).toBeHidden({ timeout: 15_000 });
      await esperarFin(page);
      expect(await foto(page)).toEqual(antes);
      expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
    });
  }
}

test('Importar: el cuadro sale con nombre y fase, Cancelar deja la escena igual y se puede importar de nuevo', async ({ page }, info) => {
  test.skip(!existsSync(MODELO_PESADO), 'falta el modelo pesado: con el liviano la importación termina antes de poder cancelarla');
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const errs = await abrir(page);
  await page.evaluate(() => (window as any).__s.getState().executeCommand({ id: 'q', command: 'create_primitive', params: { type: 'box', size: [10, 10, 10], name: 'Base' } }));
  const antes = await foto(page);
  const importar = async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
    await (await chooser).setFiles(MODELO_PESADO);
  };
  await importar();
  const visto = await esperarCuadro(page);
  test.skip(!visto, 'la importación terminó antes de mostrar el cuadro');
  const cuadro = page.locator(CUADRO);
  expect((await cuadro.innerText())).not.toMatch(/Procesando/i);
  await expect(cuadro.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  await cancelarOperacion(page);
  const t0 = Date.now();
  await expect(cuadro).toBeHidden({ timeout: 15_000 });
  umbral(info, Date.now() - t0 <= CERRAR_MAX_MS, `Importar: cerró en ${Date.now() - t0} ms`);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyProgress), { timeout: 15_000 }).toBeNull();
  expect(await foto(page), 'escena tras cancelar la importación').toEqual(antes);
  // Importar de nuevo funciona hasta el final.
  await importar();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 120_000 }).toBeGreaterThan(1);
  expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
});

test('tramo de escritura: Exportar y Guardar muestran Cancelar apagado con su motivo (si es observable)', async ({ page }, info) => {
  test.setTimeout(240_000);
  const { id } = await cargar(page);
  await page.evaluate(() => {
    const w = window as any;
    w.__bloqueos = [];
    w.__s.subscribe((s: any) => {
      const p = s.busyProgress ?? s.backgroundProgress;
      if (p && p.cancellable === false) w.__bloqueos.push({ name: p.name, motivo: p.cancelBlocked ?? null, fase: p.phase ?? null });
    });
  });
  for (const op of OPS.filter((o) => o.nombre === 'Exportar' || o.nombre === 'Guardar')) {
    await page.evaluate(() => { (window as any).__bloqueos.length = 0; });
    await lanzar(page, id, op.ejecutar);
    await esperarFin(page);
    const b = await page.evaluate(() => (window as any).__bloqueos as Array<{ name: string; motivo: string | null }>);
    info.annotations.push({ type: 'tramo-escritura', description: `${op.nombre}: ${b.length ? JSON.stringify(b[0]) : 'no observable (terminó sin pasar por el tramo apagado en el store)'}` });
    if (b.length) expect(b[0].motivo, `${op.nombre}: motivo del botón apagado`).toBe('progress.blocked.write');
  }
});

for (const foco of [false, true]) {
  test(`1024 px en ${foco ? 'Foco' : 'Clásico'}: el cuadro no tapa controles ni se parte`, async ({ page }, info) => {
    test.setTimeout(240_000);
    const { id } = await cargar(page);
    await page.setViewportSize({ width: 1024, height: 768 });
    if (foco) await page.getByTestId('layout-switch').click();
    await expect(page.locator('.kura-app')).toHaveAttribute('data-foco', foco ? 'true' : /.*/, { timeout: 5000 }).catch(() => undefined);
    await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), id);
    await lanzar(page, id, '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})');
    expect(await esperarCuadro(page)).toBe(true);
    await expect.poll(() => page.locator(`${CUADRO} .kura-op-progress-phase`).count(), { timeout: 8000 }).toBeGreaterThan(0);
    const g = await page.evaluate((cuadroSel) => {
      const box = document.querySelector(cuadroSel) as HTMLElement;
      const r = box.getBoundingClientRect();
      const cortados: string[] = [];
      for (const el of Array.from(box.querySelectorAll('span'))) {
        const er = (el as HTMLElement).getBoundingClientRect();
        const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.3;
        if (er.height > lh * 1.6 && el.children.length === 0) cortados.push(`${el.className}: ${Math.round(er.height)}px (${el.textContent})`);
      }
      const tapados: string[] = [];
      for (const el of Array.from(document.querySelectorAll('button, [role="button"], input, select, a[href], [role="tab"], [role="menuitem"]'))) {
        if (box.contains(el)) continue;
        const e = el as HTMLElement;
        const er = e.getBoundingClientRect();
        if (er.width === 0 || er.height === 0 || getComputedStyle(e).visibility === 'hidden') continue;
        const w = Math.min(r.right, er.right) - Math.max(r.left, er.left);
        const h = Math.min(r.bottom, er.bottom) - Math.max(r.top, er.top);
        if (w > 1 && h > 1) tapados.push(`${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 30)} (${Math.round(w)}x${Math.round(h)})`);
      }
      return { rect: [r.left, r.top, r.width, r.height], cortados, tapados, vw: window.innerWidth };
    }, CUADRO);
    await page.screenshot({ path: `${EVID}/1024-${foco ? 'foco' : 'clasico'}.png` });
    info.annotations.push({ type: 'geometria', description: JSON.stringify(g) });
    expect(g.cortados, 'texto partido en varias líneas').toEqual([]);
    expect(g.rect[0]).toBeGreaterThanOrEqual(0);
    expect(g.rect[0] + g.rect[2]).toBeLessThanOrEqual(g.vw);
    expect(g.tapados, 'controles tapados por el cuadro').toEqual([]);
    await cancelarOperacion(page);
    await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
    await esperarFin(page);
  });
}

test('intentar romperlo: cancelar dos veces, cancelar y relanzar, cambiar de disposición con la operación en curso', async ({ page }) => {
  test.setTimeout(300_000);
  const { id, errs } = await cargar(page);
  const antes = await foto(page);
  const hueco = '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})';
  const cuadro = page.locator(CUADRO);

  // Doble cancelación seguida: la segunda no hace nada y no deja error.
  await lanzar(page, id, hueco);
  expect(await esperarCuadro(page)).toBe(true);
  const r = await page.evaluate(() => { const s = (window as any).__s.getState(); return [s.cancelBusyOperation(), s.cancelBusyOperation()]; });
  expect(r[0]).toBe(true);
  await esperarFin(page);
  expect(await foto(page)).toEqual(antes);
  expect(await page.evaluate(() => (window as any).__s.getState().lastOperationError)).toBeNull();
  expect(await page.evaluate(() => (window as any).__s.getState().toasts.filter((t: any) => /cancelada/i.test(t.text)).length)).toBeLessThanOrEqual(2);

  // Cancelar y relanzar enseguida (mismo turno).
  await page.evaluate(([c, i]) => {
    const w = window as any;
    const s = w.__s.getState();
    // eslint-disable-next-line no-new-func
    const fn = new Function('s', 'id', `return (${c})(s, id)`);
    w.__p = Promise.resolve(fn(s, i));
  }, [hueco, id] as const);
  expect(await esperarCuadro(page)).toBe(true);
  await page.evaluate(([c, i]) => {
    const w = window as any;
    const s = w.__s.getState();
    s.cancelBusyOperation();
    // eslint-disable-next-line no-new-func
    const fn = new Function('s', 'id', `return (${c})(s, id)`);
    w.__p2 = Promise.resolve(fn(w.__s.getState(), i));
  }, [hueco, id] as const);
  // Relanzar en el mismo turno que cancelar: se anota qué pasa (puede quedar descartado mientras la cancelación termina).
  const inmediato = await esperarCuadro(page);
  test.info().annotations.push({ type: 'relanzar-mismo-turno', description: inmediato ? 'el relanzado mostró su cuadro' : 'el relanzado en el mismo turno NO mostró cuadro (descartado)' });
  if (!inmediato) await page.evaluate(() => (window as any).__p2);
  // Relanzar tras una breve pausa (150 ms) sí debe funcionar.
  await page.waitForTimeout(150);
  await lanzar(page, id, hueco);
  expect(await esperarCuadro(page), 'relanzar 150 ms después de cancelar muestra su cuadro').toBe(true);
  expect(await page.evaluate(() => (window as any).__s.getState().busyOperation)).toBe('hollow');
  await cancelarOperacion(page);
  await expect(cuadro).toBeHidden({ timeout: 15_000 });
  await esperarFin(page);
  await page.evaluate(() => (window as any).__p2);
  expect(await foto(page)).toEqual(antes);

  // Cambiar de disposición con la operación en curso: el cuadro sigue y Cancelar funciona.
  await lanzar(page, id, hueco);
  expect(await esperarCuadro(page)).toBe(true);
  await page.getByTestId('layout-switch').click();
  await expect(cuadro).toBeVisible();
  await page.getByTestId('layout-switch').click();
  await expect(cuadro).toBeVisible();
  await cancelarOperacion(page);
  await expect(cuadro).toBeHidden({ timeout: 15_000 });
  await esperarFin(page);
  expect(await foto(page)).toEqual(antes);
  expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
});

test('intentar romperlo: Esc con un diálogo abierto cierra el diálogo y no cancela la operación', async ({ page }) => {
  test.setTimeout(240_000);
  const { id } = await cargar(page);
  await lanzar(page, id, '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})');
  expect(await esperarCuadro(page)).toBe(true);
  const ajustes = page.getByRole('button', { name: /Ajustes/i }).first();
  await ajustes.click();
  const dialogo = page.getByRole('dialog').first();
  await expect(dialogo).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden({ timeout: 3000 });
  // La operación sigue (no se canceló con el Esc del diálogo).
  expect(await page.evaluate(() => (window as any).__s.getState().busyOperation)).toBe('hollow');
  await expect(page.locator(CUADRO)).toBeVisible();
  await cancelarOperacion(page);
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  await esperarFin(page);
});

test('intentar romperlo: cancelar en cualquier instante deja la escena intacta o la operación completa, nunca a medias', async ({ page }) => {
  test.setTimeout(420_000);
  const { id } = await cargar(page);
  const antes = await foto(page);
  const resultados: string[] = [];
  for (const retardo of [0, 150, 450, 900, 1500, 2200]) {
    await page.evaluate(() => (window as any).__s.setState({ toasts: [] }));
    await lanzar(page, id, '(s,id)=>s.repairObjectMesh(id)');
    await page.waitForTimeout(retardo);
    await page.evaluate(() => (window as any).__s.getState().cancelBusyOperation());
    await esperarFin(page);
    const despues = await foto(page);
    const estado = await page.evaluate(() => { const s = (window as any).__s.getState(); return [s.busyOperation, s.busyProgress, s.lastOperationError]; });
    expect(estado, `reparar cancelado a los ${retardo} ms: estado ocupado`).toEqual([null, null, null]);
    const igual = JSON.stringify(despues) === JSON.stringify(antes);
    const completo = despues.past === antes.past + 1 && despues.future === 0;
    resultados.push(`${retardo} ms: ${igual ? 'cancelada' : completo ? 'completada' : 'INCONSISTENTE'}`);
    expect(igual || completo, `a los ${retardo} ms: ${JSON.stringify(despues)}`).toBe(true);
    // Vuelve al estado base para la siguiente vuelta.
    if (completo) { await page.evaluate(() => (window as any).__s.getState().undo()); }
    expect(await foto(page)).toEqual(antes);
  }
  test.info().annotations.push({ type: 'instantes', description: resultados.join('; ') });
});

test('una operación muy corta no hace parpadear el cuadro', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await abrir(page);
  await page.evaluate(() => (window as any).__s.getState().executeCommand({ id: 'c', command: 'create_primitive', params: { type: 'box', size: [10, 10, 10], name: 'Cubo' } }));
  const id = await page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
  // La primera tarea de una página nueva arranca el Worker del motor (~1,2 s con ventana): eso sí es una espera real y el
  // cuadro sale con razón. Se calienta antes de observar; lo que se mide es una operación corta con el motor ya despierto.
  await page.evaluate((i) => (window as any).__s.getState().analyzeFitToBed([i]), id);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().backgroundProgress === null)).toBe(true);
  await page.evaluate(() => {
    const w = window as any;
    w.__aparece = 0;
    new MutationObserver((ms) => {
      for (const m of ms) m.addedNodes.forEach((n) => { if ((n as HTMLElement).classList?.contains('kura-op-progress') || (n as HTMLElement).querySelector?.('.kura-op-progress')) w.__aparece++; w.__quien = w.__quien ?? (document.querySelector('.kura-op-progress') as HTMLElement | null)?.innerText; });
    }).observe(document.body, { childList: true, subtree: true });
  });
  for (const ejecutar of ['(s,id)=>s.analyzeFitToBed([id])', '(s,id)=>s.analyzeOrient(id)', '(s,id)=>s.repairObjectMesh(id)']) {
    await page.evaluate(() => { (window as any).__aparece = 0; });
    await lanzar(page, id, ejecutar);
    await esperarFin(page);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => (window as any).__aparece), `el cuadro apareció con ${ejecutar}: ${await page.evaluate(() => (window as any).__quien)}`).toBe(0);
  }
  expect(await page.evaluate(() => (window as any).__aparece), 'el cuadro apareció en operaciones de milisegundos').toBe(0);
});

// ---------------------------------------------------------------------------------------------------------------
// Ronda 2 del lote J (QA independiente): Exportar sin diálogo encima, comprobación de conectores en el Corte, foco de ida y
// vuelta, Esc con `input` no de escritura y Foco a 1024 px con una operación real y un panel activo.
// ---------------------------------------------------------------------------------------------------------------

/**
 * Único punto por donde los casos de la ronda 2 cancelan una operación (ratón sobre Cancelar, o Esc). Si Cancelar pasa a pedir
 * confirmación («Sí, cancelar» / «Seguir»), se adapta solo aquí.
 */
async function cancelarOperacion(page: Page, via: 'ratón' | 'Esc' | 'Tab+Enter' = 'Esc'): Promise<void> {
  if (via === 'ratón') await page.locator(CUADRO).getByRole('button', { name: 'Cancelar' }).click();
  else if (via === 'Tab+Enter') { await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); }
  else await escCancelar(page);
  await confirmarPregunta(page);
}

/**
 * Esc para cancelar. Si hay un tooltip de ayuda a la vista (el del botón que lanzó la operación, o el del control bajo el
 * puntero), el primer Esc lo cierra a él y no hace nada más (WCAG 1.4.13): entonces hace falta un segundo Esc.
 */
async function escCancelar(page: Page): Promise<void> {
  const tooltip = await page.locator('[role="tooltip"]').filter({ visible: true }).count();
  await page.keyboard.press('Escape');
  if (tooltip === 0) return;
  if (await page.locator(PREGUNTA).waitFor({ state: 'visible', timeout: 1000 }).then(() => true, () => false)) return;
  test.info().annotations.push({ type: 'tooltip-esc', description: 'el primer Esc cerró el tooltip de ayuda (WCAG 1.4.13); un segundo Esc pregunta' });
  await page.keyboard.press('Escape');
}

/** El diálogo propio «¿Cancelar …?» (está por encima de cualquier modal): su botón de confirmar. */
const PREGUNTA = 'dialog.kura-dialog-confirm[open]';

/**
 * Confirma «Sí, cancelar» (con el ajuste por defecto, encendido, Cancelar y Esc preguntan antes). Devuelve false si la
 * pregunta se cerró sola porque la operación terminó mientras tanto (una operación de ~1 s).
 */
async function confirmarSiHayPregunta(page: Page): Promise<boolean> {
  const pregunta = page.locator(PREGUNTA);
  if (!(await pregunta.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false))) return false;
  const confirmado = await pregunta.getByRole('button', { name: 'Sí, cancelar' }).click({ timeout: 2500 }).then(() => true, () => false);
  if (confirmado) await expect(pregunta).toBeHidden({ timeout: 5000 });
  return confirmado;
}

async function confirmarPregunta(page: Page): Promise<void> {
  expect(await confirmarSiHayPregunta(page), 'sale «¿Cancelar …?» y se confirma').toBe(true);
}

/** Apaga «Confirmar antes de cancelar una operación» antes de que cargue la app: Cancelar y Esc cortan directo. */
const apagarConfirmacion = (page: Page) => page.addInitScript(() => localStorage.setItem('kura3d-confirm-cancel-operation', 'off'));

/** Cuenta las descargas (cero cuando Exportar se cancela). */
function contarDescargas(page: Page): { n: () => number } {
  let n = 0;
  page.on('download', () => { n += 1; });
  return { n: () => n };
}

/** Abre Exportar desde el botón de la barra y confirma con el botón del diálogo (formato elegido). Devuelve el botón de la barra. */
async function exportarDesdeDialogo(page: Page, formato = 'STL') {
  const barra = page.locator('[data-kura-export-button]');
  await barra.click();
  const dialogo = page.getByRole('dialog').first();
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('radio', { name: new RegExp(`^${formato}`) }).check();
  await dialogo.getByRole('button', { name: /^Exportar\s/ }).click();
  return { barra, dialogo };
}

/**
 * Exportar a 3MF exporta la selección: con solo el modelo mediano seleccionado el Worker arma el archivo en ~0,7 s y termina
 * antes de que salga y se conteste la pregunta. Con `n` copias de malla propia (el 3MF no las comparte), todas
 * seleccionadas, el armado dura lo bastante (medido con ventana: 3 copias 2,7 s, 5 copias 3,8 s).
 */
async function multiplicar(page: Page, n = 6) {
  await page.evaluate((k) => {
    const s = (window as any).__s;
    const id = s.getState().objects[0].id;
    for (let i = 0; i < k; i++) s.getState().duplicateObjects([id]);
    const objects = s.getState().objects.map((o: any, i: number) => (i === 0 ? o : { ...o, mesh: { ...o.mesh, positions: o.mesh.positions.slice(), indices: o.mesh.indices.slice() } }));
    s.setState({ objects, selectedIds: objects.map((o: any) => o.id), past: [], future: [], toasts: [] });
  }, n);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(n + 1);
}

const avisos = (page: Page) => page.evaluate(() => (window as any).__s.getState().toasts.map((t: any) => t.text as string));

for (const via of ['ratón', 'Esc'] as const) {
  test(`R2 Exportar desde el diálogo: cancelar con ${via} no descarga nada, avisa y devuelve el foco al botón Exportar`, async ({ page }, info) => {
    test.setTimeout(240_000);
    const { errs } = await cargar(page);
    await multiplicar(page);
    const descargas = contarDescargas(page);
    const { barra, dialogo } = await exportarDesdeDialogo(page, '3MF');
    const visto = await esperarCuadro(page);
    // El diálogo modal ya no tapa el cuadro: tiene que estar cerrado cuando el cuadro se ve.
    if (visto) expect(await dialogo.isVisible(), 'el diálogo sigue abierto con el cuadro a la vista').toBe(false);
    if (!visto) {
      info.annotations.push({ type: 'no-observable', description: 'Exportar 3MF terminó antes de 0,4 s con este modelo' });
      test.skip(true, 'exportar demasiado rápido para observar el cuadro');
    }
    const cuadro = page.locator(CUADRO);
    // El foco pasó al contenedor del cuadro (o ya está dentro) y no cayó en BODY.
    expect(await tagActivo(page)).not.toBe('BODY');
    await cancelarOperacion(page, via);
    // La captura va después: con ventana tarda casi 1 s y la exportación podría terminar antes de contestar la pregunta.
    await page.screenshot({ path: `${EVID}/r2-exportar-cancelado-${via === 'Esc' ? 'esc' : 'raton'}.png` });
    await expect(cuadro).toBeHidden({ timeout: 15_000 });
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyProgress), { timeout: 15_000 }).toBeNull();
    await page.waitForTimeout(1200);
    expect(descargas.n(), 'descargas tras cancelar').toBe(0);
    expect(await avisos(page)).toContain('Operación cancelada.');
    expect(await tagActivo(page)).not.toBe('BODY');
    await expect(barra, 'el foco vuelve al botón Exportar de la barra').toBeFocused({ timeout: 3000 });
    expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
  });
}

test('R2 Exportar: Esc justo tras confirmar (el diálogo aún se cierra) corta la exportación y no descarga (ajuste apagado: corte directo)', async ({ page }, info) => {
  test.setTimeout(240_000);
  await apagarConfirmacion(page);
  await cargar(page);
  const descargas = contarDescargas(page);
  const barra = page.locator('[data-kura-export-button]');
  await barra.click();
  const dialogo = page.getByRole('dialog').first();
  await dialogo.getByRole('radio', { name: /^3MF/ }).check();
  const enviar = dialogo.getByRole('button', { name: /^Exportar\s/ });
  // Se confirma y se pulsa Esc en el mismo turno de eventos: el diálogo aún está en su animación de cierre.
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('dialog button')).find((x) => /^Exportar\s/.test(x.textContent?.trim() ?? '')) as HTMLElement;
    b.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  await expect(enviar).toBeHidden({ timeout: 10_000 });
  await expect.poll(() => page.evaluate(() => { const s = (window as any).__s.getState(); return [s.busyOperation, s.busyProgress]; }), { timeout: 30_000 }).toEqual([null, null]);
  await page.waitForTimeout(1200);
  const hay = (await avisos(page)).includes('Operación cancelada.');
  info.annotations.push({ type: 'esc-en-el-cierre', description: hay ? 'cancelada' : 'el Esc llegó antes de que la operación empezara: se descartó sin cancelar' });
  // Con Esc llegado antes de empezar la exportación puede salir la descarga (no hay nada que cancelar); si hubo aviso no debe haber descarga.
  if (hay) expect(descargas.n()).toBe(0);
  else test.info().annotations.push({ type: 'hallazgo', description: 'Esc en el mismo turno que confirmar no canceló y la exportación terminó (carrera: Esc llegó antes del busy)' });
});

test('R2 Exportar: doble Enter en «Exportar» y cancelar y relanzar enseguida no dejan dos operaciones ni estado colgado', async ({ page }, info) => {
  test.setTimeout(300_000);
  const { errs } = await cargar(page);
  await multiplicar(page);
  const t0 = Date.now();
  const eventos: string[] = [];
  const descargas = contarDescargas(page);
  page.on('download', () => eventos.push(`descarga a los ${Date.now() - t0} ms`));
  const barra = page.locator('[data-kura-export-button]');
  await barra.click();
  const dialogo = page.getByRole('dialog').first();
  await dialogo.getByRole('radio', { name: /^3MF/ }).check();
  const enviar = dialogo.getByRole('button', { name: /^Exportar\s/ });
  await enviar.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  eventos.push(`doble Enter a los ${Date.now() - t0} ms`);
  const visto = await esperarCuadro(page);
  test.skip(!visto, 'exportar demasiado rápido para observar el cuadro');
  // El segundo Enter cae en el botón Exportar de la barra (recibe el foco al cerrarse el diálogo): con la exportación en
  // curso avisa en vez de reabrir el diálogo encima del cuadro. Ningún diálogo debe quedar abierto.
  await expect(page.locator('dialog[open]')).toHaveCount(0, { timeout: 15_000 });
  await cancelarOperacion(page);
  eventos.push(`1.ª cancelación a los ${Date.now() - t0} ms`);
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  // Se espera a que la primera exportación quede del todo cerrada antes de relanzar (lo que haría una persona).
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyProgress), { timeout: 15_000 }).toBeNull();
  eventos.push(`descargas tras la 1.ª cancelación: ${descargas.n()}`);
  const trasPrimera = descargas.n();
  await exportarDesdeDialogo(page, '3MF');
  expect(await esperarCuadro(page), 'el segundo Exportar muestra su cuadro').toBe(true);
  await cancelarOperacion(page);
  eventos.push(`2.ª cancelación a los ${Date.now() - t0} ms`);
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  await page.waitForTimeout(2500);
  info.annotations.push({ type: 'cronología', description: eventos.join('; ') });
  expect(trasPrimera, `descargas tras la primera cancelación (${eventos.join('; ')})`).toBe(0);
  expect(descargas.n(), `descargas tras dos cancelaciones (${eventos.join('; ')})`).toBe(0);
  expect(await page.evaluate(() => { const s = (window as any).__s.getState(); return [s.busyOperation, s.busyProgress, s.backgroundProgress]; })).toEqual([null, null, null]);
  expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
});

test('R2 Exportar sin cancelar: termina, descarga una sola vez y el foco vuelve al botón Exportar', async ({ page }) => {
  test.setTimeout(240_000);
  await cargar(page);
  const descargas = contarDescargas(page);
  const { barra } = await exportarDesdeDialogo(page, 'STL');
  await expect.poll(() => descargas.n(), { timeout: 60_000 }).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyProgress), { timeout: 30_000 }).toBeNull();
  await page.waitForTimeout(1000);
  expect(descargas.n()).toBe(1);
  expect(await tagActivo(page)).not.toBe('BODY');
  await expect(barra).toBeFocused({ timeout: 3000 });
});

test('R2 Esc con el foco en un input de archivo (no de escritura) cancela; con foco en un campo de texto ajeno no', async ({ page }) => {
  test.setTimeout(240_000);
  const { id } = await cargar(page);
  await lanzar(page, id, '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})');
  expect(await esperarCuadro(page)).toBe(true);
  // Campo de texto ajeno al panel de la operación: Esc no cancela (revierte el valor del campo).
  await page.evaluate(() => {
    const i = document.createElement('input');
    i.type = 'text'; i.id = 'qa-texto'; i.setAttribute('aria-label', 'qa texto');
    document.body.appendChild(i); i.focus();
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).__s.getState().busyOperation), 'Esc en un campo de texto ajeno no debe cancelar').toBe('hollow');
  // Input de archivo: Esc sí cancela.
  await page.evaluate(() => {
    document.getElementById('qa-texto')?.remove();
    const f = document.createElement('input');
    f.type = 'file'; f.id = 'qa-archivo'; f.setAttribute('aria-label', 'qa archivo');
    document.body.appendChild(f); f.focus();
  });
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('qa-archivo');
  await cancelarOperacion(page);
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  await esperarFin(page);
  await page.evaluate(() => document.getElementById('qa-archivo')?.remove());
});

test('R2 foco: al aparecer el cuadro el foco pasa a él, un Tab llega a Cancelar, Enter en el contenedor no cancela y al cancelar vuelve al lanzador', async ({ page }) => {
  test.setTimeout(240_000);
  const { id } = await cargar(page);
  const origen = await enfocarOrigen(page);
  expect(origen).toBeTruthy();
  await lanzar(page, id, '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})');
  expect(await esperarCuadro(page)).toBe(true);
  // El foco está en el contenedor del cuadro.
  await expect.poll(() => page.evaluate(() => document.activeElement?.classList.contains('kura-op-progress') ?? false), { timeout: 3000, message: 'foco en el contenedor del cuadro' }).toBe(true);
  // Enter sobre el contenedor no cancela.
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).__s.getState().busyOperation), 'Enter en el contenedor no debe cancelar').toBe('hollow');
  // Un Tab llega a Cancelar.
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.kura-op-progress-cancel'))), 'un Tab desde el contenedor llega a Cancelar').toBe(true);
  await page.keyboard.press('Enter');
  expect(await confirmarSiHayPregunta(page), 'Cancelar pregunta y la operación sigue en curso').toBe(true);
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  await esperarFin(page);
  expect(await tagActivo(page)).not.toBe('BODY');
  await expect.poll(() => origenEnfocado(page), { message: 'el foco vuelve al lanzador' }).toBe(true);
});

test('R2 foco: no roba el foco si se escribe en un campo de texto ni en un análisis automático', async ({ page }) => {
  test.setTimeout(240_000);
  const { id } = await cargar(page);
  await page.evaluate(() => {
    const i = document.createElement('input');
    i.type = 'text'; i.id = 'qa-texto'; i.setAttribute('aria-label', 'qa texto');
    document.body.appendChild(i); i.focus();
  });
  await lanzar(page, id, '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})');
  expect(await esperarCuadro(page)).toBe(true);
  expect(await page.evaluate(() => document.activeElement?.id), 'el cuadro no debe robar el foco del campo de texto').toBe('qa-texto');
  await page.evaluate(() => (window as any).__s.getState().cancelBusyOperation());
  await esperarFin(page);
  await page.evaluate(() => document.getElementById('qa-texto')?.remove());
  // Análisis automático (segundo plano): el foco no se mueve.
  const o = await enfocarOrigen(page);
  expect(o).toBeTruthy();
  await lanzar(page, id, '(s,id)=>s.analyzeOrient(id)');
  if (await esperarCuadro(page)) expect(await origenEnfocado(page), 'un análisis automático no roba el foco').toBe(true);
  await esperarFin(page);
});

/** Abre el panel de Corte por plano con el modelo mediano, eligiendo un conector (para que se compruebe que caben). */
async function abrirCorte(page: Page) {
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  const eje = page.locator('#cut-axis');
  await expect(eje).toBeVisible();
  return eje;
}

test('R2 Corte: la comprobación de conectores sale en el cuadro con su fase y Cancelar activo; cancelar deja el panel usable', async ({ page }, info) => {
  test.setTimeout(300_000);
  await cargar(page);
  await page.evaluate(() => {
    const w = window as any;
    w.__fases = [];
    w.__s.subscribe((s: any) => {
      const p = s.busyProgress ?? s.backgroundProgress;
      if (p && p.name === 'connector_check') w.__fases.push({ fase: p.phase ?? null, cancelable: p.cancellable });
    });
  });
  await abrirCorte(page);
  await page.locator('#cut-conn').selectOption('dowel');
  await expect.poll(() => page.evaluate(() => (window as any).__fases.length), { timeout: 30_000, message: 'la comprobación pasa por el avance' }).toBeGreaterThan(0);
  const visto = await page.locator(CUADRO).filter({ hasText: /conectores caben/i }).waitFor({ timeout: 5_000 }).then(() => true, () => false);
  const fases = await page.evaluate(() => (window as any).__fases);
  info.annotations.push({ type: 'comprobacion', description: `cuadro visto=${visto}; store=${JSON.stringify(fases.slice(0, 3))}` });
  expect(fases.some((f: any) => f.fase === 'connectors:check'), 'la comprobación dice su fase').toBe(true);
  expect(fases.every((f: any) => f.cancelable), 'Cancelar activo durante toda la comprobación').toBe(true);
  // Corre en el Worker: según el equipo puede terminar antes de que el cuadro alcance a verse o a cancelarse.
  const pulsado = visto && (await page.locator(CUADRO).getByRole('button', { name: 'Cancelar' }).click({ timeout: 2_000 }).then(() => true, () => false));
  if (pulsado && (await confirmarSiHayPregunta(page))) {
    await expect(page.getByTestId('cut-check-cancelled')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ejecutar Corte' })).toBeEnabled();
    await page.getByTestId('cut-check-again').click();
  }
  await expect(page.getByRole('button', { name: 'Ejecutar Corte' })).toBeEnabled({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().backgroundProgress), { timeout: 60_000 }).toBeNull();
  await expect(page.getByTestId('cut-check-cancelled')).toHaveCount(0);
});

test('R2 Corte: cancelar el corte deja el panel de Corte abierto con sus valores', async ({ page }) => {
  test.setTimeout(300_000);
  await cargar(page);
  const eje = await abrirCorte(page);
  await eje.selectOption({ index: 1 });
  const valorEje = await eje.inputValue();
  const conector = page.locator('#cut-conn');
  await conector.selectOption({ index: 0 }); // sin conector: el corte no espera la comprobación
  await page.locator('#cut-keep').selectOption({ index: 0 });
  // Esperar a que ninguna comprobación quede en curso.
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().backgroundProgress), { timeout: 60_000 }).toBeNull();
  const ejecutar = page.getByRole('button', { name: 'Ejecutar Corte' });
  await ejecutar.click();
  const visto = await esperarCuadro(page);
  test.skip(!visto, 'el corte terminó antes de mostrar el cuadro');
  // El corte del modelo mediano dura ~2,3 s: se cancela enseguida y la captura va después (con ventana tarda casi 1 s).
  await cancelarOperacion(page);
  await page.screenshot({ path: `${EVID}/r2-corte-cancelado.png` });
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  await expect(eje, 'el panel de Corte sigue abierto').toBeVisible();
  expect(await eje.inputValue()).toBe(valorEje);
  await expect(page.getByRole('button', { name: 'Ejecutar Corte' })).toBeVisible();
  expect(await tagActivo(page)).not.toBe('BODY');
  expect(await avisos(page)).toContain('Operación cancelada.');
});

test('R2 Corte: cerrar el panel o cambiar de pieza con la comprobación en curso no deja el cuadro colgado ni errores', async ({ page }) => {
  test.setTimeout(300_000);
  const { errs } = await cargar(page);
  await page.evaluate(() => (window as any).__s.getState().executeCommand({ id: 'q', command: 'create_primitive', params: { type: 'box', size: [10, 10, 10], name: 'Otra', position: [80, 0, 0] } }));
  await abrirCorte(page);
  const conector = page.locator('#cut-conn');
  await conector.selectOption({ index: Math.min(1, (await conector.locator('option').count()) - 1) });
  await page.waitForTimeout(400);
  // Cambiar de pieza durante la comprobación.
  await page.evaluate(() => { const s = (window as any).__s; const o = s.getState().objects.find((x: any) => x.name === 'Otra'); if (o) s.setState({ selectedIds: [o.id] }); });
  await page.waitForTimeout(200);
  // Con el botón: Esc, mientras se comprueba, cancela la comprobación antes que cerrar el panel.
  await page.locator('.kura-op-panel').getByRole('button', { name: /Volver/ }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().backgroundProgress), { timeout: 90_000, message: 'el avance de la comprobación se cierra' }).toBeNull();
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 10_000 });
  expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
});

test('R2 Foco a 1024 px: Ahuecar desde su panel con el modelo mediano, cuadro completo sin tapar los botones del panel y Cancelar', async ({ page }, info) => {
  test.setTimeout(300_000);
  const { id } = await cargar(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.getByTestId('layout-switch').click();
  await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), id);
  const abrir = page.getByRole('button', { name: /Ahuecar…?/ }).first();
  if (await abrir.isVisible().catch(() => false)) await abrir.click();
  const aplicar = page.getByRole('button', { name: /^(Ahuecar|Aplicar)/ }).last();
  const hayPanel = await aplicar.isVisible().catch(() => false);
  if (hayPanel) await aplicar.click();
  else await lanzar(page, id, '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})');
  info.annotations.push({ type: 'lanzamiento', description: hayPanel ? 'desde el botón del panel' : 'por el store (no se halló el botón del panel en Foco)' });
  expect(await esperarCuadro(page)).toBe(true);
  await expect.poll(() => page.locator(`${CUADRO} .kura-op-progress-phase`).count(), { timeout: 8000 }).toBeGreaterThan(0);
  const g = await page.evaluate((sel) => {
    const box = document.querySelector(sel) as HTMLElement;
    const r = box.getBoundingClientRect();
    const tapados: string[] = [];
    for (const el of Array.from(document.querySelectorAll('button, input, select, [role="tab"]'))) {
      if (box.contains(el)) continue;
      const e = el as HTMLElement;
      const er = e.getBoundingClientRect();
      if (er.width === 0 || er.height === 0 || getComputedStyle(e).visibility === 'hidden') continue;
      const w = Math.min(r.right, er.right) - Math.max(r.left, er.left);
      const h = Math.min(r.bottom, er.bottom) - Math.max(r.top, er.top);
      if (w > 1 && h > 1) tapados.push(`${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 30)}`);
    }
    const spans = Array.from(box.querySelectorAll('span')).filter((s) => s.children.length === 0 && (s as HTMLElement).getBoundingClientRect().height > (parseFloat(getComputedStyle(s).fontSize) * 1.3 * 1.6));
    return { rect: [r.left, r.top, r.width, r.height], tapados, partidos: spans.map((s) => s.textContent), vw: window.innerWidth, vh: window.innerHeight };
  }, CUADRO);
  await page.screenshot({ path: `${EVID}/r2-foco-1024-panel.png` });
  info.annotations.push({ type: 'geometria', description: JSON.stringify(g) });
  expect(g.partidos, 'texto partido').toEqual([]);
  expect(g.rect[0] + g.rect[2]).toBeLessThanOrEqual(g.vw);
  expect(g.rect[1] + g.rect[3]).toBeLessThanOrEqual(g.vh);
  expect(g.tapados, 'botones tapados por el cuadro').toEqual([]);
  await cancelarOperacion(page);
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  await esperarFin(page).catch(() => undefined);
  expect(await tagActivo(page)).not.toBe('BODY');
});

// ---------------------------------------------------------------------------------------------------------------
// Lote J, ronda 3: Cancelar pregunta antes de cortar («¿Cancelar <operación>?»), con un ajuste en Ajustes para apagarlo.
// ---------------------------------------------------------------------------------------------------------------
const HUECO = '(s,id)=>s.hollowObject(id,{enabled:true,wallThickness:2})';
const operacionActual = (page: Page) => page.evaluate(() => (window as any).__s.getState().busyOperation as string | null);

/** Lanza Ahuecar, espera su cuadro y abre la pregunta con Esc o con el botón. */
async function abrirPregunta(page: Page, id: string, via: 'Esc' | 'ratón'): Promise<void> {
  await lanzar(page, id, HUECO);
  expect(await esperarCuadro(page), 'el cuadro aparece').toBe(true);
  if (via === 'ratón') await page.locator(CUADRO).getByRole('button', { name: 'Cancelar' }).click();
  else await page.keyboard.press('Escape');
  await expect(page.locator(PREGUNTA)).toBeVisible({ timeout: 5000 });
}

for (const via of ['Esc', 'ratón'] as const) {
  test(`pregunta (${via}): sale «¿Cancelar Ahuecar?», «Seguir» tiene el foco y la operación sigue corriendo y termina bien`, async ({ page }) => {
    test.setTimeout(240_000);
    const { id, errs } = await cargar(page);
    await abrirPregunta(page, id, via);
    const pregunta = page.locator(PREGUNTA);
    await expect(pregunta).toContainText('¿Cancelar Ahuecar?');
    await expect(pregunta.getByRole('button', { name: 'Seguir' })).toBeFocused();
    await expect(pregunta.getByRole('button', { name: 'Sí, cancelar' })).toBeVisible();
    // Mientras se pregunta la operación sigue corriendo.
    expect(await operacionActual(page)).toBe('hollow');
    // Enter en la pregunta es «Seguir» (tiene el foco), no cancela.
    await page.keyboard.press('Enter');
    await expect(pregunta).toBeHidden({ timeout: 5000 });
    expect(await operacionActual(page), 'la operación sigue tras «Seguir»').toBe('hollow');
    // Un Enter repetido (el foco vuelve a Cancelar con el ratón) solo vuelve a preguntar: nunca cancela por accidente.
    if (via === 'ratón') {
      await page.keyboard.press('Enter');
      await expect(pregunta).toBeVisible({ timeout: 5000 });
      await page.keyboard.press('Enter');
      await expect(pregunta).toBeHidden({ timeout: 5000 });
      expect(await operacionActual(page), 'Enter repetido no cancela').toBe('hollow');
    }
    await expect(page.locator(CUADRO)).toBeVisible();
    expect(await ultimoAviso(page)).not.toBe('Operación cancelada.');
    // El foco volvió a un control vivo (el cuadro o su Cancelar), nunca al cuerpo.
    expect(await tagActivo(page)).not.toBe('BODY');
    await page.evaluate(() => (window as any).__s.getState().cancelBusyOperation());
    await esperarFin(page);
    expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
  });
}

test('pregunta: Esc dentro de la pregunta equivale a «Seguir»; un segundo Esc o clic en Cancelar no abre otra; confirmar corta en 2 s', async ({ page }, info) => {
  test.setTimeout(240_000);
  const { id } = await cargar(page);
  const antes = await foto(page);
  await abrirPregunta(page, id, 'Esc');
  await page.keyboard.press('Escape');
  await expect(page.locator(PREGUNTA)).toBeHidden({ timeout: 5000 });
  expect(await operacionActual(page), 'Esc en la pregunta no cancela').toBe('hollow');
  // Se vuelve a preguntar y se confirma; un Esc extra no abre una segunda pregunta.
  await page.keyboard.press('Escape');
  await expect(page.locator(PREGUNTA)).toBeVisible({ timeout: 5000 });
  expect(await page.locator(PREGUNTA).count()).toBe(1);
  await page.getByRole('button', { name: 'Sí, cancelar' }).click();
  const t0 = Date.now();
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  umbral(info, Date.now() - t0 <= CERRAR_MAX_MS, `cerró en ${Date.now() - t0} ms tras confirmar`);
  await esperarFin(page);
  expect(await ultimoAviso(page)).toBe('Operación cancelada.');
  expect(await foto(page)).toEqual(antes);
});

test('pregunta: si la operación termina sola con la pregunta abierta, la pregunta se cierra sin «Operación cancelada»', async ({ page }) => {
  test.setTimeout(240_000);
  const { id } = await cargar(page);
  // Una operación que termina pronto: se pide con el cubo pequeño agregado (Reparar tarda solo el cálculo), forzando el cuadro.
  await lanzar(page, id, '(s,id)=>s.repairObjectMesh(id)');
  expect(await esperarCuadro(page)).toBe(true);
  await page.keyboard.press('Escape');
  const pregunta = page.locator(PREGUNTA);
  await expect(pregunta).toBeVisible({ timeout: 5000 });
  // Se espera sin responder hasta que la operación acabe sola.
  await expect.poll(() => operacionActual(page), { timeout: 120_000 }).toBeNull();
  await expect(pregunta).toBeHidden({ timeout: 5000 });
  await esperarFin(page);
  expect(await avisos(page)).not.toContain('Operación cancelada.');
  expect(await tagActivo(page)).not.toBe('BODY');
});

test('ajuste apagado en Ajustes: Cancelar y Esc cortan directo, sin pregunta', async ({ page }) => {
  test.setTimeout(240_000);
  const { id, errs } = await cargar(page);
  // El ajuste se apaga desde la interfaz (Ajustes › Proyecto) y se conserva.
  await page.getByRole('button', { name: /Ajustes/i }).first().click();
  const ajustes = page.getByRole('dialog').first();
  await expect(ajustes).toBeVisible();
  await ajustes.getByRole('tab', { name: /Proyecto/i }).click();
  const casilla = ajustes.getByRole('checkbox', { name: 'Confirmar antes de cancelar una operación' });
  await expect(casilla).toBeChecked();
  await casilla.uncheck();
  await page.keyboard.press('Escape');
  await expect(ajustes).toBeHidden({ timeout: 3000 });
  expect(await page.evaluate(() => localStorage.getItem('kura3d-confirm-cancel-operation'))).toBe('off');
  for (const via of ['Esc', 'ratón'] as const) {
    await lanzar(page, id, HUECO);
    expect(await esperarCuadro(page)).toBe(true);
    if (via === 'ratón') await page.locator(CUADRO).getByRole('button', { name: 'Cancelar' }).click();
    else await page.keyboard.press('Escape');
    await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
    expect(await page.locator(PREGUNTA).count(), 'no hay pregunta con el ajuste apagado').toBe(0);
    await esperarFin(page);
    expect(await ultimoAviso(page)).toBe('Operación cancelada.');
  }
  expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
});

test('pregunta: Exportar con doble Enter y confirmar la cancelación no descarga nada (la 2.ª pulsación no encola otra)', async ({ page }) => {
  test.setTimeout(300_000);
  await cargar(page);
  await multiplicar(page);
  const descargas = contarDescargas(page);
  await page.locator('[data-kura-export-button]').click();
  const dialogo = page.getByRole('dialog').first();
  await dialogo.getByRole('radio', { name: /^3MF/ }).check();
  await dialogo.getByRole('button', { name: /^Exportar\s/ }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const visto = await esperarCuadro(page);
  test.skip(!visto, 'exportar demasiado rápido para observar el cuadro');
  // El segundo Enter cae en el botón Exportar de la barra (recibe el foco al cerrarse el diálogo): con la exportación en
  // curso avisa en vez de reabrir el diálogo encima del cuadro. Ningún diálogo debe quedar abierto.
  await expect(page.locator('dialog[open]')).toHaveCount(0, { timeout: 15_000 });
  await cancelarOperacion(page);
  await expect(page.locator(CUADRO)).toBeHidden({ timeout: 15_000 });
  await page.waitForTimeout(3000);
  expect(descargas.n(), 'descargas tras cancelar').toBe(0);
  expect(await page.evaluate(() => { const s = (window as any).__s.getState(); return [s.busyOperation, s.busyProgress, s.backgroundProgress]; })).toEqual([null, null, null]);
});

// ---------------------------------------------------------------------------------------------------------------
// Lote J, ronda 3 (pedidos de los evaluadores): foco tras Ahuecar desde su panel, con y sin cuadro de avance.
// ---------------------------------------------------------------------------------------------------------------
for (const modelo of ['cubo', 'mediano'] as const) {
  test(`R3 Ahuecar desde el panel (${modelo}): al terminar el foco vuelve a «Ahuecar», nunca a «Volver» ni a BODY`, async ({ page }) => {
    test.setTimeout(300_000);
    if (modelo === 'mediano') await cargar(page);
    else {
      await page.setViewportSize({ width: 1280, height: 800 });
      await abrir(page);
      await page.evaluate(() => (window as any).__s.getState().executeCommand({ id: 'c', command: 'create_primitive', params: { type: 'box', size: [20, 20, 20], name: 'Cubo' } }));
      await page.evaluate(() => { const s = (window as any).__s; s.setState({ selectedIds: [s.getState().objects[0].id] }); });
    }
    const insp = page.getByRole('complementary', { name: 'Inspector' });
    const abrirPanel = insp.getByRole('button', { name: 'Ahuecar…' });
    if (await abrirPanel.isVisible().catch(() => false)) await abrirPanel.click();
    const aplicar = insp.getByRole('button', { name: 'Ahuecar', exact: true });
    await aplicar.scrollIntoViewIfNeeded();
    await aplicar.click();
    await expect.poll(() => operacionActual(page), { timeout: 240_000 }).toBeNull();
    await expect(aplicar, 'el foco vuelve a «Ahuecar»').toBeFocused({ timeout: 3000 });
    expect(await tagActivo(page)).not.toBe('BODY');
  });
}
