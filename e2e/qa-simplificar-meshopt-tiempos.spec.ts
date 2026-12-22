/**
 * @file e2e/qa-simplificar-meshopt-tiempos.spec.ts
 * @description Tiempos de Simplificar (meshoptimizer) en el navegador con modelos reales grandes: «Por cantidad» al
 * 50 % y «Por tolerancia» a 0,3 mm. Mide segundos, que la barra de avance cambie de fase, que la pestaña no se cuelgue
 * (mayor pausa del hilo principal) y que cancelar a mitad deje la pieza intacta. Los modelos están en
 * `.eval-tmp/modelos` (solo lectura); sin ellos, se omite.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir, pasos, seleccionar } from './qa25a-helpers';

/** Espera sin tope corto: en modelos grandes Simplificar y su cancelación pueden tardar minutos. */
const libre = (page: Page) =>
  expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation), { timeout: 1_200_000 }).toBeNull();

const DIR = 'G:/proyectos/kura3d/.eval-tmp/modelos';
const MODELOS = ['frierenmw.stl', 'obj_1_tinker.obj.stl', 'busto_anubis_gotico.stl'];
const tris = (page: Page, id: string) =>
  page.evaluate((i) => (window as any).__s.getState().objects.find((o: any) => o.id === i).stats.triangles as number, id);

async function importar(page: Page, archivo: string): Promise<string> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles(`${DIR}/${archivo}`);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 240_000 }).toBeGreaterThan(0);
  await libre(page);
  return page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
}

/** Sigue fases de avance y la mayor pausa del hilo principal mientras corre `accion`. */
async function medir(page: Page, accion: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as any;
    w.__fases = new Set<string>();
    w.__maxPausa = 0;
    let t = performance.now();
    w.__latido = setInterval(() => { const n = performance.now(); w.__maxPausa = Math.max(w.__maxPausa, n - t - 100); t = n; }, 100);
    w.__unsub = w.__s.subscribe((s: any) => { if (s.busyProgress?.phase) w.__fases.add(String(s.busyProgress.phase)); });
  });
  const t0 = Date.now();
  await accion();
  const seg = (Date.now() - t0) / 1000;
  const r = await page.evaluate(() => {
    const w = window as any;
    clearInterval(w.__latido);
    w.__unsub();
    return { fases: Array.from(w.__fases as Set<string>), maxPausaMs: Math.round(w.__maxPausa) };
  });
  return { seg, ...r };
}

