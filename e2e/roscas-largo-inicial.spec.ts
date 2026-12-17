/**
 * @file e2e/roscas-largo-inicial.spec.ts
 * @description Diálogo de roscas: el largo inicial es la regla del motor (`threadDefaults`, la misma de los comandos y
 * MCP). Cambia tipo y diámetro, mira el largo propuesto (agujero M8 20 mm, tuerca M3 2,4 mm, perno M64 160 mm) y crea
 * la tuerca M3: pieza cerrada de 2,4 mm de alto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect } from '@playwright/test';
import { abrir } from './ux-escena-helpers';

test.use({ locale: 'es-CL', viewport: { width: 1280, height: 720 } });

test('roscas: el largo propuesto sigue la regla del motor y la tuerca M3 se crea cerrada', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => (window as any).__s.getState().setActiveDialog('thread'));
  const dlg = page.getByRole('dialog');
  const largo = dlg.locator('#thread-len');
  const diam = dlg.locator('#thread-diam');
  const tipo = dlg.locator('#thread-kind');

  await expect(largo).toHaveValue('20');
  await tipo.selectOption('hole');
  await expect(largo).toHaveValue('20');
  await tipo.selectOption('nut');
  await dlg.getByRole('radio', { name: /^M3 / }).click();
  await expect(largo).toHaveValue('2,4');
  await expect(largo).not.toHaveAttribute('aria-invalid', 'true');
  await tipo.selectOption('bolt');
  await diam.fill('64');
  await diam.press('Tab');
  await expect(largo).toHaveValue('160');
  await expect(largo).not.toHaveAttribute('aria-invalid', 'true');

  // De vuelta a la tuerca M3 y se crea con el largo propuesto.
  await tipo.selectOption('nut');
  await dlg.getByRole('radio', { name: /^M3 / }).click();
  await expect(largo).toHaveValue('2,4');
  await dlg.getByRole('button', { name: /Crear Rosca/ }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 30_000 }).toBe(1);
  const pieza = await page.evaluate(async () => {
    const { isMeshClosed } = await import('/src/engine/repair/meshTopology.ts');
    const o = (window as any).__s.getState().objects[0];
    const p = o.mesh.positions as Float32Array;
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
    return { cerrada: isMeshClosed(p, o.mesh.indices), alto: hi - lo, volumen: o.stats.volumeMm3 as number };
  });
  expect(pieza.cerrada).toBe(true);
  expect(pieza.alto).toBeCloseTo(2.4, 2);
  expect(pieza.volumen).toBeGreaterThan(0);
});
