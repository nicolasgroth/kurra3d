/**
 * @file e2e/qa29-corte-pesado.spec.ts
 * @description Corte por plano con un busto real de 325 mil triángulos y malla abierta (lote N): el panel dice el motivo y
 * ofrece repararla en vez de quedarse calculando; reparada, el corte se habilita en los tres ejes y da dos piezas cerradas;
 * la comprobación no traba la interfaz y se puede cancelar; mover el plano deja solo el último resultado y no interrumpe
 * otro cálculo. Los umbrales de tiempo se exigen con ventana (sin ella el visor dibuja por software y los infla). El modelo
 * está en la carpeta local de evaluación, que no se versiona: si falta, se omite.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189/ npx playwright test qa29-corte-pesado --workers=1 --headed`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { abrir } from './qa25a-helpers';

const MODELO = 'G:/proyectos/kura3d/.eval-tmp/modelos/busto_anubis_gotico.stl';
const MOTIVO_MAX_MS = 3_000;
const HABILITAR_MAX_MS = 10_000;
const PAUSA_MAX_MS = 200;
const CUADRO = '.kura-op-progress';

test.skip(!existsSync(MODELO), 'falta el modelo de evaluación');
test.setTimeout(300_000);

/** Umbral de tiempo: siempre queda anotado; se exige con ventana. */
function umbral(info: TestInfo, que: string, ms: number, max: number) {
  info.annotations.push({ type: 'medida', description: `${que}: ${Math.round(ms)} ms (máx. ${max})` });
  if (info.project.use.headless === false) expect(ms, que).toBeLessThanOrEqual(max);
}

const ejecutar = (page: Page) => page.getByRole('button', { name: 'Ejecutar Corte' });
/** Lee algo del store de la página; `leer` corre allá, así que solo puede usar su argumento. */
const estado = <T>(page: Page, leer: (s: any) => T): Promise<T> => page.evaluate(`(${leer.toString()})(window.__s.getState())`) as Promise<T>;

async function importarBusto(page: Page): Promise<string[]> {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errs = await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles(MODELO);
  await expect.poll(() => estado(page, (s) => s.objects.length), { timeout: 120_000 }).toBeGreaterThan(0);
  await expect.poll(() => estado(page, (s) => s.busyOperation), { timeout: 60_000 }).toBeNull();
  await page.evaluate(() => {
    const s = (window as any).__s;
    s.setState({ selectedIds: [s.getState().objects[0].id], toasts: [] });
  });
  return errs;
}

/** Abre el panel con conector de clavija y devuelve el instante del clic. */
async function abrirCorte(page: Page): Promise<number> {
  const inicio = Date.now();
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  await expect(page.locator('#cut-axis')).toBeVisible();
  return inicio;
}

/** Repara desde el panel y devuelve el instante en que terminó la reparación. */
async function repararEnElPanel(page: Page): Promise<number> {
  await page.getByTestId('cut-check-repair').click();
  await expect.poll(() => estado(page, (s) => s.busyOperation), { timeout: 10_000, intervals: [20] }).toBe('repair');
  await expect.poll(() => estado(page, (s) => s.busyOperation), { timeout: 60_000, intervals: [50] }).toBeNull();
  return Date.now();
}

/** Mide la mayor pausa del hilo de la interfaz entre una llamada y la siguiente. */
const medirPausas = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    let antes = performance.now();
    w.__pausa = 0;
    clearInterval(w.__reloj);
    w.__reloj = setInterval(() => {
      const ahora = performance.now();
      w.__pausa = Math.max(w.__pausa, ahora - antes);
      antes = ahora;
    }, 10);
  });
const mayorPausa = (page: Page) => page.evaluate(() => (window as any).__pausa as number);

/** Espera a que la comprobación pedida por un cambio empiece y termine con el corte habilitado. */
async function esperarHabilitado(page: Page) {
  await expect(ejecutar(page)).toBeEnabled({ timeout: 60_000 });
  await expect.poll(() => estado(page, (s) => s.backgroundProgress)).toBeNull();
}

