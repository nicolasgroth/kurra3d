/**
 * @file e2e/qa32-detalles-chicos.spec.ts
 * @description Recorrido del lote R: con «Sin conector» y la malla abierta, Corte por plano ofrece «Reparar malla» junto al
 * motivo; deshacer una reparación devuelve el aviso de la importación y rehacer lo quita, sin duplicarlo; si Reparar no puede
 * cerrar la malla lo dice y no lo ofrece otra vez; el conector recomendado no pasa del máximo mostrado; Dividir junta las
 * partes sueltas en un aviso; las copias quedan con nombre propio; el aviso de textura usa el rótulo de la lista.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189/ npx playwright test qa32-detalles-chicos --workers=1 --headed`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { abrir, cmd, libre, seleccionar } from './qa25a-helpers';

const EVID = 'G:/proyectos/kura3d/.eval-tmp/lote-r';

test.use({ viewport: { width: 1280, height: 800 } });

type Punto = [number, number, number];
type Triangulo = [Punto, Punto, Punto];

/** Triángulos de una caja `[mín, máx]` en mm; `sinCara` quita uno (malla abierta). */
function caja([a, b]: [Punto, Punto], sinCara = false): Triangulo[] {
  const p = [0, 1, 2, 3, 4, 5, 6, 7].map((i): Punto => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]);
  const caras = [[0, 2, 1], [1, 2, 3], [4, 5, 6], [5, 7, 6], [0, 1, 4], [1, 5, 4], [2, 6, 3], [3, 6, 7], [0, 4, 2], [2, 4, 6], [1, 3, 5], [3, 7, 5]];
  return caras.slice(sinCara ? 1 : 0).map((c) => c.map((k) => p[k]) as Triangulo);
}

/** Anillo acostado: radio exterior, interior y alto, en mm. */
function anillo(fuera: number, dentro: number, alto: number, lados = 48): Triangulo[] {
  const perfil = [[dentro, 0], [fuera, 0], [fuera, alto], [dentro, alto]];
  const punto = (i: number, j: number): Punto => {
    const [r, z] = perfil[j % 4];
    const g = ((i % lados) * 2 * Math.PI) / lados;
    return [r * Math.cos(g), r * Math.sin(g), z];
  };
  const tris: Triangulo[] = [];
  for (let i = 0; i < lados; i++) {
    for (let j = 0; j < 4; j++) {
      tris.push([punto(i, j), punto(i + 1, j), punto(i + 1, j + 1)], [punto(i, j), punto(i + 1, j + 1), punto(i, j + 1)]);
    }
  }
  return tris;
}

const stl = (tris: Triangulo[]): Buffer => Buffer.from(
  ['solid prueba', ...tris.map((t) => `facet normal 0 0 0\nouter loop\n${t.map((p) => `vertex ${p.join(' ')}`).join('\n')}\nendloop\nendfacet`), 'endsolid prueba'].join('\n'),
);

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const ejecutar = (page: Page) => page.getByRole('button', { name: 'Ejecutar Corte' });
const reparar = (page: Page) => page.getByTestId('cut-check-repair');
const deshacer = (page: Page) => page.evaluate(() => (window as any).__s.getState().undo());
const rehacer = (page: Page) => page.evaluate(() => (window as any).__s.getState().redo());

async function importar(page: Page, name: string, tris: Triangulo[]) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles({ name, mimeType: 'model/stl', buffer: stl(tris) });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBeGreaterThan(0);
  await libre(page);
  await seleccionar(page, [await S(page, (s) => s.objects[0].id)]);
}

async function abrirCorte(page: Page) {
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  await expect(page.locator('#cut-axis')).toBeVisible();
}

/** Deja «Sin conector» como preferencia, así el panel abre sin comprobar nada. */
const sinConectorPorDefecto = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__s;
    s.setState({ splitPrefs: { ...s.getState().splitPrefs, connectorType: 'none' } });
  });

