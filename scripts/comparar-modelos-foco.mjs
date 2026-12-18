/**
 * @file scripts/comparar-modelos-foco.mjs
 * @description Compara los recuentos de importación y exportación de Foco y Clásico.
 * Compara importación y Deshacer por la UI de producción, sin ganchos del motor.
 * node scripts/comparar-modelos-foco.mjs [--vuelta] <carpeta o archivos STL/3MF>
 * --vuelta contrasta también los bytes exportados por los dos diseños y los recuentos al reabrir.
 * No compara los bytes de la descarga con el original. Importar puede cambiar orientación y origen.
 * KURA_URL debe apuntar a una copia local de Kurra. La escena de cada caso es privada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const roundTrip = args.includes('--vuelta');
const url = new URL(process.env.KURA_URL || 'http://127.0.0.1:5290/');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol)) {
  throw Error('Las muestras solo se abren en el editor local.');
}
const files = new Set();
for (const arg of args.filter(arg => arg !== '--vuelta')) {
  const path = resolve(arg);
  if ((await stat(path)).isDirectory()) {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      if (entry.isFile() && /\.(stl|3mf)$/i.test(entry.name)) files.add(join(path, entry.name));
    }
  } else if (/\.(stl|3mf)$/i.test(path)) files.add(path);
}
if (!files.size) throw Error('Indica una carpeta que contenga STL o 3MF, o archivos individuales.');
const root = fileURLToPath(new URL('../output/playwright/', import.meta.url));
await mkdir(root, { recursive: true });
const output = await mkdtemp(join(root, 'paridad-'));
const rows = [];
const browser = await chromium.launch();

async function load(context, mode, file) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(30_000);
  const target = new URL(url);
  target.searchParams.set('foco', mode === 'Foco' ? '1' : '0');
  await page.goto(target.href);
  // Impide enviar muestras si una URL local lleva a otra aplicación.
  if (new URL(page.url()).origin !== url.origin) throw Error('El origen del editor cambió.');
  await page.getByText(/Manifold WASM Listo/).first().waitFor({ timeout: 60_000 });
  const other = mode === 'Foco' ? 'Clásico' : 'Foco';
  await page.getByRole('button', { name: 'Cambiar al diseño ' + other }).waitFor();
  const status = page.getByTestId('status-count');
  await status.filter({ hasText: /^0 / }).waitFor();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click(),
  ]);
  const start = performance.now();
  await chooser.setFiles(file, { timeout: 90_000 });
  await status.filter({ hasText: /^[1-9]/ }).waitFor({ timeout: 90_000 });
  // Dos cuadros después del contador. No es una medición de FPS ni de GPU.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  const ms = Math.round(performance.now() - start);
  const summary = await status.getAttribute('title');
  // El título contiene los totales sin el redondeo a millones que usa el texto visible.
  const counts = summary?.match(/[\d.]*\d/g)?.map(n => Number(n.replaceAll('.', '')));
  if (!counts || counts.length !== 4 || counts.some(n => !Number.isFinite(n))) {
    throw Error('No se pudo leer el contador de objetos y triángulos de la interfaz.');
  }
  const [visibleObjects, objects, visibleTriangles, triangles] = counts;
  return { page, errors, status, ms, counts: { visibleObjects, objects, visibleTriangles, triangles } };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function sha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

async function check(file, mode, index, row) {
  const options = { locale: 'es-CL', viewport: { width: 1280, height: 800 } };
  const context = await browser.newContext(options);
  const ext = extname(file).toLowerCase();
  const copy = join(output, String(index) + '-' + mode + ext);
  try {
    const { page, status, errors, ms, counts } = await load(context, mode, file);
    Object.assign(row, { counts, ms });
    if (roundTrip) {
      await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
      const dialog = page.getByRole('dialog').last();
      await dialog.getByRole('radio', { name: ext === '.3mf' ? /^3MF/ : /^STL/ }).check();
      await dialog.getByRole('radio', { name: /Escena completa/ }).check();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 90_000 }),
        dialog.getByRole('button', { name: /^Exportar / }).click(),
      ]);
      await download.saveAs(copy);
      row.sha256 = await sha256(copy);
      if (await dialog.isVisible()) await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click();
    await status.filter({ hasText: /^0 / }).waitFor();
    row.undo = true;
    if (errors.length) throw Error(errors.join(' · '));
  } finally {
    await context.close();
  }
  if (!roundTrip) return;
  const fresh = await browser.newContext(options);
  try {
    const { counts, errors } = await load(fresh, mode, copy);
    row.reopened = counts;
    if (errors.length) throw Error(errors.join(' · '));
    if (!same(row.counts, counts)) throw Error('La reimportación cambió los recuentos.');
  } finally {
    await fresh.close();
  }
}

console.log(output);
try {
  let index = 0;
  for (const file of files) {
    const pair = { name: basename(file), bytes: (await stat(file)).size };
    // Un modelo a la vez. Alternar el orden reduce el sesgo por calentamiento.
    for (const mode of index % 2 ? ['Foco', 'Clásico'] : ['Clásico', 'Foco']) {
      const row = pair[mode] = {};
      try {
        await check(file, mode, index, row);
      } catch (error) {
        row.error = String(error).slice(0, 500);
      }
    }
    const a = pair['Clásico'], b = pair.Foco;
    pair.scope = roundTrip ? 'recuentos, Deshacer, bytes exportados y recuentos al reabrir' : 'recuentos y Deshacer';
    const countsMatch = !a.error && !b.error && a.undo && b.undo && same(a.counts, b.counts);
    if (roundTrip) pair.sameExport = Boolean(a.sha256 && a.sha256 === b.sha256);
    pair.ok = Boolean(countsMatch && (!roundTrip || pair.sameExport));
    if (!pair.ok) process.exitCode = 1;
    rows.push(pair);
    await writeFile(join(output, 'resultados.json'), JSON.stringify(rows, null, 2) + '\n');
    console.log(++index, pair.ok ? 'OK' : 'REVISAR', pair.name, pair.scope, a.ms, b.ms, a.error || b.error || '');
  }
} finally {
  await browser.close();
}
