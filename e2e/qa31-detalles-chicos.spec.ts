/**
 * @file e2e/qa31-detalles-chicos.spec.ts
 * @description Recorrido del lote P: Patrón dice por qué no se puede aplicar un total sin copias; no se ofrece «Aplicar 0
 * restas»; deshacer una reparación devuelve el motivo y su botón en Corte por plano; las zonas sin conector por la cantidad
 * se dicen antes y después de cortar; al salir de la vista temporal de Ahuecar la cámara vuelve a donde estaba, salvo que la
 * persona la haya movido, y con la cama vacía se cierra sola; el título de la ventana lleva la versión vigente.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189/ npx playwright test qa31-detalles-chicos --workers=1 --headed`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { BRAND } from '../src/brand';
import { abrir, cmd, libre, seleccionar } from './qa25a-helpers';
import { camaraQuieta, exponerR3f } from './ux7-helpers';

const EVID = 'G:/proyectos/kura3d/.eval-tmp/lote-p';

test.use({ viewport: { width: 1280, height: 800 } });

type Punto = [number, number, number];
/** STL ASCII con cajas `[mín, máx]` en mm; `sinCara` quita un triángulo a la primera (malla abierta). */
function stlCajas(cajas: Array<[Punto, Punto]>, sinCara = false): Buffer {
  const caras = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const l = ['solid prueba'];
  cajas.forEach(([a, b], n) => {
    const p = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
    caras.forEach((c, i) => {
      if (sinCara && n === 0 && i === 3) return;
      l.push('facet normal 0 0 0', 'outer loop', ...c.map((k) => `vertex ${p[k].join(' ')}`), 'endloop', 'endfacet');
    });
  });
  return Buffer.from([...l, 'endsolid prueba'].join('\n'));
}

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const ejecutar = (page: Page) => page.getByRole('button', { name: 'Ejecutar Corte' });
const caja = (page: Page, name: string, x: number) =>
  cmd(page, 'create_primitive', { type: 'box', width: 30, height: 30, depth: 30, name, position: [x, 0, 0] });

async function importar(page: Page, name: string, buffer: Buffer) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles({ name, mimeType: 'model/stl', buffer });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBeGreaterThan(0);
  await libre(page);
  await seleccionar(page, [await S(page, (s) => s.objects[0].id)]);
}

async function abrirCorte(page: Page) {
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  await expect(page.locator('#cut-axis')).toBeVisible();
}

test('2.1 y 7.1: Patrón con total 1 dice por qué no se aplica; el título lleva la versión', async ({ page }) => {
  const errs = await abrir(page);
  await expect(page).toHaveTitle(new RegExp(BRAND.version.replace(/\./g, '\\.')));
  await seleccionar(page, [(await caja(page, 'Caja', 0)).id]);
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Patrón');
  await page.getByRole('option', { name: /Patrón…/ }).first().click();
  const panel = page.getByRole('dialog', { name: 'Patrón' });
  const pie = panel.getByTestId('pattern-summary');
  const aplicar = panel.getByTestId('pattern-apply');
  await expect(aplicar).toBeEnabled();
  const total = panel.getByRole('spinbutton', { name: /Piezas en total/ }).first();
  await total.fill('1');
  await total.press('Tab');
  await expect(pie).toContainText('No se crea ninguna copia');
  await expect(pie).toContainText('Sube «Piezas en total» a 2 o más');
  await expect(aplicar).toBeDisabled();
  await page.screenshot({ path: `${EVID}/2-patron.png` });
  // Circular con total 1 dice lo mismo.
  await panel.getByTestId('pattern-kind-circular').check();
  await total.fill('1');
  await total.press('Tab');
  await expect(pie).toContainText('No se crea ninguna copia');
  await expect(aplicar).toBeDisabled();
  await panel.getByTestId('pattern-kind-linear').check();
  await total.fill('3');
  await total.press('Tab');
  await expect(pie).toContainText('2 piezas nuevas');
  await expect(aplicar).toBeEnabled();
  expect(errs).toEqual([]);
});

