/**
 * @file e2e/simplificar-reloj-cancelar.spec.ts
 * @description Reloj y Cancelar de Simplificar «Por tolerancia» con una malla generada pesada (sin modelos de terceros),
 * en la vista previa y al aplicar: se ve el tiempo transcurrido que avanza, la fase cambia, Cancelar está a la vista
 * y, con el botón y con Escape, la app queda libre en menos de 5 s con la pieza igual y sin un paso de Deshacer.
 * `KURA_TRIS` fija los triángulos de la malla (por defecto 400 000).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir, pasos, seleccionar } from './qa25a-helpers';
import { esferaRuidosaPorTriangulos } from './simplificarMallaGenerada';

const TRIS = Number(process.env.KURA_TRIS ?? 400_000);
const LIBRE_MAX_MS = 5000;

const estado = (page: Page, id: string) =>
  page.evaluate((i) => {
    const s = (window as any).__s.getState();
    const o = s.objects.find((x: any) => x.id === i);
    const p: Float32Array | number[] = o.mesh.positions;
    let h = 0;
    for (let k = 0; k < p.length; k += Math.max(1, Math.floor(p.length / 5000))) h = (h * 31 + Math.round(p[k] * 1000)) | 0;
    return { tris: o.mesh.indices.length / 3, hash: h, objetos: s.objects.length, pasos: s.past.length };
  }, id);

const libre = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__s.getState();
    return s.busyOperation === null && s.simplifyPreview?.status !== 'computing';
  });

async function importarMalla(page: Page): Promise<string> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles({ name: 'esfera-ruidosa.stl', mimeType: 'model/stl', buffer: esferaRuidosaPorTriangulos(TRIS) });
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 180_000 }).toBeGreaterThan(0);
  await expect.poll(() => libre(page), { timeout: 180_000 }).toBe(true);
  return page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
}

for (const via of ['vista previa', 'aplicar'] as const) {
  test(`Simplificar por tolerancia (${via}): reloj que avanza, Cancelar a la vista, botón y Escape dejan la pieza igual`, async ({ page }) => {
    test.setTimeout(600_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const errs = await abrir(page);
    const id = await importarMalla(page);
    await seleccionar(page, [id]);
    const antes = await estado(page, id);
    expect(antes.tris).toBeGreaterThan(TRIS * 0.9);

    await (await itemAccion(page, 'Simplificar…')).click();
    const sec = page.locator('.kura-simplify-section');
    await expect(sec).toBeVisible();
    await sec.locator('select').first().selectOption('tolerance');
    const campo = sec.getByRole('spinbutton').first();
    await campo.fill('0.05');
    await campo.blur();
    const lanzar = via === 'vista previa' ? sec.getByTestId('simplify-preview') : sec.getByTestId('simplify-run');
    const prefijo = via === 'vista previa' ? 'simplify-preview' : 'simplify-apply';

    for (const como of ['botón', 'Escape'] as const) {
      await lanzar.click();
      // Reloj: el texto de tiempo transcurrido está a la vista y cambia con los segundos.
      const reloj = via === 'vista previa' ? page.getByTestId('simplify-preview-estimate') : page.locator('.kura-op-progress-time');
      await expect(reloj).toBeVisible({ timeout: 15_000 });
      const t1 = await reloj.innerText();
      await expect.poll(() => reloj.innerText(), { timeout: 10_000 }).not.toBe(t1);
      // Avanza: el motor informa una fase.
      await expect.poll(() => page.evaluate((v) => {
        const s = (window as any).__s.getState();
        return v === 'vista previa' ? s.simplifyPreview?.phase : s.busyProgress?.phase;
      }, via), { timeout: 60_000 }).not.toBeNull();
      await expect(page.getByTestId(`${prefijo}-phase`)).toBeVisible();
      // Cancelar a la vista (en el panel y, al aplicar, también en la barra del visor).
      const cancelar = page.getByTestId(`${prefijo}-cancel`);
      await expect(cancelar).toBeVisible();
      if (via === 'aplicar') await expect(page.locator('.kura-op-progress').getByRole('button', { name: 'Cancelar' })).toBeVisible();

      if (como === 'botón') await cancelar.click();
      else await page.keyboard.press('Escape');
      // Cancelar pregunta «¿Cancelar …?» (ajuste por defecto): la operación sigue hasta confirmar; los segundos cuentan desde ahí.
      const pregunta = page.locator('dialog.kura-dialog-confirm[open]');
      await expect(pregunta).toBeVisible({ timeout: 5000 });
      await pregunta.getByRole('button', { name: 'Sí, cancelar' }).click();
      const t0 = Date.now();
      await expect.poll(() => libre(page), { timeout: LIBRE_MAX_MS }).toBe(true);
      expect(Date.now() - t0).toBeLessThan(LIBRE_MAX_MS + 1000);

      expect(await estado(page, id), `pieza tras cancelar con ${como}`).toEqual(antes);
      expect(await pasos(page)).toBe(antes.pasos);
      await expect(page.locator('.kura-simplify-section')).toBeVisible();
    }
    expect(errs.filter((e) => !/AbortError|cancel/i.test(e)), errs.join('\n')).toEqual([]);
  });
}