test('malla abierta: el panel dice el motivo y ofrece repararla; reparada, corta en dos piezas cerradas', async ({ page }, info) => {
  const errs = await importarBusto(page);
  const abierto = await abrirCorte(page);
  await expect(page.getByTestId('cut-check-reason')).toBeVisible({ timeout: 30_000 });
  umbral(info, 'motivo a la vista desde que se abre el panel', Date.now() - abierto, MOTIVO_MAX_MS);
  await expect(page.getByTestId('cut-check-reason')).toContainText('Reparar malla');
  await expect(page.getByText('Calculando lo que cabe en esta pieza…')).toHaveCount(0);
  await expect(ejecutar(page)).toBeDisabled();
  expect(await estado(page, (s) => s.toasts.length), 'el motivo va en el panel, sin aviso flotante').toBe(0);

  const reparada = await repararEnElPanel(page);
  await expect(ejecutar(page)).toBeEnabled({ timeout: 60_000 });
  umbral(info, 'corte habilitado desde que termina la reparación', Date.now() - reparada, HABILITAR_MAX_MS);

  for (const eje of ['x', 'z', 'y']) {
    const cambio = Date.now();
    await page.locator('#cut-axis').selectOption(eje);
    await expect(ejecutar(page)).toBeDisabled();
    await expect(ejecutar(page)).toBeEnabled({ timeout: 60_000 });
    umbral(info, `corte habilitado al cambiar al eje ${eje}`, Date.now() - cambio, HABILITAR_MAX_MS);
  }

  await ejecutar(page).click();
  await expect.poll(() => estado(page, (s) => s.objects.length), { timeout: 60_000 }).toBeGreaterThanOrEqual(2);
  const piezas: boolean[] = await estado(page, (s) => s.selectedIds.map((id: string) => s.objects.find((o: any) => o.id === id).stats.isManifold));
  expect(piezas.length).toBeGreaterThanOrEqual(2);
  expect(piezas.every(Boolean), 'todas las piezas cerradas').toBe(true);
  await expect(page.locator('#cut-axis'), 'un corte hecho cierra el panel').toHaveCount(0);
  expect(errs).toEqual([]);
});

test('la comprobación no traba la interfaz y Cancelar deja el panel usable', async ({ page }, info) => {
  await importarBusto(page);
  await abrirCorte(page);
  await expect(page.getByTestId('cut-check-repair')).toBeVisible({ timeout: 30_000 });
  await repararEnElPanel(page);
  await esperarHabilitado(page);

  await medirPausas(page);
  await page.locator('#cut-axis').selectOption('z');
  const cuadro = page.locator(CUADRO).filter({ hasText: /conectores caben/i });
  await expect(cuadro).toBeVisible({ timeout: 5_000 });
  await expect(cuadro.getByRole('button', { name: 'Cancelar' })).toBeEnabled();
  await esperarHabilitado(page);
  umbral(info, 'mayor pausa de la interfaz durante la comprobación', await mayorPausa(page), PAUSA_MAX_MS);

  await page.locator('#cut-axis').selectOption('x');
  await cuadro.getByRole('button', { name: 'Cancelar' }).click();
  await page.locator('dialog.kura-dialog-confirm[open]').getByRole('button', { name: 'Sí, cancelar' }).click();
  await expect(page.getByTestId('cut-check-cancelled')).toBeVisible();
  await expect(cuadro).toHaveCount(0);
  await expect(ejecutar(page), 'sin comprobar se puede cortar: el corte valida lo mismo').toBeEnabled();

  await page.getByTestId('cut-check-again').click();
  await expect(page.getByTestId('cut-check-cancelled')).toHaveCount(0);
  await esperarHabilitado(page);
});

test('mover el plano varias veces deja el último resultado y no interrumpe otro cálculo', async ({ page }) => {
  await importarBusto(page);
  await abrirCorte(page);
  await expect(page.getByTestId('cut-check-repair')).toBeVisible({ timeout: 30_000 });
  await repararEnElPanel(page);
  await esperarHabilitado(page);

  // Otro cálculo del Worker en curso (Orientar) mientras se mueve el plano, con pausas mayores que la espera del panel.
  await page.evaluate(() => {
    const w = window as any;
    const s = w.__s.getState();
    w.__orientar = s.analyzeOrient(s.objects[0].id).then((a: unknown) => a !== null);
  });
  const campo = page.locator('#cut-offset-number');
  for (const mm of ['1', '2', '3', '4', '5']) {
    await campo.fill(mm);
    await campo.press('Enter');
    await page.waitForTimeout(300);
  }
  expect(await page.evaluate(() => (window as any).__orientar), 'Orientar terminó con su resultado').toBe(true);
  await esperarHabilitado(page);

  // Eje «y» interno (altura): todos los conectores quedan en el plano del último desplazamiento.
  const { centros, plano } = await page.evaluate(async () => {
    const s = (window as any).__s.getState();
    const { applyTransformToMesh } = await import('/src/engine/primitives.ts' as string);
    const o = s.objects[0];
    const p = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale).positions;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 1; i < p.length; i += 3) { min = Math.min(min, p[i]); max = Math.max(max, p[i]); }
    return { centros: s.cutPreview.connectorCenters.map((c: number[]) => c[1]) as number[], plano: (min + max) / 2 + s.cutPreview.offset };
  });
  expect(await estado(page, (s) => s.cutPreview.offset)).toBe(5);
  expect(centros.length).toBeGreaterThan(0);
  for (const y of centros) expect(y).toBeCloseTo(plano, 2);
});
