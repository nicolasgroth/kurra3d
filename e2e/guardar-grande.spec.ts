/**
 * @file e2e/guardar-grande.spec.ts
 * @description Guardar y reabrir proyectos grandes por la interfaz, contra la compilación de producción, sin leer el
 * estado interno. (1) Importa un 3MF generado de 1,3 millones de triángulos en 10 piezas de dos colores (una de 1,05
 * millones, más de lo que el `.kura` admitía por pieza), las reparte en varias placas, espera el borrador local (que
 * termine o que diga por qué no), exporta el 3MF con todas las placas, guarda el proyecto, recarga, lo reabre y vuelve a
 * exportar: las dos exportaciones traen las mismas piezas, nombres, colores, placas, triángulos, volúmenes (tolerancia
 * relativa 1e-6) y medidas. (2) Una placa de 2,7 millones de triángulos que se pinta trazo a trazo (cada trazo queda en
 * el historial del archivo como una malla nueva de la pieza) hasta que el historial ya no cabe entero en un `.kura`: el
 * aviso de modelo grande sale una sola vez con los pasos que guardará el archivo, el aviso de «no cabe» del pie no
 * aparece (lo que no cabe es el historial, no la escena), guardar funciona y dice cuántos pasos conservó, y al reabrir
 * el proyecto se puede deshacer. Deja los tiempos en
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

/**
 * Una pieza de 1,05 millones de triángulos y nueve de 27 840: 1 300 560 en total, en dos colores. Cada una mide unos
 * 120 mm, así que en cualquier cama de 150 a 350 mm Repartir necesita más de una placa.
 */
function escenaGrande(): Buffer {
  const piezas = [{ nombre: 'Grande', malla: toro(1000, 525, 48, 12, 0), color: '#202020' }];
  for (let i = 1; i < PIEZAS; i++) piezas.push({ nombre: `Chica ${i}`, malla: toro(120, 116, 50, 8, i * 130), color: i % 2 ? '#FFD400' : '#202020' });
  return escribir3mf(piezas);
}

/**
 * Placa cerrada de 140 × 140 × 2 mm con caras arriba y abajo en rejilla de n × n (aristas de 0,17 mm, más cortas que el
 * pincel: un trazo solo cambia colores, no la malla) y paredes de una franja: 4·n² + 8·n triángulos.
 */
function placa(n: number, lado = 140, alto = 2): Malla {
  const vertices: Malla['vertices'] = [];
  const triangulos: Malla['triangulos'] = [];
  const paso = lado / n, fila = n + 1;
  for (const z of [0, alto]) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) vertices.push([+(i * paso).toFixed(4), +(j * paso).toFixed(4), z]);
  const v = (cara: number, i: number, j: number) => cara * fila * fila + j * fila + i;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    triangulos.push([v(0, i, j), v(0, i, j + 1), v(0, i + 1, j)], [v(0, i + 1, j), v(0, i, j + 1), v(0, i + 1, j + 1)]);
    triangulos.push([v(1, i, j), v(1, i + 1, j), v(1, i, j + 1)], [v(1, i + 1, j), v(1, i + 1, j + 1), v(1, i, j + 1)]);
  }
  // Borde de la rejilla en sentido antihorario visto desde arriba; cada tramo une abajo (0) con arriba (1).
  const borde: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) borde.push([i, 0]);
  for (let j = 0; j < n; j++) borde.push([n, j]);
  for (let i = n; i > 0; i--) borde.push([i, n]);
  for (let j = n; j > 0; j--) borde.push([0, j]);
  borde.forEach(([i, j], k) => {
    const [i2, j2] = borde[(k + 1) % borde.length];
    triangulos.push([v(0, i, j), v(0, i2, j2), v(1, i2, j2)], [v(0, i, j), v(1, i2, j2), v(1, i, j)]);
  });
  return { vertices, triangulos };
}

interface Resumen { nombre: string; color: string | null; placa: number | null; triangulos: number; volumen: number; medidas: number[] }
const resumir = (bytes: Uint8Array): Resumen[] => leer3mf(bytes).map((p) => {
  const m = medir(p.malla);
  return {
    nombre: p.nombre, color: p.color, placa: p.placa, triangulos: m.triangulos, volumen: m.volumen,
    medidas: [0, 1, 2].map((k) => m.caja.max[k] - m.caja.min[k]),
  };
}).sort((a, b) => a.nombre.localeCompare(b.nombre));

const pie = (page: Page) => page.getByRole('contentinfo');

