/**
 * @file e2e/foco-espejar.spec.ts
 * @description Comprueba el espejo por eje y su reversión en ambos diseños.
 * Ejecutar con KURA_URL del editor de desarrollo, primero ?foco=1 y luego ?foco=0.
 * Usa la misma pieza, ejes de usuario y controles visibles en los dos diseños.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { abrir, importarStl, stlCubes } from './ux-escena-helpers';

async function snapshot(page: Page) {
  return page.evaluate(() => {
    const s = (window as any).__s.getState();
    const o = s.objects[0];
    return {
      positions: Array.from(o.mesh.positions as Float32Array),
      indices: Array.from(o.mesh.indices as Uint32Array),
      scale: o.scale, history: s.past.length,
    };
  });
}

test('Escalar a 1024 px permite espejar por cada eje de usuario y deshacer', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await abrir(page);
  // Una sola malla con una distribución asimétrica en todos los planos.
  const stl = stlCubes([[-12, 0, 0], [15, 23, 8], [4, 12, -15]], 6);
  await importarStl(page, 'ejes.stl', stl);
  await expect(page.getByTestId('status-count')).toHaveText(/^1 /);
  const before = await snapshot(page);
  await page.keyboard.press('s');
  const foco = new URL(page.url()).searchParams.get('foco') === '1';
  const panel = foco ? page.getByTestId('foco-transform') : page.locator('#kura-inspector-panel');
  await expect(panel).toBeVisible();
  if (foco) {
    const mirror = panel.getByRole('group', { name: 'Espejar malla' });
    await expect(mirror.getByText('Espejar malla', { exact: true })).toBeVisible();
    await expect(mirror.getByRole('button')).toHaveCount(3);
  }

  // La altura de la escena interna se guarda en Y. La interfaz la presenta en Z.
  for (const [axis, component] of [['X', 0], ['Y', 2], ['Z', 1]] as const) {
    const button = panel.getByTitle('Espejar ' + axis, { exact: true });
    await expect(button).toBeEnabled();
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport({ ratio: 0.95 });
    await button.click();
    const after = await snapshot(page);
    expect(after.history).toBe(before.history + 1);
    expect(after.scale).toEqual(before.scale);
    // Al apoyarse sobre la cama, la malla se refleja en el centro de sus límites locales.
    const coords = before.positions.filter((_, i) => i % 3 === component);
    const twiceCenter = Math.max(...coords) + Math.min(...coords);
    expect(after.positions).toHaveLength(before.positions.length);
    before.positions.forEach((v, i) => {
      expect(after.positions[i]).toBeCloseTo(i % 3 === component ? twiceCenter - v : v, 5);
    });
    await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click();
    expect(await snapshot(page)).toEqual(before);
  }
});
