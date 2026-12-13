/**
 * @file e2e/reparar-cascaras-cruzadas.spec.ts
 * @description Reparar y dividir un modelo válido con dos partes cerradas que se cruzan (consulta 39): un STL con dos
 * esferas de radio 30 mm metidas una en otra sin unir. El diagnóstico del inspector no las marca con normales
 * invertidas, «Reparar malla» no cambia el modelo (avisa que no había nada que reparar y el volumen queda igual) y
 * Dividir en cama de 40 mm, sin conectores ni marcas, entrega piezas cuyo volumen sumado es el de la unión de las dos esferas
 * (calculado en la página con Manifold, sin el código de Dividir).
 * Con una de las esferas al revés (sin reparar), Dividir entrega solo la esfera buena entera, el aviso de la parte al
 * revés queda a la vista sin abrir el centro de mensajes y no sale el de diferencia de volumen.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189 npx playwright test e2e/reparar-cascaras-cruzadas.spec.ts --workers=1`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { sphereTris, stl } from './esferas-stl-helpers';
import { abrir } from './ux4-helpers';

const NOMBRE = 'esferas-validas';

/** Id, volumen del inspector (estadísticas) y triángulos del objeto importado. */
const objeto = (page: Page) => page.evaluate((name) => {
  const o = (window as any).__s.getState().objects.find((x: any) => x.name === name);
  return o ? { id: o.id as string, volume: o.stats.volumeMm3 as number, triangles: o.stats.triangles as number } : null;
}, NOMBRE);

/** Volumen real: las cáscaras del objeto unidas con Manifold (`decompose` + `union`), sin pasar por Dividir. */
const volumenReal = (page: Page, id: string) => page.evaluate(async (objectId) => {
  const { initManifoldEngine, meshDataToManifold } = await import('/src/engine/manifoldKernel.ts');
  const w = await initManifoldEngine();
  const o = (window as any).__s.getState().objects.find((x: any) => x.id === objectId);
  const m = meshDataToManifold(w, o.mesh);
  const parts = m.decompose();
  const u = w.Manifold.union(parts);
  const v = u.volume();
  for (const x of [m, u, ...parts]) x.delete();
  return v;
}, id);

/** Importa un STL generado por el selector de archivos y espera a verlo en el árbol. */
async function importar(page: Page, nombre: string, buffer: Buffer): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles({ name: `${nombre}.stl`, mimeType: 'model/stl', buffer });
  await expect(page.getByText(nombre, { exact: true }).first()).toBeVisible({ timeout: 60_000 });
}

/** Divide el objeto seleccionado con cama de 40 × 40 × 40, sin conectores ni marcas; devuelve el volumen sumado de las piezas. */
async function dividirEn40(page: Page, nombre: string): Promise<number> {
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  for (const label of ['Ancho X (mm)', 'Fondo Y (mm)', 'Alto Z (mm)']) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill('40');
    await field.press('Enter');
  }
  await page.getByLabel('Tipo de conector', { exact: true }).selectOption('none');
  // Sin marcas grabadas: el grabado le quita volumen a cada pieza
  await page.locator('summary').filter({ hasText: 'Marcas' }).first().click();
  await page.getByRole('combobox', { name: 'Marcas', exact: true }).selectOption('none');
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir).toBeEnabled({ timeout: 120_000 });
  await dividir.click();
  const piezas = page.getByRole('treeitem', { name: new RegExp(`^[A-Z]\\d+[a-z]?(·\\d+)? · ${nombre}`) });
  await expect(piezas.first()).toBeVisible({ timeout: 240_000 });
  return page.evaluate(() => (window as any).__s.getState().objects
    .filter((o: any) => o.metadata?.split).reduce((s: number, o: any) => s + o.stats.volumeMm3, 0) as number);
}

