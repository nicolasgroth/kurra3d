/**
 * @file e2e/qa35-detalles-chicos.spec.ts
 * @description Recorrido del lote U: la tecla C abre Cortar igual que su botón; al borrar la pieza que se miraba por dentro la
 * vista se cierra y la cámara vuelve; los máximos del Corte siguen a las medidas escritas; «Invertir» queda apagado con un PNG
 * transparente; un doble clic no cierra el cuadro que abrió; Suavizar no pregunta si no hay nada que suavizar; arrastrar con el
 * botón derecho no abre el menú; y dividir hace una sola pregunta, o ninguna si la pieza ya cabe.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189/ npx playwright test qa35-detalles-chicos --workers=1 --headed --trace=off`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { aPixel } from './qa12-helpers';
import { abrir as abrirSinPreguntas, cmd, libre, seleccionar } from './qa25a-helpers';
import { pngRgba } from './qa26-helpers';
import { camaraQuieta, exponerR3f } from './ux7-helpers';
import { munecoStl } from './zonasMunecoStl';

const EVID = 'G:/proyectos/kura3d/.eval-tmp/lote-u';

test.use({ viewport: { width: 1280, height: 800 } });

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const caja = (page: Page, name: string, x = 0, size = 30) =>
  cmd(page, 'create_primitive', { type: 'box', width: size, height: size, depth: size, name, position: [x, 0, 0] });
const confirmacion = (page: Page) => page.locator('.kura-dialog-confirm[open]');
const inspector = (page: Page) => page.locator('#kura-inspector-panel');

/** Abre la app como la ve una persona: con la pregunta por los parámetros encendida. */
async function abrir(page: Page): Promise<string[]> {
  const errs = await abrirSinPreguntas(page);
  await page.evaluate(() => (window as any).__s.setState({ askBeforeParamsLoss: true }));
  return errs;
}

/** Cuenta las preguntas de confirmación que aparecen desde ahora, aunque se cierren enseguida. */
async function contarPreguntas(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const w = window as any;
    w.__preguntas = 0;
    // El cuadro de confirmación siempre está montado: se cuenta cada vez que pasa a estar abierto.
    let abiertas = 0;
    const mirar = () => {
      const ahora = document.querySelectorAll('.kura-dialog-confirm[open], [data-testid="zones-open-pieces"]').length;
      if (ahora > abiertas) w.__preguntas += ahora - abiertas;
      abiertas = ahora;
    };
    new MutationObserver(mirar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  });
  return () => page.evaluate(() => (window as any).__preguntas as number);
}

test('1.1: la tecla C deja la misma herramienta y el mismo consejo que el botón Cortar', async ({ page }) => {
  const errs = await abrir(page);
  await seleccionar(page, [(await caja(page, 'Caja')).id]);
  const herramienta = () => S(page, (s) => ({ tool: s.activeTool, action: s.activeAction, dialog: s.activeDialog }));
  const consejo = () => page.locator('.kura-viewport-wrap').innerText();
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  await expect(page.locator('#cut-count-max')).toBeVisible({ timeout: 30_000 });
  const conBoton = { ...(await herramienta()), consejo: await consejo() };
  expect(conBoton.tool).toBe('cut');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cut-axis')).toHaveCount(0);
  await page.locator('.kura-viewport-wrap canvas').first().focus().catch(() => undefined);
  await page.keyboard.press('c');
  await expect(page.locator('#cut-count-max')).toBeVisible({ timeout: 30_000 });
  expect({ ...(await herramienta()), consejo: await consejo() }).toEqual(conBoton);
  await page.screenshot({ path: `${EVID}/1-tecla-c.png` });
  expect(errs).toEqual([]);
});

