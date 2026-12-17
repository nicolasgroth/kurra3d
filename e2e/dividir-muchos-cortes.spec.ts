/**
 * @file e2e/dividir-muchos-cortes.spec.ts
 * @description Recorrido de «Dividir para imprimir» con muchos cortes, solo por la interfaz: dos esferas separadas
 * (radio 30 mm, centros en x = ±40) en una cama de 40 × 40 × 40 dan 54 piezas y 53 cortes. La ejecución reutiliza el
 * corte del plan y emite todos sus avisos de avance de golpe; la barra de progreso debe aguantar la ráfaga sin
 * «Maximum update depth exceeded» (React 185). Falla ante cualquier error o aviso de consola o error de página.
 * No enlaza el store (sirve también sobre la compilación servida). Ejecuta con
 * `KURA_URL=http://127.0.0.1:5189 npx playwright test e2e/dividir-muchos-cortes.spec.ts --workers=1`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test } from '@playwright/test';

type V3 = [number, number, number];

/** Triángulos de una esfera UV cerrada (caras hacia fuera). */
function sphereTris(center: V3, r: number, seg: number, rings: number): V3[][] {
  const p = (i: number, j: number): V3 => {
    const th = (Math.PI * j) / rings;
    const ph = (2 * Math.PI * (i % seg)) / seg;
    return [center[0] + r * Math.sin(th) * Math.cos(ph), center[1] + r * Math.sin(th) * Math.sin(ph), center[2] + r * Math.cos(th)];
  };
  const tris: V3[][] = [];
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < seg; i++) {
      const a = p(i, j), b = p(i, j + 1), c = p(i + 1, j + 1), d = p(i + 1, j);
      if (j > 0) tris.push([a, b, d]);
      if (j < rings - 1) tris.push([d, b, c]);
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
    t.forEach((v, k) => v.forEach((c, a) => buf.writeFloatLE(c, o + 12 + 12 * k + 4 * a)));
  });
  return buf;
}

const ESFERAS = stl([...sphereTris([-40, 0, 30], 30, 48, 24), ...sphereTris([40, 0, 30], 30, 48, 24)]);

test('dividir dos esferas en cama de 40 mm: 54 piezas y la barra de progreso sin errores de consola', async ({ page }) => {
  test.setTimeout(300_000);
  const errs: string[] = [];
  page.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !/favicon|WebGL|GPU|GL_|THREE/i.test(m.text())) errs.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errs.push(`pageerror: ${String(e)}`));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('kura3d-language', 'es');
    } catch { /* sin almacenamiento */ }
  });
  await page.goto(process.env.KURA_URL ?? '/');
  await page.locator('.kura-app').waitFor({ timeout: 90_000 });
  await page.waitForFunction(() => /Manifold/i.test(document.body.innerText), undefined, { timeout: 90_000 });
  const discard = page.getByRole('button', { name: 'Descartar' });
  if (await discard.count()) await discard.first().click().catch(() => undefined);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles({ name: 'dos-esferas.stl', mimeType: 'model/stl', buffer: ESFERAS });
  await expect(page.getByText('dos-esferas', { exact: true }).first()).toBeVisible({ timeout: 60_000 });

  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  for (const label of ['Ancho X (mm)', 'Fondo Y (mm)', 'Alto Z (mm)']) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill('40');
    await field.press('Enter');
  }
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir).toBeEnabled({ timeout: 120_000 });
  await dividir.click();
  // La barra de la operación aparece (nombre de la operación y tiempo) y se va al terminar.
  const barra = page.locator('.kura-op-progress');
  await expect(barra).toBeVisible({ timeout: 60_000 });
  await expect(barra.locator('.kura-op-progress-time').first()).toContainText(/\d/);
  await expect(page.getByRole('treeitem', { name: /^[A-Z]\d+[a-z]?(·\d+)? · dos-esferas/ })).toHaveCount(54, { timeout: 240_000 });
  await expect(barra).toHaveCount(0, { timeout: 60_000 });
  // Margen para que un error diferido (efectos tras el último render) alcance a llegar a la consola.
  await page.waitForTimeout(1500);
  expect(errs, errs.join('\n')).toEqual([]);
});