test('1.1: con «Sin conector» el corte que falla por malla abierta trae «Reparar malla», y repararla permite cortar', async ({ page }) => {
  const errs = await abrir(page);
  await importar(page, 'abierto.stl', caja([[0, 0, 0], [40, 40, 40]], true));
  await sinConectorPorDefecto(page);
  await abrirCorte(page);
  await expect(page.locator('#cut-conn')).toHaveValue('none');
  await expect(reparar(page)).toHaveCount(0);
  await ejecutar(page).click();
  const fallo = page.getByTestId('cut-check-reason');
  await expect(fallo).toContainText('usa «Reparar malla»');
  await expect(reparar(page)).toBeInViewport();
  await expect(ejecutar(page)).toBeDisabled();
  await page.screenshot({ path: `${EVID}/1-sin-conector.png` });
  await reparar(page).click();
  await expect(fallo).toHaveCount(0, { timeout: 30_000 });
  await expect(reparar(page)).toHaveCount(0);
  await expect(ejecutar(page)).toBeEnabled();
  await ejecutar(page).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 30_000 }).toBe(2);
  expect(errs).toEqual([]);
});

test('2.1: deshacer la reparación devuelve el aviso con «Reparar malla», uno solo, y rehacer lo quita', async ({ page }) => {
  const errs = await abrir(page);
  await importar(page, 'abierto.stl', caja([[0, 0, 0], [40, 40, 40]], true));
  const aviso = page.locator('.kura-toast').filter({ has: page.getByRole('button', { name: 'Reparar malla' }) });
  await expect(aviso).toHaveCount(1);
  await aviso.getByRole('button', { name: 'Reparar malla' }).click();
  await expect(aviso).toHaveCount(0, { timeout: 30_000 });
  await libre(page);
  const guardados = () => S(page, (s) => s.toastHistory.filter((t: any) => t.actions?.some((a: any) => a.watch === 'mesh')).length);
  for (let i = 0; i < 3; i++) {
    await deshacer(page);
    await expect(aviso).toHaveCount(1);
    expect(await guardados()).toBe(1);
    if (i === 0) await page.screenshot({ path: `${EVID}/2-deshecho.png` });
    await rehacer(page);
    await expect(aviso).toHaveCount(0);
    expect(await guardados()).toBe(0);
  }
  // El aviso que vuelve sirve para reparar otra vez.
  await deshacer(page);
  await aviso.getByRole('button', { name: 'Reparar malla' }).click();
  await expect(aviso).toHaveCount(0, { timeout: 30_000 });
  expect(await S(page, (s) => s.objects[0].stats.isManifold)).toBe(true);
  expect(errs).toEqual([]);
});

test('3.1: si Reparar no puede cerrar la malla lo dice con la salida y no se vuelve a ofrecer', async ({ page }) => {
  await abrir(page);
  await importar(page, 'triangulo.stl', [[[0, 0, 0], [40, 0, 0], [0, 40, 20]]]);
  await sinConectorPorDefecto(page);
  await abrirCorte(page);
  await ejecutar(page).click();
  await reparar(page).click();
  await expect(page.getByText('«Reparar malla» no pudo cerrar esta pieza')).toBeVisible({ timeout: 30_000 });
  // El aviso y el inspector también lo dicen (lote S): se mira el motivo del panel.
  await expect(page.getByTestId('cut-check-reason')).toContainText('Corrígela en un editor de mallas y vuelve a importarla');
  await expect(reparar(page)).toHaveCount(0);
  await page.screenshot({ path: `${EVID}/3-no-cierra.png` });
  // Con conector, lo mismo.
  await page.locator('#cut-conn').selectOption('dowel');
  await expect(page.getByTestId('cut-check-reason')).toContainText('no pudo cerrar esta pieza', { timeout: 30_000 });
  await expect(reparar(page)).toHaveCount(0);
});