async function paleta(page: Page, buscar: string, opcion: RegExp): Promise<void> {
  await page.keyboard.press('Control+K');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill(buscar);
  await page.getByRole('listbox', { name: 'Resultados' }).getByRole('option', { name: opcion }).first().click();
}

/** Repartir en placas desde la paleta, con todas las piezas. */
async function repartir(page: Page, piezas: number): Promise<void> {
  await paleta(page, 'Repartir en placas', /Repartir en placas…/);
  const panel = page.getByRole('dialog', { name: 'Repartir en placas' });
  await expect(panel).toBeVisible();
  await panel.getByTestId('arrange-scope-all').check();
  await expect(panel.getByTestId('arrange-preview')).toHaveAttribute('data-status', 'ready', { timeout: 120_000 });
  await expect(panel.getByTestId('arrange-summary')).toContainText(`${piezas} piezas colocadas`);
  await expect(panel.getByTestId('arrange-unplaced')).toHaveCount(0);
  await panel.getByTestId('arrange-apply').click();
  await expect(panel).toHaveCount(0, { timeout: 120_000 });
}
const esperarObjetos = (page: Page, n: number, timeout: number) =>
  expect(pie(page).getByText(new RegExp(`^${n} objs\\b`))).toBeVisible({ timeout });

/** Exporta la escena completa en un solo 3MF con todas las placas (la escena tiene varias). */
async function exportar3mf(page: Page, destino: string): Promise<Uint8Array> {
  await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
  const dlg = page.getByRole('dialog', { name: /Exportar/ });
  await expect(dlg).toBeVisible();
  await dlg.getByRole('radio', { name: /^3MF/ }).check();
  await dlg.getByRole('radio', { name: /Escena completa/ }).check();
  await expect(dlg.getByText(/^Piezas en \d+ placas$/)).toBeVisible();
  await dlg.getByRole('radio', { name: /Un 3MF con todas las placas/ }).check();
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
    await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
    await (await chooser).setFiles({ name: 'grande.3mf', mimeType: 'model/3mf', buffer: escenaGrande() });
    await esperarObjetos(page, PIEZAS, 300_000);
  });
  // La escena cabe en un archivo de proyecto: no hay aviso de límite.
  await expect(page.getByTestId('project-file-limit')).toHaveCount(0);
  await paso('repartir', () => repartir(page, PIEZAS));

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
  // Repartidas en más de una placa, y cada pieza vuelve en la suya.
  expect(new Set(a.map((p) => p.placa)).size).toBeGreaterThan(1);
  expect(b.map((p) => [p.nombre, p.color, p.placa, p.triangulos])).toEqual(a.map((p) => [p.nombre, p.color, p.placa, p.triangulos]));
  b.forEach((p, i) => {
    expect(Math.abs(p.volumen - a[i].volumen) / a[i].volumen).toBeLessThan(1e-6);
    p.medidas.forEach((m, k) => expect(m).toBeCloseTo(a[i].medidas[k], 4));
  });
  expect(errores).toEqual([]);
});