test('dos esferas que se cruzan: el diagnóstico no las da por invertidas, Reparar no las cambia y Dividir suma el volumen real', async ({ page }) => {
  test.setTimeout(300_000);
  const errs = await abrir(page, 1024, 768);
  await importar(page, NOMBRE, stl([...sphereTris(30, [0, 0, 30]), ...sphereTris(30, [22, 12, 38])]));
  await expect.poll(() => objeto(page), { timeout: 60_000 }).not.toBeNull();
  const antes = (await objeto(page))!;
  const real = await volumenReal(page, antes.id);
  // Dos esferas enteras suman más que su unión: el modelo de verdad se cruza
  expect(antes.volume).toBeGreaterThan(real * 1.2);

  // Inspector: malla cerrada y el diagnóstico (el mismo que muestra el panel de análisis) sin cáscaras invertidas
  const insp = page.getByRole('complementary', { name: 'Inspector' });
  await expect(insp.getByTestId('mesh-status').locator('.kura-badge-ok')).toHaveText('Cerrada');
  const diag = await page.evaluate(async (id) => {
    const s = (window as any).__s;
    await s.getState().diagnoseObjectMesh(id, { highlight: false });
    const d = s.getState().meshDiagnosis?.diagnosis;
    return d ? { inverted: d.invertedShells as number, clean: d.clean as boolean, shells: d.shells as number } : null;
  }, antes.id);
  expect(diag).toEqual({ inverted: 0, clean: true, shells: 2 });
  await expect(page.getByText('Normales incoherentes o invertidas')).toHaveCount(0);

  // Reparar malla desde el menú del objeto: no había nada que reparar y el volumen no cambia
  await page.locator('[role=treeitem]', { hasText: NOMBRE }).click({ button: 'right', position: { x: 60, y: 20 } });
  await page.getByRole('menuitem', { name: 'Malla', exact: true }).click();
  await page.getByRole('menuitem', { name: /Reparar malla/ }).click();
  // El aviso informativo queda en el centro de mensajes
  await page.getByRole('button', { name: /mensajes? informativos?$/ }).click();
  const mensajes = page.getByRole('dialog', { name: 'Información' });
  await expect(mensajes.getByText('La malla ya era un sólido cerrado: no hubo nada que reparar.').first()).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('Escape');
  const despues = (await objeto(page))!;
  expect(despues.volume).toBeCloseTo(antes.volume, 3);
  expect(despues.triangles).toBe(antes.triangles);

  // Dividir con cama de 40 × 40 × 40, sin conectores ni marcas: las piezas suman el volumen de la unión
  const suma = await dividirEn40(page, NOMBRE);
  expect(Math.abs(suma - real) / real).toBeLessThan(0.005);
  await page.getByRole('button', { name: /mensajes? informativos?$/ }).click();
  const historial = page.getByRole('dialog', { name: 'Información' });
  await expect(historial.getByText(/2 partes del modelo se cruzaban entre sí y se unieron antes de dividir/).first()).toBeVisible();
  await expect(historial.getByText(/al revés/)).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(errs, errs.join('\n')).toEqual([]);
});

test('con una de las dos esferas al revés: Dividir avisa a la vista y las piezas son la esfera buena entera', async ({ page }) => {
  test.setTimeout(300_000);
  const nombre = 'esferas-una-al-reves';
  const errs = await abrir(page, 1024, 768);
  const alReves = sphereTris(30, [22, 12, 38]).map((t) => [t[0], t[2], t[1]]);
  await importar(page, nombre, stl([...sphereTris(30, [0, 0, 30]), ...alReves]));
  const buena = await page.evaluate(async () => {
    const { initManifoldEngine, meshDataToManifold } = await import('/src/engine/manifoldKernel.ts');
    const w = await initManifoldEngine();
    const o = (window as any).__s.getState().objects[0];
    const parts = meshDataToManifold(w, o.mesh).decompose();
    const v = Math.max(...parts.map((p: any) => p.volume()));
    for (const p of parts) p.delete();
    return v;
  });
  const suma = await dividirEn40(page, nombre);
  expect(Math.abs(suma - buena) / buena).toBeLessThan(0.005);
  // El aviso de la parte al revés se ve sin abrir el centro de mensajes; el de diferencia de volumen no aparece
  await expect(page.getByText('1 parte del modelo está al revés (con las caras hacia dentro) y no se incluyó en las piezas. Repara la malla y vuelve a dividir.').first()).toBeVisible();
  await expect(page.getByText(/Las piezas rearmadas difieren del original/)).toHaveCount(0);
  expect(errs, errs.join('\n')).toEqual([]);
});
