/**
 * @file e2e/reparar-quitar-diminutos.spec.ts
 * @description Letrero de 200 mm con 60 puntos cerrados de 1,5 mm (malla generada en la prueba), a 1024 px: el estado
 * «Malla» dice «Cerrada» y «60 cuerpos sueltos diminutos» con el botón «Quitar diminutos»; al pulsarlo el aviso dice que
 * quitó 60 y la malla queda en 12 triángulos; Deshacer devuelve los 60 puntos. Ejecuta con
 * `KURA_URL=… npx playwright test e2e/reparar-quitar-diminutos.spec.ts` (sin KURA_URL levanta Vite en 5212).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrirInspectorCompleto } from './foco-paneles';
import { abrir, importarStl } from './ux-escena-helpers';

/** STL ASCII con una caja por elemento (centro y lados en mm). */
function stlBoxes(list: Array<{ c: number[]; s: number[] }>): string {
  const L = ['solid letrero'];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    for (const tri of [[a, b, c], [a, c, d]]) {
      L.push('facet normal 0 0 0', 'outer loop');
      for (const v of tri) L.push(`vertex ${v[0]} ${v[1]} ${v[2]}`);
      L.push('endloop', 'endfacet');
    }
  };
  for (const { c, s } of list) {
    const p = (x: number, y: number, z: number) => [c[0] + (x * s[0]) / 2, c[1] + (y * s[1]) / 2, c[2] + (z * s[2]) / 2];
    quad(p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), p(1, -1, -1));
    quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1));
    quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1));
    quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1));
    quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1));
    quad(p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1));
  }
  L.push('endsolid letrero');
  return L.join('\n');
}

/** Base de 200 × 60 × 3 mm y 60 puntos de 1,5 mm metidos 0,5 mm en ella. */
function letrero(): string {
  const list = [{ c: [0, 0, 1.5], s: [200, 60, 3] }];
  for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) list.push({ c: [-82.5 + i * 15, -20 + j * 10, 3.25], s: [1.5, 1.5, 1.5] });
  return stlBoxes(list);
}

const triangulos = (page: Page) =>
  page.evaluate(() => (window as unknown as { __s: { getState: () => { objects: Array<{ stats: { triangles: number } }> } } }).__s.getState().objects[0]?.stats.triangles);

test('letrero: «Quitar diminutos» quita los 60 puntos, lo avisa y Deshacer los devuelve', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await abrir(page);
  await importarStl(page, 'letrero.stl', letrero());
  await expect.poll(() => triangulos(page), { timeout: 30000 }).toBe(61 * 12);
  await abrirInspectorCompleto(page);
  const status = page.getByTestId('mesh-status');
  await expect(status).toContainText('Cerrada', { timeout: 30000 });
  const note = status.getByTestId('tiny-shells-note');
  await expect(note).toContainText('60 cuerpos sueltos diminutos', { timeout: 30000 });
  const boton = note.getByRole('button', { name: 'Quitar diminutos' });
  await boton.scrollIntoViewIfNeeded();
  await expect(boton).toBeVisible();
  await boton.click();
  await expect(page.locator('.kura-toast', { hasText: '60 cuerpos sueltos diminutos quitados' }).first()).toBeVisible({ timeout: 30000 });
  await expect.poll(() => triangulos(page)).toBe(12);
  await expect(status.getByTestId('tiny-shells-note')).toHaveCount(0);
  await page.getByRole('button', { name: 'Deshacer' }).first().click();
  await expect.poll(() => triangulos(page)).toBe(61 * 12);
  await expect(status.getByTestId('tiny-shells-note')).toContainText('60 cuerpos sueltos diminutos', { timeout: 30000 });
});
