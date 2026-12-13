/**
 * @file e2e/dividir-cascaras-cruzadas.spec.ts
 * @description Recorrido de «Dividir para imprimir» con un modelo cuyas cáscaras se cruzan, solo por la interfaz: un STL
 * generado con dos esferas de radio 30 mm metidas una en otra sin unir (caso a de
 * `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`). Se importa por el selector de archivos, se divide con cama de 40 mm,
 * se ve en el centro de mensajes el aviso de que las partes que se cruzaban se unieron antes de dividir y Comprobar
 * encaje no da choques.
 * No lee el estado interno.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189 npx playwright test e2e/dividir-cascaras-cruzadas.spec.ts --workers=1`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir } from './ux4-helpers';

type V3 = [number, number, number];

/** Triángulos de una esfera UV cerrada (caras hacia fuera). */
function sphereTris(r: number, c: V3, seg = 48, rings = 24): V3[][] {
  const p = (i: number, j: number): V3 => {
    const th = (Math.PI * i) / rings;
    const ph = (2 * Math.PI * j) / seg;
    return [c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.sin(th) * Math.sin(ph), c[2] + r * Math.cos(th)];
  };
  const tris: V3[][] = [];
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = p(i, j), b = p(i + 1, j), cc = p(i + 1, j + 1), d = p(i, j + 1);
      if (i > 0) tris.push([a, b, d]);
      if (i < rings - 1) tris.push([b, cc, d]);
    }
  }
  return tris;
}

/** STL binario con varias cáscaras cerradas, sin unir. */
function stl(tris: V3[][]): Buffer {
  const buf = Buffer.alloc(84 + 50 * tris.length);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    const o = 84 + 50 * i;
    t.forEach((v, k) => v.forEach((x, a) => buf.writeFloatLE(x, o + 12 + 12 * k + 4 * a)));
  });
  return buf;
}

test('dividir dos esferas que se cruzan: aviso de que se unieron y Comprobar encaje sin choques', async ({ page }) => {
  test.setTimeout(300_000);
  const nombre = 'esferas-cruzadas';
  const errs = await abrir(page, 1024, 768);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles({
    name: `${nombre}.stl`, mimeType: 'model/stl', buffer: stl([...sphereTris(30, [0, 0, 30]), ...sphereTris(30, [22, 12, 38])]),
  });
  await expect(page.getByText(nombre, { exact: true }).first()).toBeVisible({ timeout: 60_000 });

  // Dividir desde el panel con cama de 40 × 40 × 40
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  for (const label of ['Ancho X (mm)', 'Fondo Y (mm)', 'Alto Z (mm)']) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill('40');
    await field.press('Enter');
  }
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir).toBeEnabled({ timeout: 120_000 });
  await dividir.click();
  const piezas = page.getByRole('treeitem', { name: new RegExp(`^[A-Z]\\d+[a-z]?(·\\d+)? · ${nombre}`) });
  await expect(piezas.first()).toBeVisible({ timeout: 240_000 });
  expect(await piezas.count()).toBeGreaterThan(1);
  // El aviso del informe (centro de mensajes): las dos partes se cruzaban y se unieron antes de dividir
  await page.getByRole('button', { name: /mensajes? informativos?$/ }).click();
  const historial = page.getByRole('dialog', { name: 'Información' });
  await expect(historial.getByText(/2 partes del modelo se cruzaban entre sí y se unieron antes de dividir/).first()).toBeVisible();
  await page.keyboard.press('Escape');

  // Comprobar encaje: ningún choque
  await (await itemAccion(page, 'Comprobar encaje…')).click();
  const panel = page.locator('#kura-inspector-panel');
  await expect(panel.getByRole('heading', { name: 'Comprobar encaje' })).toBeVisible();
  await panel.getByRole('button', { name: 'Comprobar', exact: true }).click();
  await expect(panel.getByTestId('fit-check-result')).toBeVisible({ timeout: 180_000 });
  await expect(panel.getByTestId('fit-check-count-clashes')).toHaveText('0');
  await page.screenshot({ path: `G:/proyectos/kura3d/.eval-tmp/volumen-cascaras/${nombre}.png` });
  expect(errs, errs.join('\n')).toEqual([]);
});