test('2.1: con varias piezas, borrar la que se miraba por dentro cierra la vista y la cámara vuelve; deshacer no deja nada raro', async ({ page }) => {
  const errs = await abrir(page);
  await exponerR3f(page);
  const camara = () => page.evaluate(() => (window as any).__r3f.getState().camera.position.toArray() as number[]);
  const lejos = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  await caja(page, 'Otra', 70);
  const pieza = await caja(page, 'Mirada', -20);
  await seleccionar(page, [pieza.id]);
  await camaraQuieta(page);
  const antes = await camara();
  await page.evaluate((id) => void (window as any).__s.getState().hollowObject(id, { enabled: true, wallThickness: 2, drainHole: false }), pieza.id);
  // La caja es paramétrica: ahuecarla pregunta una vez.
  await confirmacion(page).getByRole('button', { name: 'Ahuecar igual', exact: true }).click();
  await libre(page);
  await expect.poll(() => S(page, (s) => Boolean(s.temporarySectionView))).toBe(true);
  await page.waitForTimeout(400);
  await camaraQuieta(page);
  expect(lejos(await camara(), antes), 'la vista por dentro encuadra la pieza').toBeGreaterThan(1);

  await seleccionar(page, [pieza.id]);
  await page.keyboard.press('Delete');
  await expect.poll(() => S(page, (s) => s.objects.map((o: any) => o.name))).toEqual(['Otra']);
  await expect(page.getByTestId('section-view-panel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salir de la sección' })).toHaveCount(0);
  expect(await S(page, (s) => s.sectionPlane.enabled)).toBe(false);
  await page.waitForTimeout(400);
  await camaraQuieta(page);
  expect(lejos(await camara(), antes), 'la cámara vuelve a donde estaba').toBeLessThan(0.5);
  await page.screenshot({ path: `${EVID}/2-borrada.png` });

  await page.keyboard.press('Control+z');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  expect(await S(page, (s) => ({ corte: s.sectionPlane.enabled, vista: Boolean(s.temporarySectionView) }))).toEqual({ corte: false, vista: false });
  await expect(page.getByTestId('section-view-panel')).toHaveCount(0);
  await page.screenshot({ path: `${EVID}/2-deshecha.png` });
  expect(errs).toEqual([]);
});

test('3.1: los máximos del Corte siguen a las medidas escritas y pasar de uno lo dice con ese mismo número', async ({ page }) => {
  const errs = await abrir(page);
  await seleccionar(page, [(await caja(page, 'Caja', 0, 40)).id]);
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  const ejecutar = page.getByRole('button', { name: 'Ejecutar Corte' });
  const maximo = async (campo: 'size' | 'depth' | 'count') =>
    parseFloat((await page.locator(`#cut-${campo}-max`).innerText()).replace(/^.*: Ø?/, '').replace(',', '.'));
  const escribir = async (campo: 'size' | 'depth' | 'count', valor: number) => {
    await page.locator(`#cut-${campo}`).fill(String(valor).replace('.', ','));
    await page.keyboard.press('Tab');
  };
  await expect(ejecutar).toBeEnabled({ timeout: 30_000 });
  const cantidadConChicos = await maximo('count');
  await escribir('size', 12);
  await expect(ejecutar).toBeEnabled({ timeout: 30_000 });
  const cantidadConGrandes = await maximo('count');
  expect(cantidadConGrandes, 'con conectores más grandes caben menos').toBeLessThan(cantidadConChicos);
  await page.screenshot({ path: `${EVID}/3-maximos.png` });

  // El máximo entra; un paso más, no, y el motivo nombra ese mismo máximo.
  const tope = await maximo('size');
  await escribir('size', tope);
  await expect(ejecutar).toBeEnabled({ timeout: 30_000 });
  expect(await maximo('size')).toBe(tope);
  await escribir('size', Math.round((tope + 0.1) * 10) / 10);
  await expect(page.getByTestId('cut-check-reason')).toContainText(`Ø${String(tope).replace('.', ',')}`, { timeout: 30_000 });
  await expect(ejecutar).toBeDisabled();
  await page.screenshot({ path: `${EVID}/3-pasado.png` });
  expect(errs).toEqual([]);
});

