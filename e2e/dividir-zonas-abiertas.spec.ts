/**
 * @file e2e/dividir-zonas-abiertas.spec.ts
 * @description Recorrido de la pregunta por piezas abiertas de «Por zonas» (lote zonas-reparar-o-preguntar): con el
 * muñeco de prueba de `dividir-zonas.spec.ts` y el gancho de desarrollo que deja abierta la pieza de la zona z2 (el Worker
 * del motor se captura al crearse y recibe `kura-dev-zones-open-piece`, como `motor-memoria.spec.ts`), «Cortar por zonas»
 * no corta y muestra la pregunta con la pieza, su problema y su agujero, y queda deshabilitado con su motivo hasta responder. «No cortar» no cambia los objetos ni el
 * historial; «Cortar igual» (por teclado) entrega las piezas y muestra el aviso de pieza abierta. A 1024 px sin desborde.
 * Reutilizable con `KURA_URL`; no corre contra un build (ahí el Worker ignora el gancho). Evidencia en `.eval-tmp/dividir-zonas/`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir } from './qa25a-helpers';
import { munecoStl } from './zonasMunecoStl';

const EV = 'G:/proyectos/kura3d/.eval-tmp/dividir-zonas';
const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());

/** Antes de cargar la app: captura el Worker del motor (`name: 'kura-engine'`) para mandarle el gancho de desarrollo. */
async function capturarWorkerMotor(page: Page): Promise<void> {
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
}

/** Deja abierta (o, con `null`, cierra) la pieza de la zona en el Worker vigente. */
const forzarAbierta = (page: Page, zone: string | null) =>
  page.evaluate((z) => {
    for (const w of (window as any).__kuraWorkers as Worker[]) w.postMessage({ type: 'kura-dev-zones-open-piece', zone: z });
  }, zone);

test('por zonas con una pieza abierta: pregunta, «No cortar» no cambia nada y «Cortar igual» entrega las piezas con aviso', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  await capturarWorkerMotor(page);
  const errs = await abrir(page);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'muneco.stl', mimeType: 'model/stl', buffer: await munecoStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  await page.locator('.kura-split-panel').getByLabel('Cómo cortar').selectOption('zones');
  const editor = page.getByTestId('zones-editor');
  await editor.getByRole('button', { name: 'Detectar' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 120_000 });
  const antes = await S(page, (s) => ({ objetos: s.objects.map((o: any) => o.id as string), past: s.past.length as number }));

  await forzarAbierta(page, 'z2');
  const cortar = page.getByRole('button', { name: 'Cortar por zonas' });
  await cortar.click();
  const pregunta = page.getByTestId('zones-open-pieces');
  await expect(pregunta).toBeVisible({ timeout: 120_000 });
  // La pieza con su zona, qué pasa y el agujero mayor, en texto.
  const pieza = pregunta.getByTestId('zones-open-piece');
  await expect(pieza).toHaveCount(1);
  await expect(pieza).toContainText(/abierta.*aristas abiertas.*agujero mayor de .* mm/);
  await expect(pregunta.getByRole('button', { name: 'Cortar igual' })).toBeEnabled();
  // Mientras se pregunta, «Cortar por zonas» queda deshabilitado con su motivo a la vista.
  await expect(cortar).toBeDisabled();
  await expect(cortar).toHaveAccessibleDescription(/responde la pregunta por las piezas abiertas/);
  await page.screenshot({ path: `${EV}/abiertas-01-pregunta-1024.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // No cortó: mismos objetos y mismo historial.
  expect(await S(page, (s) => ({ objetos: s.objects.map((o: any) => o.id as string), past: s.past.length as number }))).toEqual(antes);

  // «No cortar»: cierra la pregunta y deja todo como estaba.
  await pregunta.getByRole('button', { name: 'No cortar' }).click();
  await expect(pregunta).toHaveCount(0);
  expect(await S(page, (s) => ({ objetos: s.objects.map((o: any) => o.id as string), past: s.past.length as number }))).toEqual(antes);
  await expect(page.locator('.kura-zones-row')).toHaveCount(6);
  await expect(cortar).toBeEnabled();
  await expect(cortar).not.toHaveAttribute('aria-describedby', /.+/);

  // Vuelve a cortar y responde «Cortar igual» con teclado.
  await cortar.click();
  await expect(pregunta).toBeVisible({ timeout: 120_000 });
  await pregunta.getByRole('button', { name: 'Cortar igual' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 120_000 }).toBe(6);
  expect(await S(page, (s) => s.past.length as number)).toBe(antes.past + 1);
  // El aviso de la pieza abierta llega como aviso del corte.
  await expect(page.locator('.kura-toast', { hasText: /malla abierta/ }).first()).toBeVisible({ timeout: 10_000 });
  await page.screenshot({ path: `${EV}/abiertas-02-cortado-1024.png` });

  await forzarAbierta(page, null);
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});