test('un modelo grande pintado avisa una vez, se guarda con los últimos pasos que caben y se reabre', async ({ page }) => {
  // Sin GPU cada trazo sobre 2,7 millones tarda casi un minuto: más holgura que la primera prueba.
  test.setTimeout(1_800_000);
  mkdirSync(SALIDA, { recursive: true });
  const ms: Record<string, number | string> = { prueba: 'historial que no cabe' };
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(process.env.KURA_URL!);
  await expect(pie(page).getByText('Manifold WASM Listo')).toBeVisible({ timeout: 90_000 });

  // 2 696 160 triángulos: en el archivo caben la escena y seis trazos (cada uno cuenta la pieza entera; tope total 4 ×
  // lo importable), así que desde el séptimo el archivo guarda solo los seis más recientes.
  const t0 = Date.now();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles({ name: 'placa.3mf', mimeType: 'model/3mf', buffer: escribir3mf([{ nombre: 'Placa', malla: placa(820), color: '#202020' }]) });
  await esperarObjetos(page, 1, 300_000);
  ms.importar = Date.now() - t0;
  const limite = page.getByTestId('project-file-limit');
  const grande = page.getByText('Modelo grande: el archivo del proyecto guardará solo los últimos 6 pasos de Deshacer. En esta sesión el historial sigue completo.', { exact: true });
  await expect(limite).toHaveCount(0);
  // El aviso de modelo pesado de la importación (con «Simplificar…») queda a la vista hasta cerrarlo, y un informativo no
  // lo desplaza (va al centro de mensajes): se cierra, como haría quien sigue trabajando.
  const cerrar = page.locator('.kura-toast-stack').getByRole('button', { name: 'Cerrar', exact: true });
  if (await cerrar.first().isVisible()) await cerrar.first().click();

  await page.locator('.kura-viewbar').getByRole('button', { name: 'Vista superior', exact: true }).click();
  await page.getByRole('button', { name: 'Pintar', exact: true }).first().click();
  const lienzo = await page.locator('canvas').first().boundingBox();
  if (!lienzo) throw new Error('sin lienzo del visor');
  const cx = lienzo.x + lienzo.width / 2, cy = lienzo.y + lienzo.height / 2;
  // Trazos cortos en puntos distintos de la cara de arriba (cada uno pinta caras nuevas).
  const trazar = async (n: number) => {
    const x = cx - 70 + (n % 8) * 20, y = cy - 30 + Math.floor(n / 8) * 30;
    await page.mouse.move(x - 3, y);
    await page.mouse.down();
    await page.mouse.move(x + 3, y, { steps: 3 });
    await page.mouse.up();
  };
  let trazos = 0;
  let visto = false;
  const t1 = Date.now();
  // Sin GPU cada trazo detiene la página varios segundos y el informativo se cierra solo: se anota apenas se ve.
  const aparece = (timeout: number) => grande.waitFor({ state: 'visible', timeout }).then(() => true, () => false);
  while (trazos < 14 && !visto) {
    await trazar(trazos++);
    visto = await aparece(20_000);
  }
  ms.trazos = trazos;
  ms.hastaElAviso = Date.now() - t1;
  // Sale apenas el historial deja de caber entero (el séptimo trazo), con los 6 pasos que guardará el archivo; el pie
  // no dice «no cabe».
  expect(visto).toBe(true);
  expect(trazos).toBe(7);
  await expect(limite).toHaveCount(0);
  // Un trazo más en el mismo proyecto: el aviso no vuelve a salir.
  await expect(grande).toHaveCount(0, { timeout: 60_000 });
  await trazar(trazos++);
  expect(await aparece(15_000)).toBe(false);
  await expect(limite).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Guardar funciona (descarga web) y dice cuántos pasos de Deshacer conservó.
  const kura = join(SALIDA, 'pintada.kura');
  await page.getByRole('button', { name: /^Proyecto/ }).first().click();
  const descarga = page.waitForEvent('download', { timeout: 300_000 });
  const t2 = Date.now();
  await page.getByRole('button', { name: 'Guardar proyecto', exact: true }).click();
  await (await descarga).saveAs(kura);
  ms.guardar = Date.now() - t2;
  // El aviso es largo: a la vista sale resumido y el texto completo se lee en Mensajes (lo que abre «Ver detalle»).
  await page.getByTestId('toast-center').getByRole('button', { name: /informativo/ }).click();
  const mensajes = page.getByRole('dialog', { name: 'Información' });
  await expect(mensajes.getByText(/Se conservaron los últimos 6 pasos de Deshacer; los anteriores no caben en el archivo\./).first()).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press('Escape');
  await expect(mensajes).toHaveCount(0);
  ms.kuraMB = +(readFileSync(kura).length / 1e6).toFixed(1);
  await page.getByRole('button', { name: 'Ya lo guardé', exact: true }).click();

  // Al reabrir: la escena completa y pasos de Deshacer.
  await page.reload({ timeout: 120_000 });
  await expect(pie(page).getByText('Manifold WASM Listo')).toBeVisible({ timeout: 120_000 });
  const descartar = page.getByRole('button', { name: 'Descartar', exact: true }).first();
  if (await descartar.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
    await descartar.click();
    const confirmar = page.getByRole('dialog', { name: 'Descartar borrador' });
    if (await confirmar.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
      await confirmar.getByRole('button', { name: 'Descartar', exact: true }).click();
    }
  }
  await esperarObjetos(page, 0, 60_000);
  const t3 = Date.now();
  await page.getByRole('button', { name: /^Proyecto/ }).first().click();
  const abrir = page.waitForEvent('filechooser');
  await page.getByTestId('panel-project-file').getByRole('button', { name: 'Abrir proyecto…', exact: true }).click();
  await (await abrir).setFiles(kura);
  await esperarObjetos(page, 1, 300_000);
  ms.reabrir = Date.now() - t3;
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Deshacer$/ }).first()).toBeEnabled();
  await expect(limite).toHaveCount(0);
  appendFileSync(join(SALIDA, 'tiempos.json'), `${JSON.stringify(ms)}\n`);
  expect(errores).toEqual([]);
});