test('3.1: con dos sólidos elegidos no se ofrece aplicar 0 restas; al incluir el negativo, sí', async ({ page }) => {
  const errs = await abrir(page);
  const a = await caja(page, 'A', -40);
  const b = await caja(page, 'B', 40);
  const n = await caja(page, 'Hueco', -30);
  await page.evaluate((id) => {
    const s = (window as any).__s;
    s.setState({ objects: s.getState().objects.map((o: any) => (o.id === id ? { ...o, role: 'negative' } : o)) });
  }, n.id);
  const restas = page.getByRole('button', { name: /^Aplicar .*restas?/ });
  await seleccionar(page, []);
  await expect(restas.first()).toBeVisible();
  await seleccionar(page, [a.id, b.id]);
  await expect(restas).toHaveCount(0);
  await expect(page.getByText(/Aplicar 0 /)).toHaveCount(0);
  await page.screenshot({ path: `${EVID}/3-dos-solidos.png` });
  await seleccionar(page, [a.id, n.id]);
  await expect(page.getByRole('button', { name: 'Aplicar 1 resta de la selección' }).first()).toBeVisible();
  expect(errs).toEqual([]);
});

test('4.1: deshacer la reparación devuelve el motivo y «Reparar malla»; rehacer los quita', async ({ page }) => {
  const errs = await abrir(page);
  await importar(page, 'abierto.stl', stlCajas([[[0, 0, 0], [40, 40, 40]]], true));
  await abrirCorte(page);
  // La comprobación ya la vio abierta: al pasar a «Sin conector» siguen el motivo y su botón.
  const motivo = page.getByTestId('cut-check-reason');
  await expect(motivo).toContainText('usa «Reparar malla»', { timeout: 30_000 });
  await page.locator('#cut-conn').selectOption('none');
  const fallo = page.locator('.kura-op-failure');
  await expect(motivo).toContainText('usa «Reparar malla»');
  await expect(ejecutar(page)).toBeDisabled();
  await page.getByTestId('cut-check-repair').click();
  await expect(ejecutar(page)).toBeEnabled({ timeout: 30_000 });
  await expect(fallo).toHaveCount(0);
  await expect(page.getByTestId('cut-check-repair')).toHaveCount(0);

  await page.evaluate(() => (window as any).__s.getState().undo());
  await expect(page.getByTestId('cut-check-repair')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('cut-check-reason')).toBeVisible();
  await expect(fallo).toHaveCount(0); // el mismo motivo no sale dos veces
  await page.screenshot({ path: `${EVID}/4-deshecho.png` });
  // También sin conector, donde no se comprueba nada nuevo.
  await page.locator('#cut-conn').selectOption('none');
  await expect(motivo).toContainText('usa «Reparar malla»');
  await page.evaluate(() => (window as any).__s.getState().redo());
  await expect(motivo).toHaveCount(0);
  await page.locator('#cut-conn').selectOption('dowel');
  await expect(ejecutar(page)).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByTestId('cut-check-repair')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('4.1: en Dividir para imprimir, reparar desbloquea el plan y deshacer devuelve el motivo', async ({ page }) => {
  const errs = await abrir(page);
  await importar(page, 'larga.stl', stlCajas([[[0, 0, 0], [300, 40, 40]]], true));
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Dividir para imprimir');
  await page.getByRole('option', { name: /Dividir para imprimir/ }).first().click();
  const motivo = page.getByRole('alert').filter({ hasText: 'No se puede dividir' });
  await expect(motivo).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => {
    const s = (window as any).__s.getState();
    return s.repairObjectMesh(s.objects[0].id);
  });
  await expect(motivo).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole('button', { name: /^Dividir/ }).last()).toBeEnabled({ timeout: 20_000 });
  await page.evaluate(() => (window as any).__s.getState().undo());
  await expect(motivo).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `${EVID}/4-dividir.png` });
  expect(errs).toEqual([]);
});

test('5.1: con más zonas que conectores se dice cuántas quedan lisas por la cantidad, antes y después', async ({ page }) => {
  const errs = await abrir(page);
  const patas = [0, 40, 80, 120].map((x): [Punto, Punto] => [[x, 0, 0], [x + 24, 24, 40]]);
  await importar(page, 'patas.stl', stlCajas(patas));
  await abrirCorte(page);
  const cantidad = page.locator('#cut-count');
  const aviso = page.getByTestId('cut-check-zones-unfilled');
  await cantidad.fill('2');
  await cantidad.press('Tab');
  await expect(aviso).toHaveText('En 2 de 4 zonas de este corte cabe un conector, pero no alcanza la cantidad pedida (2): quedarán lisas, para pegar. Sube la cantidad para cubrir más zonas.');
  await expect(page.getByTestId('cut-check-zones')).toHaveCount(0);
  await cantidad.fill('3');
  await cantidad.press('Tab');
  await expect(aviso).toContainText('quedará lisa');
  await cantidad.fill('4');
  await cantidad.press('Tab');
  await expect(aviso).toHaveCount(0);
  await cantidad.fill('2');
  await cantidad.press('Tab');
  await expect(aviso).toBeVisible();
  await page.screenshot({ path: `${EVID}/5-antes.png` });
  await expect(ejecutar(page)).toBeEnabled();
  await ejecutar(page).click();
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  await expect(page.locator('.kura-toast', { hasText: 'En 2 de 4 zonas' })).toBeVisible();
  await expect(page.locator('.kura-toast', { hasText: 'Corte por plano completado' })).toBeVisible();
  await page.screenshot({ path: `${EVID}/5-despues.png` });
  expect(errs).toEqual([]);
});

