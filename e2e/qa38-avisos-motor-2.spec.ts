/**
 * @file e2e/qa38-avisos-motor-2.spec.ts
 * @description Avisos que decían algo falso, por la interfaz real: Separar da el volumen del cruce en la unidad elegida;
 * el informe de imprimibilidad nombra la cama y queda desactualizado, con botón, si esa cama cambia; el volumen dice que
 * no se pudo comprobar si el Worker falla; y «Crear cubo de ejemplo» avisa si se rechaza, también sin motivo, y sigue
 * sirviendo. El informe no desaparece al deshacer un cambio de cama ni al agregar una placa, y con «Estudio libre» no
 * inventa una cama.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir, crear } from './ux4-helpers';

const panelDe = (page: Page) => page.locator('#kura-inspector-panel');

/** Dos cubos de 10 mm cruzados y combinados sin unir (360 mm³ en común), seleccionados. */
async function cubosCruzados(page: Page): Promise<void> {
  const ids = [await crear(page, 'box', { width: 10, height: 10, depth: 10 }, [0, 0, 0]), await crear(page, 'box', { width: 10, height: 10, depth: 10 }, [5, 1, 2])];
  await page.evaluate((all) => {
    const s = (window as any).__s.getState();
    s.selectObject(s.combineObjects(all, 'Cubos').id, false);
  }, ids);
}

/** Textos de los mensajes que muestra la app, visibles o ya en el histórico. */
const mensajes = (page: Page) => page.evaluate(() => {
  const s = (window as any).__s.getState();
  return [...s.toasts, ...(s.toastHistory ?? [])].map((x: any) => x.text as string);
});

test('Separar con centímetros elegidos: el aviso del cruce dice 0,36 cm³, no 360 mm³', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  await page.evaluate(() => (window as any).__s.setState({ unitSystem: 'cm' }));
  await cubosCruzados(page);
  await expect(panelDe(page).getByTestId('inspector-volume')).toContainText('1,64 cm³', { timeout: 30_000 });
  await (await itemAccion(page, 'Separar piezas sueltas')).click();
  await expect.poll(() => mensajes(page), { timeout: 30_000 }).toContain('2 partes se cruzan: juntas suman 0,36 cm³ más que el modelo.');
  expect((await mensajes(page)).join(' ')).not.toContain('360 mm³');
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Imprimibilidad: nombra la cama aunque quepa; al cambiarla queda desactualizado y «Volver a revisar» mide la nueva', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  await page.evaluate(() => (window as any).__s.getState().setPrinterProfile('generic-300'));
  await crear(page, 'box', { width: 250, height: 20, depth: 20 }, [0, 0, 0]);
  await (await itemAccion(page, 'Revisar si se puede imprimir')).click();
  const panel = panelDe(page);
  await panel.getByRole('button', { name: 'Revisar si se puede imprimir', exact: true }).and(page.locator(':not(.kura-op-icon)')).click();
  const informe = page.locator('#kura-print-report');
  const cama = informe.getByTestId('print-report-bed');
  const aviso = informe.getByTestId('print-report-outdated');
  await expect(cama).toContainText('300 mm × 300 mm', { timeout: 30_000 });
  await expect(informe).not.toContainText('Excede cama');
  await expect(aviso).toHaveCount(0);

  await page.evaluate(() => (window as any).__s.getState().setPrinterProfile('generic-220'));
  await expect(aviso).toContainText('La cama cambió después de esta revisión');
  await expect(aviso).toContainText('220 mm × 220 mm');
  await expect(cama).toContainText('300 mm × 300 mm');

  await aviso.getByRole('button', { name: 'Volver a revisar' }).click();
  await expect(aviso).toHaveCount(0, { timeout: 30_000 });
  await expect(cama).toContainText('220 mm × 220 mm');
  await expect(informe).toContainText('Excede cama');
  await expect(informe).toBeFocused();
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Imprimibilidad: deshacer un cambio de cama y agregar una placa no ocultan el informe; «Estudio libre» no mide contra 400 mm', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  const store = (accion: string, ...args: unknown[]) => page.evaluate(([a, rest]) => (window as any).__s.getState()[a as string](...(rest as unknown[])), [accion, args] as const);
  await store('setPrinterProfile', 'free-studio');
  await crear(page, 'box', { width: 500, height: 20, depth: 20 }, [0, 0, 0]);
  await (await itemAccion(page, 'Revisar si se puede imprimir')).click();
  await panelDe(page).getByRole('button', { name: 'Revisar si se puede imprimir', exact: true }).and(page.locator(':not(.kura-op-icon)')).click();
  const informe = page.locator('#kura-print-report');
  const cama = informe.getByTestId('print-report-bed');
  const aviso = informe.getByTestId('print-report-outdated');
  await expect(cama).toHaveText('Medida contra la cama: Estudio 3D Libre (Sin límites de cama)', { timeout: 30_000 });
  await expect(informe).not.toContainText('Excede cama');

  await store('createPlate');
  await page.evaluate(() => { const s = (window as any).__s.getState(); s.selectObject(s.objects[0].id, false); });
  await expect(cama).toBeVisible();
  await expect(aviso).toHaveCount(0);

  await page.evaluate(() => { const s = (window as any).__s.getState(); s.setPlateBed(s.objects[0].plateRef, { name: 'Chica', widthMm: 80, depthMm: 90, heightMm: 95 }); });
  await expect(aviso).toContainText('Chica (80 mm × 90 mm × 95 mm)');
  await page.keyboard.press('Control+z');
  await expect(aviso).toHaveCount(0);
  await expect(cama).toContainText('Sin límites de cama');
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Volumen con el Worker caído: aproximado y «no se pudo comprobar», sin afirmar un cruce', async ({ page }) => {
  test.setTimeout(120_000);
  await abrir(page, 1024, 768);
  await page.evaluate(() => {
    // Desde aquí todo Worker nuevo o ya creado deja de responder con un error.
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...args: any[]) {
      if (JSON.stringify(args[0], (_k, v) => (ArrayBuffer.isView(v) ? undefined : v))?.includes('realVolume')) throw new Error('Worker caído');
      return (post as any).apply(this, args);
    } as typeof post;
  });
  await cubosCruzados(page);
  const volumen = panelDe(page).getByTestId('inspector-volume');
  await expect(volumen.getByTestId('real-volume-note')).toHaveText('Volumen aproximado: no se pudo comprobar si este modelo tiene partes que se cruzan', { timeout: 30_000 });
  await expect(volumen.getByTestId('real-volume-approx')).toBeVisible();
  await expect(volumen).toContainText('2.000 mm³');
});

test('Crear cubo de ejemplo: un rechazo avisa con el motivo y el botón sigue sirviendo', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  await page.evaluate(() => {
    const store = (window as any).__s;
    const original = store.getState().createPrimitive;
    store.setState({ createPrimitive: async () => { store.setState({ createPrimitive: original }); throw undefined; } });
  });
  const boton = page.getByRole('button', { name: 'Crear cubo de ejemplo' });
  await boton.click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().toasts.filter((x: any) => x.kind === 'error').map((x: any) => x.text)))
    .toEqual(['Error: La operación no se completó y no dio un motivo.']);
  await expect(boton).toBeEnabled();
  await boton.click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 30_000 }).toBe(1);
  expect(errs, errs.join('\n')).toEqual([]);
});
