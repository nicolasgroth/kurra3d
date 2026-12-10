/**
 * @file e2e/dividir-astillas.spec.ts
 * @description Recorrido de «Dividir para imprimir» con una astilla que se solapa con la pieza vecina, solo por la
 * interfaz. El STL generado es una barra de 240 × 120 × 120 mm con una segunda cáscara metida en ella (un diente de
 * 40 × 1,2 × 1 mm que cruza el centro, como el pliegue de una malla que se cruza consigo misma): al cortar en dos, cada
 * mitad del diente queda como astilla bajo el umbral de descarte (35 mm³), solapada con la mitad de la barra de su lado
 * y apoyada en la otra. Se importa por el selector de archivos, se divide desde el panel y Comprobar encaje no da
 * choques ni pares justos: las astillas se descartan en vez de fundirse en la pieza vecina. No lee el estado interno.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189 npx playwright test e2e/dividir-astillas.spec.ts --workers=1`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir } from './ux4-helpers';

type V3 = [number, number, number];

/** Triángulos de una caja con las caras hacia fuera. */
function boxTris(min: V3, max: V3): V3[][] {
  const p = (i: number): V3 => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]];
  const quads = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  return quads.flatMap(([a, b, c, d]) => [[p(a), p(b), p(c)], [p(a), p(c), p(d)]]);
}

/** STL binario con varias cáscaras cerradas, sin unir. */
function stl(tris: V3[][]): Buffer {
  const buf = Buffer.alloc(84 + 50 * tris.length);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    const o = 84 + 50 * i;
    t.forEach((v, k) => v.forEach((c, a) => buf.writeFloatLE(c, o + 12 + 12 * k + 4 * a)));
  });
  return buf;
}

test('dividir una pieza con astillas solapadas: Comprobar encaje sin choques ni justos', async ({ page }) => {
  test.setTimeout(240_000);
  const errs = await abrir(page, 1024, 768);
  const archivo = stl([...boxTris([-120, -60, 0], [120, 60, 120]), ...boxTris([-20, -0.6, 59.5], [20, 0.6, 60.5])]);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles({ name: 'barra-astilla.stl', mimeType: 'model/stl', buffer: archivo });
  await expect(page.getByText('barra-astilla', { exact: true }).first()).toBeVisible({ timeout: 60_000 });

  // Dividir desde el panel: cama de 150 × 150 × 150, la barra de 240 mm se parte en dos a lo largo
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  for (const [label, v] of [['Ancho X (mm)', '150'], ['Fondo Y (mm)', '150'], ['Alto Z (mm)', '150']] as const) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill(v);
    await field.press('Enter');
  }
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir).toBeEnabled({ timeout: 60_000 });
  await dividir.click();
  await expect(page.getByRole('treeitem', { name: /^[A-Z]\d+ · barra-astilla/ })).toHaveCount(2, { timeout: 180_000 });

  // Comprobar encaje: la única pareja es la unión del corte; ningún choque ni par justo
  await (await itemAccion(page, 'Comprobar encaje…')).click();
  const panel = page.locator('#kura-inspector-panel');
  await expect(panel.getByRole('heading', { name: 'Comprobar encaje' })).toBeVisible();
  await panel.getByRole('button', { name: 'Comprobar', exact: true }).click();
  await expect(panel.getByTestId('fit-check-result')).toBeVisible({ timeout: 120_000 });
  await expect(panel.getByTestId('fit-check-count-clashes')).toHaveText('0');
  await expect(panel.getByTestId('fit-check-count-tight')).toHaveText('0');
  await expect(panel.getByTestId('fit-check-count-cutjoints')).toHaveText('1');
  await page.screenshot({ path: 'G:/proyectos/kura3d/.eval-tmp/dividir-astillas/encaje.png' });
  expect(errs, errs.join('\n')).toEqual([]);
});
