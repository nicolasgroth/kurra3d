/**
 * @file e2e/placas-notas.spec.ts
 * @description Notas por placa a 1024 px: crear, editar y borrar la nota con el lápiz de la tira de placas sin mover
 * ninguna pieza, un paso de Deshacer por cambio; guardar el `.kura` y reabrirlo (la nota vuelve idéntica), exportar el
 * 3MF de la escena completa e importarlo (la nota vuelve) y recuperar el borrador tras recargar.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5212/ npx playwright test e2e/placas-notas.spec.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrir } from './ux-escena-helpers';
import { agregarForma } from './agregar-helpers';
import { enlazarStores } from './store-link';

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> => page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const tira = (page: Page) => page.getByRole('region', { name: 'Placas de impresión' });
const poses = (page: Page) => S(page, (s) => s.objects.map((o: any) => [o.name, ...o.position]));
const notas = (page: Page) => S(page, (s) => s.plates.map((p: any) => [p.name, p.description ?? null]));
const pasos = (page: Page) => S(page, (s) => s.past.length);

const NOTA = 'PETG negro, 0,2 mm\n<sin soportes> & 文 🙂';
const NOTA_2 = 'Dos copias';

/** Abre el lápiz de la placa activa, escribe la nota y guarda. */
async function escribirNota(page: Page, texto: string) {
  await tira(page).getByTestId('plate-details-open').click();
  const dialogo = page.getByRole('dialog');
  const campo = dialogo.getByLabel('Descripción (opcional)');
  await campo.fill(texto);
  await dialogo.getByTestId('plate-details-save').click();
  await expect(dialogo).toHaveCount(0);
}

/** Bytes de una descarga, como lista para pasarlos a la página. */
async function bytesDe(download: import('@playwright/test').Download): Promise<number[]> {
  const chunks = await (await download.createReadStream())!.toArray();
  return chunks.map((c) => Array.from(c as Buffer)).flat();
}

test.use({ viewport: { width: 1024, height: 768 } });

test('nota de placa: crear, editar, borrar, deshacer, .kura, 3MF y borrador', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => { delete (window as any).showSaveFilePicker; (window as any).showSaveFilePicker = undefined; });
  await abrir(page);
  await agregarForma(page, 'Cubo');
  await agregarForma(page, 'Cilindro');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  const inicio = await poses(page);

  // Crear la nota en la placa implícita (una sola placa): un paso de deshacer y nada se mueve.
  let antes = await pasos(page);
  await escribirNota(page, NOTA);
  expect(await notas(page)).toEqual([['Placa 1', NOTA]]);
  expect(await pasos(page)).toBe(antes + 1);
  expect(await poses(page)).toEqual(inicio);
  await expect(tira(page).getByTestId('plate-details-open')).toHaveAttribute('title', new RegExp('PETG negro'));

  // Segunda placa con su propia nota (tira con varias placas).
  await tira(page).getByTestId('plate-add-first').click();
  await expect.poll(() => S(page, (s) => s.plates.length)).toBe(2);
  antes = await pasos(page);
  await escribirNota(page, NOTA_2);
  expect(await notas(page)).toEqual([['Placa 1', NOTA], ['Placa 2', NOTA_2]]);
  expect(await pasos(page)).toBe(antes + 1);

  // Editar: un paso; Deshacer vuelve a la nota anterior.
  antes = await pasos(page);
  await escribirNota(page, 'Tres copias');
  expect(await pasos(page)).toBe(antes + 1);
  await S(page, (s) => s.undo());
  expect(await notas(page)).toEqual([['Placa 1', NOTA], ['Placa 2', NOTA_2]]);
  expect(await pasos(page)).toBe(antes);

  // Borrar: un paso, el campo desaparece; Deshacer la devuelve.
  await escribirNota(page, '');
  expect(await notas(page)).toEqual([['Placa 1', NOTA], ['Placa 2', null]]);
  expect(await pasos(page)).toBe(antes + 1);
  await S(page, (s) => s.undo());
  expect(await notas(page)).toEqual([['Placa 1', NOTA], ['Placa 2', NOTA_2]]);
  expect(await poses(page)).toEqual(inicio);

  // Guardar el .kura (descarga en la web) y reabrirlo: la nota vuelve idéntica.
  const kura = page.waitForEvent('download');
  await page.evaluate(() => void (window as any).__s.getState().saveProject(true));
  const kuraBytes = await bytesDe(await kura);
  await page.getByRole('button', { name: 'Ya lo guardé' }).click({ timeout: 5000 }).catch(() => undefined);
  const guardadas = await notas(page);
  await S(page, (s) => s.newProject?.());
  expect(await page.evaluate(async (data) =>
    (window as any).__s.getState().openProject(async () => ({ name: 'notas.kura', bytes: new Uint8Array(data) })), kuraBytes)).toBe(true);
  expect(await notas(page)).toEqual(guardadas);
  expect(await poses(page)).toEqual(inicio);

  // 3MF de la escena completa: exportar e importar en una escena vacía devuelve las notas.
  const tres = page.waitForEvent('download');
  await page.evaluate(() => void (window as any).__s.getState().exportModel({ format: '3mf', scope: 'scene', fileName: 'notas' }));
  const tresBytes = await bytesDe(await tres);
  await S(page, (s) => s.newProject?.());
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(0);
  expect(await page.evaluate(async (data) => {
    const bytes = new Uint8Array(data);
    return (window as any).__s.getState().importModelFiles([{ name: 'notas.3mf', size: bytes.byteLength, read: async () => bytes.buffer }]);
  }, tresBytes)).toBe(true);
  await expect.poll(() => notas(page)).toEqual(guardadas);

  // Borrador de recuperación: recargar sin guardar y recuperar; la nota vuelve.
  await escribirNota(page, 'Nota del borrador');
  const conBorrador = await notas(page);
  await expect(page.locator('footer')).toContainText('Borrador local guardado', { timeout: 60_000 });
  page.on('dialog', (d) => void d.accept());
  await page.reload();
  await page.getByText('Manifold WASM Listo').waitFor({ timeout: 60_000 });
  await expect(page.getByText('Borradores locales')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Recuperar', exact: true }).first().click();
  await enlazarStores(page);
  await expect.poll(() => notas(page), { timeout: 30_000 }).toEqual(conBorrador);
  expect(await poses(page)).toEqual(inicio);

  // Sin desborde a 1024 px.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
