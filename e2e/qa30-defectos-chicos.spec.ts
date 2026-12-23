/**
 * @file e2e/qa30-defectos-chicos.spec.ts
 * @description Recorrido del lote O: tras Ahuecar la Vista de corte obedece orientación, deslizador e «Invertir lado» y se
 * puede salir; el Corte por plano admite los conectores que anuncia (hasta 8) y los deja; las zonas sin conector se dicen
 * antes de cortar y su aviso queda junto al de «Corte completado»; tras reparar desde el panel no queda el aviso que lo
 * pedía. Si está el modelo local de evaluación, repite las zonas con él.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189/ npx playwright test qa30-defectos-chicos --workers=1 --headed`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { abrir, cmd, libre, seleccionar } from './qa25a-helpers';

const EVID = 'G:/proyectos/kura3d/.eval-tmp/lote-o';
const PHOENIX = 'G:/proyectos/kura3d/.eval-tmp/modelos/Spiral+Phoenix+12cm+STL.stl';

test.use({ viewport: { width: 1280, height: 800 } });

type Punto = [number, number, number];
/** STL ASCII con cajas `[mín, máx]` en mm (ejes del archivo); `sinCara` quita un triángulo a la primera. */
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
const visor = (page: Page) => page.locator('.kura-viewport-wrap canvas').first().screenshot();
const ejecutar = (page: Page) => page.getByRole('button', { name: 'Ejecutar Corte' });

async function importar(page: Page, archivo: { name: string; mimeType: string; buffer: Buffer } | string) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles(archivo);
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBeGreaterThan(0);
  await libre(page);
  await seleccionar(page, [await S(page, (s) => s.objects[0].id)]);
}

async function abrirCorte(page: Page) {
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  await expect(page.locator('#cut-axis')).toBeVisible();
}