test('4.1: «Invertir» queda apagado y dice por qué con un PNG transparente; con uno opaco funciona', async ({ page }) => {
  const errs = await abrir(page);
  await page.evaluate(() => (window as any).__s.getState().setActiveDialog('image'));
  const cuadro = page.getByRole('dialog');
  const elegir = async (name: string, buffer: Buffer) => {
    const chooser = page.waitForEvent('filechooser');
    await cuadro.getByRole('button', { name: /Elegir imagen/ }).click();
    await (await chooser).setFiles({ name, mimeType: 'image/png', buffer });
  };
  const invertir = cuadro.getByRole('checkbox', { name: /litofanía/i });
  await elegir('transparente.png', pngRgba(48, 48, (x, y) => [20, 20, 20, Math.hypot(x - 24, y - 24) < 16 ? 255 : 0]));
  // En litofanía el relieve sale del brillo de la imagen: ahí sí cambia algo.
  await expect(invertir).toBeEnabled();
  await cuadro.locator('#img-shape-mode').selectOption('silhouette');
  await expect(invertir).toBeDisabled();
  await expect(cuadro.locator('#img-invert-reason')).toBeVisible();
  await expect(invertir).toHaveAccessibleDescription(/fondo transparente/);
  await cuadro.locator('#img-invert-reason').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${EVID}/4-invertir.png` });
  await elegir('opaca.png', pngRgba(48, 48, (x, y) => (Math.hypot(x - 24, y - 24) < 16 ? [20, 20, 20, 255] : [250, 250, 250, 255])));
  await expect(invertir).toBeEnabled();
  await expect(cuadro.locator('#img-invert-reason')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('5.1: un doble clic en un botón que abre un cuadro lo deja abierto', async ({ page }) => {
  const errs = await abrir(page);
  await seleccionar(page, [(await caja(page, 'Caja')).id]);
  const ahuecar = inspector(page).getByRole('button', { name: 'Ahuecar…' });
  const aplicar = inspector(page).getByRole('button', { name: /^Ahuecar$/ });
  await ahuecar.dblclick();
  await expect(aplicar).toBeVisible();
  await page.waitForTimeout(700);
  await expect(aplicar, 'sigue abierto').toBeVisible();
  await page.screenshot({ path: `${EVID}/5-doble-clic.png` });
  await page.getByRole('button', { name: 'Volver', exact: true }).click();
  await expect(aplicar).toHaveCount(0);

  // Los de la barra pasan por el mismo lugar.
  const cortar = page.getByRole('button', { name: 'Corte por plano + uniones' }).first();
  await cortar.dblclick();
  await page.waitForTimeout(700);
  await expect(page.locator('#cut-axis')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#cut-axis')).toHaveCount(0);
  await (await itemAccion(page, 'Suavizar…')).dblclick();
  await page.waitForTimeout(700);
  await expect(page.getByRole('heading', { name: 'Suavizar malla' })).toBeVisible();
  await page.getByRole('button', { name: 'Volver', exact: true }).click();

  // Los diálogos nativos se cierran con un clic afuera, y ahí cae el segundo clic.
  const dialogo = page.locator('dialog[open]');
  for (const nombre of [/^Ajustes/, /^Exportar$/]) {
    await page.locator('.kura-topbar').getByRole('button', { name: nombre }).first().dblclick();
    await page.waitForTimeout(700);
    await expect(dialogo, `${nombre} sigue abierto`).toHaveCount(1);
    // Pasado el doble clic, un clic afuera lo cierra como siempre.
    await page.mouse.click(4, 400);
    await expect(dialogo, `${nombre} se cierra con un clic afuera`).toHaveCount(0);
  }
  expect(errs).toEqual([]);
});

test('6.1: Suavizar un cubo dice que no hay nada que suavizar, sin preguntar', async ({ page }) => {
  const errs = await abrir(page);
  await seleccionar(page, [(await caja(page, 'Caja')).id]);
  await (await itemAccion(page, 'Suavizar…')).click();
  const preguntas = await contarPreguntas(page);
  const pasos = await S(page, (s) => s.past.length);
  await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await expect(page.getByText(/No hay vértices que suavizar/).first()).toBeVisible({ timeout: 30_000 });
  await libre(page);
  expect(await preguntas()).toBe(0);
  expect(await S(page, (s) => s.past.length)).toBe(pasos);
  await page.screenshot({ path: `${EVID}/6-suavizar.png` });
  expect(errs).toEqual([]);
});

test('7.1: arrastrar con el botón derecho no abre el menú; un clic derecho quieto sí, en la pieza y en el vacío, y Mayús+F10 también', async ({ page }) => {
  const errs = await abrir(page);
  await exponerR3f(page);
  await seleccionar(page, [(await caja(page, 'Caja')).id]);
  await camaraQuieta(page);
  const lienzo = (await page.locator('.kura-viewport-wrap canvas').first().boundingBox())!;
  const menu = page.getByRole('menu');
  const lugares = { pieza: await aPixel(page, [0, 15, 0]), vacio: { x: lienzo.x + lienzo.width * 0.5, y: lienzo.y + lienzo.height * 0.88 } };
  for (const [lugar, { x, y }] of Object.entries(lugares)) {
    await page.mouse.move(x, y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(x + 90, y - 30, { steps: 8 });
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(400);
    await expect(menu, `arrastre desde ${lugar}`).toHaveCount(0);
    // Ida y vuelta: soltar donde se apretó también es un arrastre.
    await page.mouse.move(x, y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.mouse.move(x, y, { steps: 5 });
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(400);
    await expect(menu, `ida y vuelta desde ${lugar}`).toHaveCount(0);
    await camaraQuieta(page);
  }
  await page.screenshot({ path: `${EVID}/7-tras-arrastrar.png` });
  const enPieza = await aPixel(page, [0, 15, 0]);
  for (const [lugar, p] of Object.entries({ pieza: enPieza, vacio: lugares.vacio })) {
    await page.mouse.click(p.x, p.y, { button: 'right' });
    await expect(menu.first(), `clic derecho en ${lugar}`).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
  }
  await page.locator('[role=treeitem]', { hasText: 'Caja' }).press('Shift+F10');
  await expect(menu.first()).toBeVisible();
  expect(errs).toEqual([]);
});

test('8.1: Dividir una pieza que ya cabe no pregunta; una que no cabe pregunta una sola vez', async ({ page }) => {
  test.setTimeout(180_000);
  const errs = await abrir(page);
  const chica = await caja(page, 'Chica');
  await seleccionar(page, [chica.id]);
  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  const panel = page.locator('.kura-split-panel');
  const dividir = panel.getByRole('button', { name: 'Dividir', exact: true });
  const preguntas = await contarPreguntas(page);
  await expect(dividir).toBeVisible();
  await page.waitForTimeout(1500);
  if (await dividir.isEnabled()) {
    await dividir.click();
    await expect(page.locator('.kura-toast', { hasText: 'ya cabe en la cama' })).toBeVisible({ timeout: 30_000 });
  }
  await libre(page);
  expect(await preguntas(), 'la que ya cabe').toBe(0);
  expect(await S(page, (s) => s.objects.length)).toBe(1);
  await page.screenshot({ path: `${EVID}/8-ya-cabe.png` });
  await page.keyboard.press('Escape');

  await cmd(page, 'delete_object', { id: chica.id }).catch(() => page.evaluate((id) => (window as any).__s.getState().deleteObjects([id]), chica.id));
  const larga = await cmd(page, 'create_primitive', { type: 'box', width: 400, height: 30, depth: 30, name: 'Larga', position: [0, 0, 0] });
  await seleccionar(page, [larga.id]);
  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  await expect(dividir).toBeEnabled({ timeout: 60_000 });
  await dividir.click();
  const cuadro = confirmacion(page);
  await expect(cuadro).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: `${EVID}/8-una-pregunta.png` });
  await cuadro.getByRole('button', { name: 'Cancelar' }).click();
  await libre(page);
  expect(await S(page, (s) => s.objects.length), 'cancelar no divide').toBe(1);
  await dividir.click();
  await cuadro.getByRole('button', { name: /igual$/ }).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBeGreaterThan(1);
  expect(await preguntas(), 'una por intento').toBe(2);
  expect(errs).toEqual([]);
});

test('8.1 por zonas: piezas abiertas y parámetros se preguntan juntos', async ({ page }) => {
  test.setTimeout(300_000);
  // Captura el Worker del motor para dejar abierta la pieza de una zona con su gancho de desarrollo.
  await page.addInitScript(() => {
    const workers: Worker[] = [];
    (window as any).__kuraWorkers = workers;
    const Nativo = window.Worker;
    window.Worker = class extends Nativo {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (options?.name === 'kura-engine') workers.push(this);
      }
    };
  });
  const errs = await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles({ name: 'muneco.stl', mimeType: 'model/stl', buffer: await munecoStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  await libre(page);
  // Un muñeco importado no tiene parámetros: se le ponen los de una forma para que cortar los quite.
  const conParametros = await page.evaluate(async () => {
    const { hasLiveParameters } = await import('/src/core/scene/parametersLost.ts');
    const { parametricOrigin } = await import('/src/core/scene/parametric.ts');
    const w = (window as any).__s;
    const objects = w.getState().objects.map((o: any) => ({ ...o, primitiveType: 'box', primitiveParams: {}, parametric: parametricOrigin('primitive', o.mesh) }));
    w.setState({ objects, selectedIds: [objects[0].id] });
    return hasLiveParameters(objects[0]);
  });
  expect(conParametros, 'la pieza del recorrido tiene parámetros').toBe(true);

  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  await page.locator('.kura-split-panel').getByLabel('Cómo cortar').selectOption('zones');
  await page.getByTestId('zones-editor').getByRole('button', { name: 'Detectar' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 120_000 });
  await page.evaluate(() => {
    for (const w of (window as any).__kuraWorkers as Worker[]) w.postMessage({ type: 'kura-dev-zones-open-piece', zone: 'z2' });
  });
  const preguntas = await contarPreguntas(page);
  await page.getByRole('button', { name: 'Cortar por zonas' }).click();
  const pregunta = page.getByTestId('zones-open-pieces');
  await expect(pregunta).toBeVisible({ timeout: 120_000 });
  await expect(pregunta.getByTestId('zones-open-params')).toContainText(/parámetros/);
  await page.screenshot({ path: `${EVID}/8-zonas.png` });
  await pregunta.getByRole('button', { name: 'Cortar igual' }).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 120_000 }).toBe(6);
  expect(await preguntas()).toBe(1);
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});