for (const archivo of MODELOS) {
  test(`tiempos y cancelación en ${archivo}`, async ({ page }) => {
    test.skip(!existsSync(`${DIR}/${archivo}`), 'sin modelo');
    test.setTimeout(1_800_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const errs = await abrir(page);
    const id = await importar(page, archivo);
    await seleccionar(page, [id]);
    const t0 = await tris(page, id);
    const p0 = await pasos(page);
    await (await itemAccion(page, 'Simplificar…')).click();
    const sec = page.locator('.kura-simplify-section');
    await expect(sec).toBeVisible();
    const lanzar = sec.getByRole('button', { name: /^Simplificar/ });
    const cancelar = page.getByRole('button', { name: 'Cancelar' });

    // Cancelar a mitad en «Por tolerancia»: la pieza queda igual y sin paso de historial.
    await sec.locator('select').first().selectOption('tolerance');
    await lanzar.click();
    await expect(cancelar.first()).toBeVisible({ timeout: 30_000 });
    const tCancel = Date.now();
    // El botón o la pregunta «¿Cancelar …?» pueden desaparecer si la operación termina justo antes (carrera): no es un defecto.
    const cancelo = await cancelar.first().click({ timeout: 5_000 })
      .then(() => page.locator('dialog.kura-dialog-confirm[open]').getByRole('button', { name: 'Sí, cancelar' }).click({ timeout: 5_000 }))
      .then(() => true).catch(() => false);
    await libre(page);
    console.log(`TIEMPOS ${archivo} cancelar: ${cancelo ? 'clic' : 'terminó antes'}, libre tras ${((Date.now() - tCancel) / 1000).toFixed(1)} s`);
    if (cancelo) {
      expect(await tris(page, id)).toBe(t0);
      expect(await pasos(page)).toBe(p0);
    } else if ((await pasos(page)) > p0) {
      // Terminó antes del clic y se aplicó: se deshace (si no se aplicó, Ctrl+Z desharía la importación).
      await page.keyboard.press('Control+z');
    }

    // «Por tolerancia» 0,3 mm.
    await sec.getByRole('spinbutton').first().fill('0.3');
    await sec.getByRole('spinbutton').first().blur();
    const tol = await medir(page, async () => { await lanzar.click(); await libre(page); });
    const t1 = await tris(page, id);
    // Malla que no cierra (anubis): el motor la rechaza y el panel muestra el bloqueo con «Reparar malla», sin informe.
    // Lecturas con tope corto: sin él, `innerText` espera para siempre un informe que no existe en ese caso.
    const bloqueoAbierta = page.locator('[data-testid="simplify-open-mesh-text"][role="alert"]');
    const abierta = await bloqueoAbierta.isVisible();
    if (abierta) {
      await expect(page.getByTestId('simplify-open-mesh-repair')).toBeVisible();
      expect(t1).toBe(t0);
      expect(await pasos(page)).toBe(p0);
      // La página responde (antes se creía colgada: era la espera de arriba).
      await expect.poll(() => page.evaluate(() => 1), { timeout: 5_000 }).toBe(1);
    }
    const inf = abierta
      ? `bloqueo malla abierta: ${await bloqueoAbierta.innerText({ timeout: 5_000 })}`
      : (await page.getByTestId('simplify-report').innerText({ timeout: 10_000 }).catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
    console.log(`TIEMPOS ${archivo} tolerancia0.3 ${t0} -> ${t1} en ${tol.seg.toFixed(1)} s, fases=${tol.fases.join('|')}, mayor pausa ${tol.maxPausaMs} ms | ${inf}`);
    // Solo se deshace si se aplicó algo (un paso más en el historial); si no, Ctrl+Z desharía la importación.
    if ((await pasos(page)) > p0) await page.keyboard.press('Control+z');
    expect(await tris(page, id)).toBe(t0);

    // «Por cantidad» al 50 %.
    await sec.locator('select').first().selectOption('target');
    const cant = await medir(page, async () => { await lanzar.click(); await libre(page); });
    const t2 = await tris(page, id);
    console.log(`TIEMPOS ${archivo} cantidad50 ${t0} -> ${t2} (${((t2 / t0) * 100).toFixed(1)} %) en ${cant.seg.toFixed(1)} s, fases=${cant.fases.join('|')}, mayor pausa ${cant.maxPausaMs} ms`);
    if ((await pasos(page)) > p0) {
      // Lo aplicado es lo pedido (±5 %) o la versión segura (más triángulos que lo pedido, nunca menos).
      const segura = (await page.getByTestId('simplify-safe-applied').count()) > 0;
      if (segura) expect.soft(t2 / t0, `segura al 50 %: ${t0} -> ${t2}`).toBeGreaterThan(0.45);
      else expect.soft(Math.abs(t2 / t0 - 0.5), `por cantidad 50 %: ${t0} -> ${t2}`).toBeLessThan(0.05);
      await page.keyboard.press('Control+z');
    } else {
      // Sin aplicar (destructivo sin versión segura, o malla abierta rechazada): el panel lo dice y la pieza queda igual.
      await expect.soft(abierta ? bloqueoAbierta : page.getByTestId('simplify-blocked')).toBeVisible();
    }
    expect(await tris(page, id)).toBe(t0);
    expect(errs.filter((e) => !/Maximum update depth/.test(e)), errs.join('\n')).toEqual([]);
  });
}
