/**
 * @file e2e/simplificar-tope-volumen.spec.ts
 * @description Tope de volumen de la regla destructiva de Simplificar (10 %, decisión del autor del 6-dic-2026), en
 * la app web: la esfera por defecto al 15 % «Por cantidad» cambiaría el volumen −16 %; desde el panel se aplica la
 * versión segura (128 triángulos, −8,3 %) con el motivo y su tope, y por comando con `onDestructive: 'block'` se
 * rechaza sin tocar la pieza ni el historial.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir, clavesCrudas, cmd, libre, pasos, seleccionar } from './qa25a-helpers';
import { SIMPLIFY_DESTRUCTIVE_LIMITS } from '../src/engine/simplify/simplifyTypes';

/** El tope de volumen sale de la única fuente; en el informe se escribe con coma decimal y un decimal opcional. */
const V_MAX = SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct;
const V_MAX_TEXTO = String(V_MAX).replace('.', ',');

const tris = (page: Page, id: string) =>
  page.evaluate((i) => (window as any).__s.getState().objects.find((o: any) => o.id === i).stats.triangles as number, id);
const sec = (page: Page) => page.locator('.kura-simplify-section');

test('esfera al 15 % desde el panel: pasa el tope de volumen, se aplica la versión segura con el motivo y el tope', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const errs = await abrir(page);
  const s = await cmd(page, 'create_primitive', { type: 'sphere', radius: 25, name: 'Esfera' });
  await seleccionar(page, [s.id]);
  const t0 = await tris(page, s.id);
  await (await itemAccion(page, 'Simplificar…')).click();
  await expect(sec(page)).toBeVisible();
  await sec(page).locator('select').first().selectOption('target');
  const pct = sec(page).getByRole('spinbutton', { name: 'Conservar (%)' });
  await pct.fill('15');
  await pct.blur();
  const p0 = await pasos(page);
  await sec(page).getByRole('button', { name: /^Simplificar/ }).click();
  await libre(page);
  await expect(page.getByTestId('simplify-safe-applied')).toBeVisible({ timeout: 30_000 });
  expect(await tris(page, s.id)).toBe(128);
  expect(await pasos(page)).toBe(p0 + 1);
  const texto = (await page.getByTestId('simplify-report').innerText()).replace(/\s+/g, ' ');
  expect(texto).toMatch(/Se aplicó la versión segura: 128 triángulos\. Lo pedido dejaba 76 y cambiaba demasiado la forma\./);
  expect(texto).toMatch(new RegExp(`El volumen cambiaba [−-]?15,8 % \\(tope ${V_MAX_TEXTO}(,0)? %\\)\\.`));
  expect(await clavesCrudas(page, '.kura-simplify-section')).toEqual([]);
  await page.keyboard.press('Control+z');
  expect(await tris(page, s.id)).toBe(t0);
  expect(errs, errs.join('\n')).toEqual([]);
});

test('el mismo pedido por comando: por defecto la misma segura; con «block» se rechaza sin tocar pieza ni historial', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page);
  const s = await cmd(page, 'create_primitive', { type: 'sphere', radius: 25, name: 'Esfera' });
  const t0 = await tris(page, s.id);
  const p0 = await pasos(page);
  const blocked = await cmd(page, 'simplify_mesh', { id: s.id, mode: 'target', targetPercent: 15, onDestructive: 'block' });
  await libre(page);
  expect(blocked).toMatchObject({ applied: false, appliedVariant: 'none', destructive: ['volume_changed'] });
  expect(Math.abs(blocked.volumeChangePct)).toBeGreaterThan(V_MAX);
  expect(await tris(page, s.id)).toBe(t0);
  expect(await pasos(page)).toBe(p0);
  const safe = await cmd(page, 'simplify_mesh', { id: s.id, mode: 'target', targetPercent: 15 });
  await libre(page);
  expect(safe).toMatchObject({ applied: true, appliedVariant: 'safe', trianglesAfter: 128 });
  expect(Math.abs(safe.volumeChangePct)).toBeLessThanOrEqual(V_MAX);
  expect(await tris(page, s.id)).toBe(128);
  expect(await pasos(page)).toBe(p0 + 1);
  expect(errs, errs.join('\n')).toEqual([]);
});