test('5.1: en un anillo delgado el diámetro y la profundidad recomendados no pasan del máximo mostrado', async ({ page }) => {
  const errs = await abrir(page);
  await importar(page, 'anillo.stl', anillo(20, 14, 8));
  await abrirCorte(page);
  const numero = (s: string) => Number(s.replace(',', '.'));
  for (const eje of ['x', 'y']) {
    await page.locator('#cut-axis').selectOption(eje);
    for (const campo of ['size', 'depth']) {
      const maximo = page.locator(`#cut-${campo}-max`);
      await expect(maximo).toBeVisible({ timeout: 30_000 });
      await expect(ejecutar(page)).toBeEnabled({ timeout: 30_000 });
      const entrada = page.locator(`#cut-${campo}`);
      const tope = numero(/([\d,]+) mm/.exec((await maximo.textContent())!)![1]);
      expect(numero(await entrada.inputValue()), `eje ${eje}, ${campo}`).toBeLessThanOrEqual(tope);
      await expect(entrada).not.toHaveAttribute('aria-invalid', 'true');
    }
    await page.screenshot({ path: `${EVID}/5-anillo-${eje}.png` });
  }
  await ejecutar(page).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 30_000 }).toBeGreaterThan(1);
  expect(errs).toEqual([]);
});

test('6.1: Dividir una pieza con 40 partes sueltas da un solo aviso con la cuenta', async ({ page }) => {
  const errs = await abrir(page);
  const sueltas = Array.from({ length: 40 }, (_, i): [Punto, Punto] => {
    const [x, y] = [(i % 20) * 7, 30 + Math.floor(i / 20) * 7];
    return [[x, y, 0], [x + 3, y + 3, 3 + i * 0.2]];
  });
  await importar(page, 'barra.stl', [caja([[0, 0, 0], [330, 20, 20]]), ...sueltas.map((c) => caja(c))].flat());
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  const panel = page.getByRole('dialog', { name: 'Dividir para imprimir' });
  const boton = panel.getByRole('button', { name: 'Dividir', exact: true });
  await expect(boton).toBeEnabled({ timeout: 60_000 });
  await boton.click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBeGreaterThan(40);
  await libre(page);
  const avisos = await S(page, (s) => s.toastHistory.map((t: any) => t.text).filter((x: string) => /suelt/.test(x)));
  expect(avisos).toEqual(['40 partes sueltas no se pudieron fusionar con una pieza vecina: quedan como piezas propias.']);
  await page.screenshot({ path: `${EVID}/6-dividir.png` });
  expect(errs).toEqual([]);
});

test('7.1 y 8.1: las copias tienen nombre propio al duplicar con el teclado; el aviso de textura usa el rótulo', async ({ page }) => {
  const errs = await abrir(page);
  const cubo = await cmd(page, 'create_primitive', { type: 'box', width: 20, height: 20, depth: 20, name: 'Cubo 1', position: [0, 0, 0] });
  const nombres = () => S(page, (s) => s.objects.map((o: any) => o.name));
  for (let i = 0; i < 2; i++) {
    await seleccionar(page, [cubo.id]);
    await page.keyboard.press('Control+d');
    await expect.poll(async () => (await nombres()).length).toBe(i + 2);
  }
  expect(await nombres()).toEqual(['Cubo 1', 'Cubo 1 (copia)', 'Cubo 1 (copia 2)']);
  // Varias a la vez.
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+d');
  await expect.poll(async () => (await nombres()).length).toBe(6);
  const seis = await nombres();
  expect(new Set(seis).size).toBe(6);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await nombres()).length).toBe(3);
  await page.keyboard.press('Control+y');
  await expect.poll(nombres).toEqual(seis);
  await expect(page.getByRole('treeitem', { name: /Cubo 1 \(copia 2\)/ }).first()).toBeVisible();
  await page.screenshot({ path: `${EVID}/7-copias.png` });

  await seleccionar(page, [cubo.id]);
  await page.evaluate((id) => (window as any).__s.getState().applyTextureToObject(id, { pattern: 'fuzzy', depth: 0.2, scale: 4 }), cubo.id);
  await expect(page.locator('.kura-toast', { hasText: 'Se aplicó «Textura rugosa» a la pieza' })).toBeVisible();
  await page.screenshot({ path: `${EVID}/8-textura.png` });
  expect(errs).toEqual([]);
});
