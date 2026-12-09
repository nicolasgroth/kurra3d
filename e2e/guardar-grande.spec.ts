/**
 * @file e2e/guardar-grande.spec.ts
 * @description Guardar y reabrir un proyecto grande por la interfaz, contra la compilación de producción: importa un
 * 3MF generado de 1,3 millones de triángulos en 10 piezas de dos colores (una de 1,05 millones, más de lo que el
 * `.kura` admitía por pieza), espera el borrador local (que termine o que diga por qué no), exporta el 3MF, guarda el
 * proyecto, recarga, lo reabre y vuelve a exportar: las dos exportaciones traen las mismas piezas, nombres, colores,
 * triángulos, volúmenes (tolerancia relativa 1e-6) y medidas. Sin leer el estado interno. Deja los tiempos en
 * `.eval-tmp/guardar-grande/tiempos.json`. No corre en GitHub (dura varios minutos): va en el equipo del autor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { escribir3mf, leer3mf, medir, type Malla } from './flujo-principal-helpers';

const SALIDA = join(process.cwd(), '.eval-tmp', 'guardar-grande');
const PIEZAS = 10;

/** Toro cerrado y soldado, acostado en la cama (Z ≥ 0): 2·u·v triángulos. */
function toro(u: number, v: number, radio: number, tubo: number, dx: number): Malla {
  const vertices: Malla['vertices'] = [];
  const triangulos: Malla['triangulos'] = [];
  for (let i = 0; i < u; i++) for (let j = 0; j < v; j++) {
    const a = (i / u) * Math.PI * 2, b = (j / v) * Math.PI * 2, r = radio + tubo * Math.cos(b);
    vertices.push([+(r * Math.cos(a) + dx).toFixed(4), +(r * Math.sin(a)).toFixed(4), +(tubo + tubo * Math.sin(b)).toFixed(4)]);
  }
  for (let i = 0; i < u; i++) for (let j = 0; j < v; j++) {
    const p = i * v + j, q = ((i + 1) % u) * v + j, s = i * v + ((j + 1) % v), t = ((i + 1) % u) * v + ((j + 1) % v);
    triangulos.push([p, q, s], [s, q, t]);
  }
  return { vertices, triangulos };
}

/** Una pieza de 1,05 millones de triángulos y nueve de 27 840: 1 300 560 en total, en dos colores. */
function escenaGrande(): Buffer {
  const piezas = [{ nombre: 'Grande', malla: toro(1000, 525, 40, 12, 0), color: '#202020' }];
  for (let i = 1; i < PIEZAS; i++) piezas.push({ nombre: `Chica ${i}`, malla: toro(120, 116, 10, 4, 60 + i * 30), color: i % 2 ? '#FFD400' : '#202020' });
  return escribir3mf(piezas);
}

interface Resumen { nombre: string; color: string | null; triangulos: number; volumen: number; medidas: number[] }
const resumir = (bytes: Uint8Array): Resumen[] => leer3mf(bytes).map((p) => {
  const m = medir(p.malla);
  return { nombre: p.nombre, color: p.color, triangulos: m.triangulos, volumen: m.volumen, medidas: [0, 1, 2].map((k) => m.caja.max[k] - m.caja.min[k]) };
}).sort((a, b) => a.nombre.localeCompare(b.nombre));

const pie = (page: Page) => page.getByRole('contentinfo');
const esperarObjetos = (page: Page, n: number, timeout: number) =>
  expect(pie(page).getByText(new RegExp(`^${n} objs\\b`))).toBeVisible({ timeout });

async function exportar3mf(page: Page, destino: string): Promise<Uint8Array> {
  await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
  const dlg = page.getByRole('dialog', { name: /Exportar/ });
  await expect(dlg).toBeVisible();
  await dlg.getByRole('radio', { name: /^3MF/ }).check();
  await dlg.getByRole('radio', { name: /Escena completa/ }).check();
  const descarga = page.waitForEvent('download', { timeout: 300_000 });
  await dlg.getByRole('button', { name: /^Exportar / }).click();
  await (await descarga).saveAs(destino);
  await expect(dlg).toHaveCount(0, { timeout: 60_000 });
  return new Uint8Array(readFileSync(destino));
}