test('1.1 y 1.2: tras Ahuecar, orientación, deslizador e Invertir lado cambian el corte; salir y apagar funcionan', async ({ page }) => {
  const errs = await abrir(page);
  const caja = await cmd(page, 'create_primitive', { type: 'box', width: 60, height: 40, depth: 30, name: 'Caja', position: [0, 0, 0] });
  await seleccionar(page, [caja.id]);
  const ahuecar = () => page.evaluate((id) => (window as any).__s.getState().hollowObject(id, { enabled: true, wallThickness: 3, drainHole: false }), caja.id);
  await ahuecar();
  await libre(page);

  // Ahuecar sigue mostrando el interior: corte horizontal con su aviso.
  const panel = page.getByTestId('section-view-panel');
  const resumen = panel.getByTestId('section-summary-item');
  const salir = page.getByRole('button', { name: 'Salir de la sección' });
  await expect(panel.getByTestId('section-orientation-horizontal')).toBeChecked();
  await expect(resumen).toContainText('2 contornos');
  await page.waitForTimeout(900); // la cámara termina de encuadrar

  let antes = await visor(page);
  let texto = await resumen.innerText();
  const cambia = async (que: string, hacer: () => Promise<unknown>, conResumen = true) => {
    await hacer();
    if (conResumen) await expect.poll(() => resumen.innerText().catch(() => texto), { message: `${que}: resumen` }).not.toBe(texto);
    await expect.poll(async () => antes.equals(await visor(page)), { message: `${que}: visor` }).toBe(false);
    await expect(resumen).toBeVisible();
    antes = await visor(page);
    texto = await resumen.innerText();
  };
  await cambia('orientación', () => panel.getByTestId('section-orientation-side').check());
  await page.screenshot({ path: `${EVID}/1-lado.png` });
  await cambia('invertir', () => panel.getByTestId('section-flip').click(), false);
  await page.screenshot({ path: `${EVID}/1-invertido.png` });
  const deslizador = panel.getByTestId('section-position-slider');
  // Casi en el borde el plano solo corta pared: la sección pasa a ser maciza.
  await cambia('deslizador', () => deslizador.fill(String(29)));
  await expect(resumen).toContainText('1 contorno');

  // El aviso con el botón para salir se ve al plegar las opciones (con ellas abiertas no se pinta encima).
  await page.getByRole('button', { name: 'Mostrar u ocultar las opciones del corte' }).click();
  await expect(panel).toHaveCount(0);
  await salir.click();
  await expect(salir).toHaveCount(0);
  expect(await S(page, (s) => s.sectionPlane.enabled)).toBe(false);

  // Con «Ver interior» otra vez a la vista, el botón de la barra también la apaga.
  await page.evaluate((id) => (window as any).__s.getState().showInteriorSection(id), caja.id);
  await expect(panel.getByTestId('section-orientation-horizontal')).toBeChecked();
  await page.getByRole('toolbar', { name: 'Vista' }).getByRole('button', { name: 'Vista de corte', exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(salir).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('2.1 y 2.2: la cantidad admite el máximo anunciado y el corte deja los 8 conectores', async ({ page }) => {
  const errs = await abrir(page);
  await importar(page, { name: 'placa.stl', mimeType: 'model/stl', buffer: stlCajas([[[0, 0, 0], [120, 60, 40]]]) });
  await abrirCorte(page);
  await expect(page.locator('#cut-count-max')).toHaveText('Máximo con las medidas recomendadas: 8');
  await expect(ejecutar(page)).toBeEnabled();
  const cantidad = page.locator('#cut-count');
  await cantidad.fill('8');
  await cantidad.press('Tab');
  await expect(cantidad).not.toHaveAttribute('aria-invalid', 'true');
  await expect.poll(() => S(page, (s) => s.cutPreview.connectorCenters.length)).toBe(8);
  await expect(ejecutar(page)).toBeEnabled();
  await page.screenshot({ path: `${EVID}/2-ocho.png` });
  await ejecutar(page).click();
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  // Cada tarugo sobresale del plano en la mitad de abajo: se cuentan sus tapas a la altura máxima.
  const tapas = await page.evaluate(async () => {
    const { measureSection } = await import('/src/engine/section/index.ts');
    const s = (window as any).__s.getState();
    return s.objects.map((o: any) => {
      const top = Math.max(...Array.from({ length: o.mesh.positions.length / 3 }, (_, i) => o.mesh.positions[i * 3 + 1] as number)) + o.position[1];
      return measureSection([o], { orientation: 'horizontal', positionMm: top - 1 } as any).objects[0].contours as number;
    });
  });
  expect(tapas).toContain(8);
  expect(errs).toEqual([]);
});

test('3.1 y 3.2: las zonas sin conector se dicen antes de cortar y siguen a la vista junto a «Corte completado»', async ({ page }) => {
  const errs = await abrir(page);
  const columnas = Array.from({ length: 3 }, (_, i): [Punto, Punto] => [[50 + i * 10, 0, 0], [52 + i * 10, 2, 40]]);
  await importar(page, { name: 'zonas.stl', mimeType: 'model/stl', buffer: stlCajas([[[0, 0, 0], [40, 40, 40]], ...columnas]) });
  await abrirCorte(page);
  await expect(page.getByTestId('cut-check-zones')).toHaveText('En 3 de 4 zonas de este corte no cabe un conector: quedarán lisas, para pegar.');
  await page.screenshot({ path: `${EVID}/3-antes.png` });
  await ejecutar(page).click();
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  await expect(page.locator('.kura-toast', { hasText: 'En 3 de 4 zonas de la cara de corte' })).toBeVisible();
  await expect(page.locator('.kura-toast', { hasText: 'Corte por plano completado' })).toBeVisible();
  await page.screenshot({ path: `${EVID}/3-despues.png` });
  expect(errs).toEqual([]);
});

test('3.1 con el modelo real: 8 de 9 zonas', async ({ page }) => {
  test.skip(!existsSync(PHOENIX), 'falta el modelo de evaluación');
  test.setTimeout(240_000);
  await abrir(page);
  await importar(page, PHOENIX);
  await abrirCorte(page);
  // Eje «z» del motor (el de las 8 de 9 zonas medidas), al centro.
  await page.locator('#cut-axis').selectOption('z');
  await expect(page.getByTestId('cut-check-zones')).toHaveText(/^En 8 de 9 zonas de este corte/, { timeout: 60_000 });
  await ejecutar(page).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBeGreaterThanOrEqual(2);
  await expect(page.locator('.kura-toast', { hasText: 'En 8 de 9 zonas' })).toBeVisible();
  await expect(page.locator('.kura-toast', { hasText: 'Corte por plano completado' })).toBeVisible();
  await page.screenshot({ path: `${EVID}/3-phoenix.png` });
});

test('6.1: tras reparar desde el panel no queda el aviso que pedía reparar', async ({ page }) => {
  const errs = await abrir(page);
  await importar(page, { name: 'abierto.stl', mimeType: 'model/stl', buffer: stlCajas([[[0, 0, 0], [40, 40, 40]]], true) });
  const pide = page.locator('.kura-op-failure, .kura-toast, [data-testid="cut-check-reason"]').filter({ hasText: /Reparar malla|malla abierta/ });
  await expect(pide).toHaveCount(1); // el de la importación
  await abrirCorte(page);
  // Sin conector no hay comprobación previa: el corte falla y su aviso queda en el panel.
  await page.locator('#cut-conn').selectOption('none');
  await ejecutar(page).click();
  await expect(page.locator('.kura-op-failure')).toContainText('usa «Reparar malla»');
  await page.locator('#cut-conn').selectOption('dowel');
  await page.getByTestId('cut-check-repair').click();
  await expect(ejecutar(page)).toBeEnabled({ timeout: 30_000 });
  await expect(pide).toHaveCount(0);
  await page.screenshot({ path: `${EVID}/6-reparado.png` });
  await ejecutar(page).click();
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  expect(errs).toEqual([]);
});

test('6.1 con el modelo real: reparar la orientación mezclada también quita su aviso', async ({ page }) => {
  const ruta = 'G:/proyectos/kura3d/.eval-tmp/modelos/busto_anubis_gotico.stl';
  test.skip(!existsSync(ruta), 'sin modelo');
  test.setTimeout(240_000);
  const errs = await abrir(page);
  await importar(page, ruta);
  const pide = page.locator('.kura-toast', { hasText: 'orientación mezclada' });
  await expect(pide).toBeVisible({ timeout: 60_000 });
  await pide.getByRole('button', { name: 'Reparar malla' }).click();
  await expect(page.locator('.kura-toast', { hasText: 'Malla reparada' })).toBeVisible({ timeout: 120_000 });
  await expect(pide).toHaveCount(0);
  expect(await S(page, (s) => s.toastHistory.filter((x: { text: string }) => x.text.includes('Repárala')).length)).toBe(0);
  await page.screenshot({ path: `${EVID}/6-orientacion.png` });
  expect(errs).toEqual([]);
});
