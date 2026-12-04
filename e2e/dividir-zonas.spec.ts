/**
 * @file e2e/dividir-zonas.spec.ts
 * @description Recorrido principal de «Dividir por zonas» (lote 4, panel básico) con el módulo `kura.split-zones`
 * encendido por la configuración de Playwright: se importa un muñeco (STL propio generado por la prueba), Dividir ›
 * «Por zonas» › «Detectar» colorea la figura y lista las zonas; se marcan un brazo y el núcleo y «Unir»; «Cortar por
 * zonas» deja las piezas con el nombre de su zona; Ctrl+Z devuelve el original en un solo paso. A 1024 px el panel no
 * desborda. Con la capa de colores montada solo mientras el panel está abierto. Evidencia en `.eval-tmp/dividir-zonas/`.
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

test('por zonas: detectar, unir un brazo con el núcleo, cortar en 5 piezas con su zona y deshacer', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  const errs = await abrir(page);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'muneco.stl', mimeType: 'model/stl', buffer: await munecoStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  const original = await S(page, (s) => ({ id: s.objects[0].id as string, color: s.objects[0].color as string, past: s.past.length as number }));

  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  const panel = page.locator('.kura-split-panel');
  await panel.getByLabel('Cómo cortar').selectOption('zones');
  const editor = page.getByTestId('zones-editor');
  await expect(editor).toBeVisible();
  // Sin detectar, «Cortar por zonas» espera con su motivo visible.
  const cortar = page.getByRole('button', { name: 'Cortar por zonas' });
  await expect(cortar).toBeDisabled();
  await expect(editor).toContainText('Aún no hay zonas');

  await editor.getByRole('button', { name: 'Detectar' }).click();
  await expect(page.getByTestId('zones-summary')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('.kura-zones-row')).toHaveCount(6);
  // Cada zona con su casilla, color, nombre, tamaño y «Cabe»; cada frontera con su estado en texto.
  await expect(page.locator('.kura-zones-row').first()).toContainText('mm');
  await expect(page.getByTestId('zone-fit-z1')).toHaveText(/Cabe|No cabe/);
  expect(await page.getByTestId('zone-boundary').count()).toBe(5);
  await expect(page.getByTestId('zone-boundary').first()).toContainText(/Corte limpio|No es plana|Corte sucio|En ciclo/);
  // La capa de colores está en el visor y el color del objeto no cambió.
  await expect.poll(() => S(page, (s) => ({ zonas: s.objects[0].color })), { timeout: 5_000 }).toEqual({ zonas: original.color });
  await page.screenshot({ path: `${EV}/01-detectado-1024.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Unir un brazo con el núcleo: se leen las zonas con la misma lectura que usa el panel y se marcan dos que se tocan.
  const par = await S(page, async (s) => {
    const rep = (await s.executeCommand({ id: 'e2e-zonas', command: 'detect_zones', params: { objectId: s.objects[0].id } })).result;
    const nucleo = rep.zones.reduce((a: any, z: any) => (z.areaPct > a.areaPct ? z : a));
    const vecino = rep.boundaries.find((b: any) => b.zones.includes(nucleo.id)).zones.find((id: string) => id !== nucleo.id);
    return { nucleo: nucleo.id as string, brazo: vecino as string };
  });
  const filas = page.locator('.kura-zones-row');
  const casilla = (id: string) => page.locator(`.kura-zones-row[data-zone-id="${id}"] input[type="checkbox"]`);
  const unir = async () => {
    await casilla(par.nucleo).check();
    await casilla(par.brazo).check();
    await editor.getByRole('button', { name: 'Unir', exact: true }).click();
    await expect(filas).toHaveCount(5, { timeout: 60_000 });
  };
  await unir();
  // «Deshacer edición» vuelve a las 6 zonas y se vuelve a unir.
  await editor.getByRole('button', { name: 'Deshacer edición' }).click();
  await expect(filas).toHaveCount(6, { timeout: 60_000 });
  await unir();
  await page.screenshot({ path: `${EV}/02-unido-1024.png` });
  // Tema oscuro: el editor sigue legible y sin desborde horizontal.
  await page.getByRole('button', { name: /tema (oscuro|claro)/i }).first().click();
  await expect(filas.first()).toBeVisible();
  await page.screenshot({ path: `${EV}/03-unido-oscuro-1024.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: /tema (oscuro|claro)/i }).first().click();

  // Cortar: el objeto se reemplaza por una pieza por zona, con el nombre de su zona.
  await expect(cortar).toBeEnabled({ timeout: 30_000 });
  await cortar.click();
  await expect.poll(() => S(page, (s) => s.objects.filter((o: any) => o.metadata?.split).length), { timeout: 240_000 }).toBe(5);
  const nombres = await S(page, (s) => s.objects.map((o: any) => o.name as string));
  expect(nombres).toHaveLength(5);
  for (const nombre of nombres) expect(nombre).toMatch(/ · /);
  expect(await S(page, (s) => s.past.length)).toBe(original.past + 1);
  // Ctrl+Z devuelve el original en un paso.
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
  await page.keyboard.press('Control+z');
  await expect.poll(() => S(page, (s) => s.objects.map((o: any) => o.id)), { timeout: 30_000 }).toEqual([original.id]);
  expect(await S(page, (s) => s.objects[0].color)).toBe(original.color);
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});

test('por zonas: volver a dividir un brazo y corte propio en una pierna desde el panel', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1024, height: 768 });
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

  // Un brazo (largo ~64 mm, delgado) y una pierna (~38 mm de alto), por su tamaño en ejes del usuario.
  const ids = await S(page, async (s) => {
    const rep = (await s.executeCommand({ id: 'e2e-zonas', command: 'detect_zones', params: { objectId: s.objects[0].id } })).result;
    const delgadas = rep.zones.filter((z: any) => z.sizeMm[0] < 20);
    return {
      brazo: delgadas.find((z: any) => z.sizeMm[2] > 55).id as string,
      pierna: delgadas.find((z: any) => z.sizeMm[2] > 30 && z.sizeMm[2] < 45).id as string,
    };
  });
  await page.evaluate((v) => { (window as any).__ids = v; }, ids);
  const casilla = (id: string) => page.locator(`.kura-zones-row[data-zone-id="${id}"] input[type="checkbox"]`);

  // Volver a dividir el brazo: queda una zona más.
  await casilla(ids.brazo).check();
  await editor.getByRole('button', { name: 'Volver a dividir', exact: true }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(7, { timeout: 60_000 });
  // La frontera nueva cae en el codo (z 60, a ±3 mm).
  const codo = await S(page, async (s) => {
    const rep = (await s.executeCommand({ id: 'e2e-codo', command: 'detect_zones', params: {
      objectId: s.objects[0].id, edits: [{ type: 'redivide', zone: (window as any).__ids.brazo }] } })).result;
    return rep.boundaries.filter((b: any) => b.zones.every((z: string) => z.startsWith(`${(window as any).__ids.brazo}.`)))
      .map((b: any) => ({ nz: Math.abs(b.plane.normal[2]) as number, z: Math.abs(b.plane.offsetMm) as number }));
  });
  expect(codo).toHaveLength(1);
  expect(Math.abs(codo[0].z - 60)).toBeLessThanOrEqual(3);
  await editor.getByRole('button', { name: 'Deshacer edición' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 60_000 });

  // Corte propio en la pierna a z = 20: queda una zona más y la frontera usa ese plano exacto.
  await casilla(ids.pierna).check();
  await editor.getByRole('button', { name: 'Corte propio', exact: true }).click();
  const form = page.getByTestId('zone-cut-own');
  await expect(form).toBeVisible();
  const posicion = form.getByRole('spinbutton', { name: 'Posición (mm)', exact: true });
  await posicion.fill('20');
  await posicion.press('Enter');
  await form.getByRole('button', { name: 'Aplicar corte' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(7, { timeout: 60_000 });
  // La misma receta por el bus: la frontera del corte propio es el plano pedido, sin ajuste.
  const corte = await S(page, async (s) => {
    const rep = (await s.executeCommand({ id: 'e2e-corte', command: 'detect_zones', params: {
      objectId: s.objects[0].id, edits: [{ type: 'cut', zone: (window as any).__ids.pierna, axis: 'z', positionMm: 20 }] } })).result;
    return rep.boundaries.filter((b: any) => b.planeSource === 'cut').map((b: any) => ({ nz: Math.abs(b.plane.normal[2]) as number, off: Math.abs(b.plane.offsetMm) as number }));
  });
  expect(corte).toHaveLength(1);
  expect(corte[0].nz).toBeCloseTo(1, 3);
  expect(corte[0].off).toBeCloseTo(20, 3);
  await expect(page.getByTestId('zone-boundary')).toHaveCount(6);
  await page.screenshot({ path: `${EV}/04-corte-propio-1024.png` });
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});