const camara = (page: Page) => page.evaluate(() => (window as any).__r3f.getState().camera.position.toArray() as number[]);
const lejos = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Pieza con la cámara girada por la persona, ahuecada: deja abierta la vista temporal. Devuelve la cámara de antes. */
async function ahuecada(page: Page): Promise<number[]> {
  await exponerR3f(page);
  const pieza = await caja(page, 'Caja', 0);
  await seleccionar(page, [pieza.id]);
  await camaraQuieta(page);
  await girar(page, 160);
  const antes = await camara(page);
  await page.evaluate((id) => (window as any).__s.getState().hollowObject(id, { enabled: true, wallThickness: 2, drainHole: false }), pieza.id);
  await libre(page);
  await expect.poll(() => S(page, (s) => Boolean(s.temporarySectionView))).toBe(true);
  await page.waitForTimeout(400);
  await camaraQuieta(page);
  expect(lejos(await camara(page), antes), 'la vista temporal encuadra la pieza').toBeGreaterThan(1);
  return antes;
}

/** Gira la vista arrastrando con el botón derecho sobre un lugar vacío del visor. */
async function girar(page: Page, dx: number) {
  const box = (await page.locator('.kura-viewport-wrap canvas').first().boundingBox())!;
  const [x, y] = [box.x + box.width * 0.5, box.y + box.height * 0.8];
  const antes = await camara(page);
  for (const button of ['left', 'right', 'middle'] as const) {
    await page.mouse.move(x, y);
    await page.mouse.down({ button });
    await page.mouse.move(x + dx, y - 20, { steps: 8 });
    await page.mouse.up({ button });
    await page.waitForTimeout(150);
    if (lejos(await camara(page), antes) > 1) break;
  }
  await page.keyboard.press('Escape');
  await camaraQuieta(page);
  expect(lejos(await camara(page), antes), 'el arrastre gira la cámara').toBeGreaterThan(1);
}

async function salir(page: Page) {
  await page.getByRole('toolbar', { name: 'Vista' }).getByRole('button', { name: 'Vista de corte', exact: true }).click();
  await expect.poll(() => S(page, (s) => Boolean(s.temporarySectionView))).toBe(false);
  await page.waitForTimeout(400);
  await camaraQuieta(page);
}

test('6.1: al salir de la vista temporal la cámara vuelve a donde estaba', async ({ page }) => {
  const errs = await abrir(page);
  const antes = await ahuecada(page);
  await page.screenshot({ path: `${EVID}/6-interior.png` });
  await salir(page);
  expect(lejos(await camara(page), antes)).toBeLessThan(0.5);
  await page.screenshot({ path: `${EVID}/6-vuelta.png` });
  expect(errs).toEqual([]);
});

test('6.1: si la persona movió la cámara durante la vista temporal, se queda la suya', async ({ page }) => {
  const errs = await abrir(page);
  const antes = await ahuecada(page);
  await girar(page, -120);
  const suya = await camara(page);
  await salir(page);
  expect(lejos(await camara(page), suya)).toBeLessThan(0.5);
  expect(lejos(await camara(page), antes)).toBeGreaterThan(1);
  expect(errs).toEqual([]);
});

test('6.2: al borrar la última pieza la vista temporal se cierra sola', async ({ page }) => {
  const errs = await abrir(page);
  await ahuecada(page);
  await page.evaluate(() => {
    const s = (window as any).__s.getState();
    s.deleteObjects([s.objects[0].id]);
  });
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(0);
  await expect(page.getByTestId('section-view-panel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salir de la sección' })).toHaveCount(0);
  expect(await S(page, (s) => s.sectionPlane.enabled)).toBe(false);
  await page.screenshot({ path: `${EVID}/6-cama-vacia.png` });
  expect(errs).toEqual([]);
});
