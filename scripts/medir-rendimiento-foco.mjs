/**
 * node scripts/medir-rendimiento-foco.mjs [--foco-primero] <archivo.stl> [archivo.3mf ...]
 * Una instancia de Chrome por modelo y diseño, dos aperturas por instancia tras Deshacer.
 * KURA_URL apunta a una compilación local. En Windows registra también memoria de procesos.
 * @license AGPL-3.0-or-later
 */
import { chromium } from 'playwright';
import { mkdir, mkdtemp, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryProbe } from './foco-memoria.mjs';

const url = new URL(process.env.KURA_URL ?? 'http://127.0.0.1:5192/');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol)) {
  throw Error('Indica el editor local en KURA_URL.');
}
const args = process.argv.slice(2);
const firstFoco = args.includes('--foco-primero');
const files = [...new Set(args.filter(arg => arg !== '--foco-primero').map(file => resolve(file)))];
if (!files.length) throw Error('Indica al menos un STL o 3MF.');
for (const file of files) {
  if (!/\.(stl|3mf)$/i.test(file) || !(await stat(file)).isFile()) throw Error('Se espera un archivo STL o 3MF.');
}

const root = fileURLToPath(new URL('../output/playwright/', import.meta.url));
await mkdir(root, { recursive: true });
const dir = await mkdtemp(join(root, 'rendimiento-'));
const report = { started: new Date().toISOString(), platform: process.platform, firstFoco, results: [] };
console.log(dir);

// Corre dentro de la página, sin modificar el estado ni el renderizador. El segundo
// cuadro tras el contador es una aproximación visual, no la confirmación de la GPU.
function watchFrames() {
  const start = performance.now();
  let last = start, maxGapMs = 0, over100 = 0, frames = 0, counterMs = null, extra = 0;
  const data = { result: null };
  function tick() {
    const now = performance.now(), gap = now - last;
    last = now;
    maxGapMs = Math.max(maxGapMs, Math.round(gap));
    if (gap >= 100) over100++;
    frames++;
    if (counterMs === null) {
      const count = document.querySelector('[data-testid="status-count"]');
      if (/^[1-9]/.test(count?.textContent?.trim())) counterMs = Math.round(now - start);
    } else if (++extra === 2) {
      data.result = { counterMs, twoFramesMs: Math.round(now - start), maxGapMs, over100, frames };
      return;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  return data;
}

const twoFrames = page => page.evaluate(() =>
  new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))));
const elapsed = start => Math.round(performance.now() - start);

async function run(page, file, probe) {
  const status = page.getByTestId('status-count');
  await status.filter({ hasText: /^0 / }).waitFor();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click(),
  ]);
  if (new URL(page.url()).origin !== url.origin) throw Error('El origen del editor cambió.');
  const finish = await probe?.begin();
  let memory, metrics, counts;
  try {
    const watch = await page.evaluateHandle(watchFrames);
    await chooser.setFiles(file, { timeout: 120_000 });
    await page.waitForFunction(data => data.result !== null, watch, { timeout: 180_000, polling: 100 });
    metrics = await watch.evaluate(data => data.result);
    await watch.dispose();
    const title = await status.getAttribute('title');
    counts = title?.match(/[\d.]*\d/g)?.map(n => Number(n.replaceAll('.', '')));
    if (counts?.length !== 4 || !counts[1] || !counts[3]) throw Error('Sin recuentos válidos.');
  } finally {
    memory = await finish?.();
  }

  // Una acción de lectura común a los dos diseños. Su tiempo incluye la automatización.
  const search = page.getByRole('combobox', { name: 'Buscar comandos' });
  const key = performance.now();
  await page.keyboard.press('Control+k');
  await search.waitFor();
  await twoFrames(page);
  const paletteMs = elapsed(key);
  await page.keyboard.press('Escape');
  await search.waitFor({ state: 'hidden' });
  const undo = performance.now();
  await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click();
  await status.filter({ hasText: /^0 / }).waitFor();
  await twoFrames(page);
  const undoMs = elapsed(undo);
  // El historial conserva la posibilidad de rehacer. No forzar la recolección de basura.
  await page.waitForTimeout(1000);
  const afterUndo = await probe?.read();
  return { objects: counts[1], triangles: counts[3], counts, ...metrics, memory, paletteMs, undoMs, afterUndo };
}

async function measure(file, mode, result) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  let probe;
  try {
    report.browser = browser.version();
    const page = await browser.newPage({ locale: 'es-CL', viewport: { width: 1280, height: 800 } });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(60_000);
    const target = new URL(url);
    target.searchParams.set('foco', mode === 'Foco' ? '1' : '0');
    await page.goto(target.href);
    if (new URL(page.url()).origin !== url.origin) throw Error('El origen del editor cambió.');
    await page.getByText(/Manifold WASM Listo/).first().waitFor();
    const other = mode === 'Foco' ? 'Clásico' : 'Foco';
    await page.getByRole('button', { name: 'Cambiar al diseño ' + other }).waitFor();
    probe = await memoryProbe(browser);
    for (const phase of ['primera', 'repetida']) {
      const row = await run(page, file, probe);
      result[phase] = row;
      console.log(mode, phase, row.triangles, 'tris', row.twoFramesMs, 'ms',
        row.memory?.peakPrivateMiB ?? 's/d', 'MiB', row.maxGapMs, 'ms pausa', row.undoMs, 'ms deshacer');
      if (errors.length) throw Error(errors.join(' · '));
    }
  } finally {
    probe?.close();
    await browser.close();
  }
}

for (const [i, file] of files.entries()) {
  const result = { file: basename(file), bytes: (await stat(file)).size };
  report.results.push(result);
  // Alternar el orden por modelo reduce el sesgo de las cachés del sistema operativo.
  const startsWithFoco = i % 2 === 0 ? firstFoco : !firstFoco;
  for (const mode of startsWithFoco ? ['Foco', 'Clásico'] : ['Clásico', 'Foco']) {
    const entry = result[mode] = {};
    try {
      await measure(file, mode, entry);
    } catch (error) {
      entry.error = String(error).slice(0, 400);
      console.error(mode, entry.error);
    }
    await writeFile(join(dir, 'resultados.json'), JSON.stringify(report, null, 2) + '\n');
  }
  const all = ['Foco', 'Clásico'].flatMap(mode => [result[mode].primera, result[mode].repetida]);
  result.ok = all.every(row => row && JSON.stringify(row.counts) === JSON.stringify(all[0]?.counts))
    && !result.Foco.error && !result['Clásico'].error;
  if (!result.ok) process.exitCode = 1;
  await writeFile(join(dir, 'resultados.json'), JSON.stringify(report, null, 2) + '\n');
}
