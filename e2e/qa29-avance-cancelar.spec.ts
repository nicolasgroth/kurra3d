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
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { abrir } from './qa25a-helpers';

const MODELO = 'G:/proyectos/kura3d/.eval-tmp/modelos/Spiral+Phoenix+12cm+STL.stl';
const EVID = 'G:/proyectos/kura3d/.eval-tmp/lote-j/qa';
const CERRAR_MAX_MS = 2000;
const RELOJ_MAX_MS = 1000;
const CUADRO = '.kura-op-progress';

const conVentana = (info: TestInfo) => info.project.use.headless === false;

/** Umbral de tiempo: se exige con ventana; sin ella se anota y no falla. */
function umbral(info: TestInfo, ok: boolean, detalle: string) {
  if (conVentana(info)) expect(ok, detalle).toBe(true);
  else if (!ok) info.annotations.push({ type: 'sin-ventana', description: `umbral no cumplido (no exigido sin ventana): ${detalle}` });
}

async function cargar(page: Page): Promise<{ id: string; errs: string[] }> {
  await page.setViewportSize({ width: 1280, height: 800 });
  // Sin selector de archivos del sistema: Guardar cae a la descarga del navegador (el selector nativo no se puede automatizar).
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  const errs = await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles(MODELO);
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

interface Op { nombre: string; familia: string; ejecutar: string; fondo?: boolean; avisa?: boolean }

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
  { nombre: 'Exportar', familia: 'archivo', ejecutar: "(s)=>s.exportModel({format:'stl',scope:'scene'})", fondo: true, avisa: true },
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
      const { id, errs } = await cargar(page);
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

      const t0 = Date.now();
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
      await page.keyboard.press('Escape');
      if (!(await cuadro.waitFor({ state: 'hidden', timeout: 1500 }).then(() => true, () => false))) {
        // El tooltip de ayuda del control con foco consume el primer Esc (WCAG 1.4.13): se anota como hallazgo.
        info.annotations.push({ type: 'hallazgo', description: `${op.nombre}/${via}: el primer Esc de la operación siguiente no canceló (lo consumió otro manejador; activo=${await tagActivo(page)})` });
        await page.keyboard.press('Escape');
      }
      await expect(cuadro).toBeHidden({ timeout: 15_000 });
      await esperarFin(page);
      expect(await foto(page)).toEqual(antes);
      expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
    });
  }
}

test('Importar: el cuadro sale con nombre y fase, Cancelar deja la escena igual y se puede importar de nuevo', async ({ page }, info) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const errs = await abrir(page);
  await page.evaluate(() => (window as any).__s.getState().executeCommand({ id: 'q', command: 'create_primitive', params: { type: 'box', size: [10, 10, 10], name: 'Base' } }));
  const antes = await foto(page);
  const importar = async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
    await (await chooser).setFiles(MODELO);
  };
  await importar();
  const visto = await esperarCuadro(page);
  test.skip(!visto, 'la importación terminó antes de mostrar el cuadro');
  const cuadro = page.locator(CUADRO);
  expect((await cuadro.innerText())).not.toMatch(/Procesando/i);
  await expect(cuadro.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  const t0 = Date.now();
  await page.keyboard.press('Escape');
  await expect(cuadro).toBeHidden({ timeout: 15_000 });
  umbral(info, Date.now() - t0 <= CERRAR_MAX_MS, `Importar: cerró en ${Date.now() - t0} ms`);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyProgress), { timeout: 15_000 }).toBeNull();
  await page.waitForTimeout(1500);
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
    await page.keyboard.press('Escape');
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
  await page.keyboard.press('Escape');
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
  await page.keyboard.press('Escape');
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
  await page.keyboard.press('Escape');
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