test('un proyecto de 1,3 millones de triángulos se guarda, se recarga, se reabre y exporta igual', async ({ page }, info) => {
  test.setTimeout(900_000);
  mkdirSync(SALIDA, { recursive: true });
  const ms: Record<string, number | string> = { corrida: info.repeatEachIndex };
  const paso = async <T>(nombre: string, fn: () => Promise<T>): Promise<T> => {
    const t0 = Date.now();
    try { return await fn(); } finally { ms[nombre] = Date.now() - t0; }
  };
  const errores: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  page.on('pageerror', (e) => errores.push(e.message));
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(process.env.KURA_URL!);
  await expect(pie(page).getByText('Manifold WASM Listo')).toBeVisible({ timeout: 90_000 });

  await paso('importar', async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
    await (await chooser).setFiles({ name: 'grande.3mf', mimeType: 'model/3mf', buffer: escenaGrande() });
    await esperarObjetos(page, PIEZAS, 300_000);
  });
  // La escena cabe en un archivo de proyecto: no hay aviso de límite.
  await expect(page.getByTestId('project-file-limit')).toHaveCount(0);

  // Borrador local: termina (guardado) o dice por qué no; nunca queda «guardando» sin fin.
  await paso('borrador', async () => {
    const listo = pie(page).getByText('Borrador local guardado');
    const falla = page.getByTestId('recovery-unavailable');
    await expect(listo.or(falla)).toBeVisible({ timeout: 240_000 });
    ms.borradorResultado = (await falla.count()) ? `no disponible: ${(await falla.textContent()) ?? ''}` : 'guardado';
  });

  const antes = await paso('exportar antes', () => exportar3mf(page, join(SALIDA, `antes-${info.repeatEachIndex}.3mf`)));
  const kura = join(SALIDA, `grande-${info.repeatEachIndex}.kura`);
  await paso('guardar', async () => {
    await page.getByRole('button', { name: /^Proyecto/ }).first().click();
    const descarga = page.waitForEvent('download', { timeout: 120_000 });
    await page.getByRole('button', { name: 'Guardar proyecto', exact: true }).click();
    const d = await descarga;
    expect(d.suggestedFilename()).toMatch(/\.kura$/);
    await d.saveAs(kura);
  });
  ms.kuraMB = +(readFileSync(kura).length / 1e6).toFixed(1);
  await page.getByRole('button', { name: 'Ya lo guardé', exact: true }).click();
  await expect(page.locator('#kura-inspector-panel')).not.toContainText('Cambios sin guardar');

  await paso('recargar', async () => {
    await page.reload({ timeout: 120_000 });
    await expect(pie(page).getByText('Manifold WASM Listo')).toBeVisible({ timeout: 120_000 });
    // Si quedó un borrador (se escribe aparte del guardado), la oferta de recuperarlo puede llegar un momento después:
    // se espera un poco, se descarta y se confirma («Descartar borrador», no se puede deshacer).
    const descartar = page.getByRole('button', { name: 'Descartar', exact: true }).first();
    if (await descartar.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
      await descartar.click();
      const confirmar = page.getByRole('dialog', { name: 'Descartar borrador' });
      if (await confirmar.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
        await confirmar.getByRole('button', { name: 'Descartar', exact: true }).click();
      }
    }
    await esperarObjetos(page, 0, 60_000);
  });
  await paso('reabrir', async () => {
    await page.getByRole('button', { name: /^Proyecto/ }).first().click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('panel-project-file').getByRole('button', { name: 'Abrir proyecto…', exact: true }).click();
    await (await chooser).setFiles(kura);
    await esperarObjetos(page, PIEZAS, 300_000);
  });
  await page.keyboard.press('Escape');
  const despues = await paso('exportar después', () => exportar3mf(page, join(SALIDA, `despues-${info.repeatEachIndex}.3mf`)));

  appendFileSync(join(SALIDA, 'tiempos.json'), `${JSON.stringify(ms)}\n`);
  const a = resumir(antes), b = resumir(despues);
  expect(a).toHaveLength(PIEZAS);
  expect(a.reduce((s, p) => s + p.triangulos, 0)).toBeGreaterThanOrEqual(1_300_000);
  expect(b.map((p) => [p.nombre, p.color, p.triangulos])).toEqual(a.map((p) => [p.nombre, p.color, p.triangulos]));
  b.forEach((p, i) => {
    expect(Math.abs(p.volumen - a[i].volumen) / a[i].volumen).toBeLessThan(1e-6);
    p.medidas.forEach((m, k) => expect(m).toBeCloseTo(a[i].medidas[k], 4));
  });
  expect(errores).toEqual([]);
});
