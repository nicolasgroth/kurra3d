/**
 * @file scripts/medir-recientes-foco.mjs
 * @description Mide la carga de originales y copias locales tras un reinicio de Chrome.
 * Tras npm run build, ejecuta node scripts/medir-recientes-foco.mjs <archivo.stl> [archivo.3mf ...]
 * Tres cargas por modelo con Deshacer entre ellas. Solo para muestras de prueba.
 * Cada modelo usa un perfil nuevo en .eval-tmp, nunca el perfil personal de Chrome.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { chromium } from 'playwright';
import { mkdir, mkdtemp, readdir, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { twoFrames, watchFrames } from './foco-fotogramas.mjs';

const files = process.argv.slice(2).map(path => resolve(path));
if (!files.length) throw Error('Indica un STL o 3MF de prueba.');
const root = fileURLToPath(new URL('../', import.meta.url));
const tmp = join(root, '.eval-tmp', 'foco13');
await mkdir(tmp, { recursive: true });
const dist = join(root, 'dist');
const assets = new Map([['/', join(dist, 'index.html')]]);
for (const dir of ['assets', 'branding']) {
  for (const file of await readdir(join(dist, dir))) assets.set('/' + dir + '/' + file, join(dist, dir, file));
}

// Todas las solicitudes se resuelven con recursos compilados. El origen es local y
// estable para IndexedDB. No se abre un servidor ni se depende de una pestaña de usuario.
const origin = 'http://127.0.0.1:5193';
async function run(profile, file, phases, expected) {
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: 'chrome', headless: true, locale: 'es-CL', viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
  });
  const name = basename(file);
  try {
    const errors = [];
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      const path = url.origin === origin && assets.get(url.pathname);
      if (path) return route.fulfill({ path });
      errors.push('Recurso inesperado ' + url.pathname);
      return route.abort();
    });
    const page = ctx.pages()[0] ?? await ctx.newPage();
    page.setDefaultTimeout(60_000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin + '/?foco=1');
    await page.getByText(/Manifold WASM Listo/).first().waitFor();
    await page.locator('.foco-spaces').waitFor();
    const status = page.getByTestId('status-count');
    const buttons = page.locator('.kura-import-split > button');
    const row = page.locator('.foco-recent-load').filter({ hasText: name });
    const ready = page.locator('.foco-recent-load[data-saved="true"]:enabled').filter({ hasText: name });
    for (const phase of phases) {
      await status.filter({ hasText: /^0 / }).waitFor();
      let load;
      if (phase === 'primera') {
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), buttons.first().click()]);
        load = () => chooser.setFiles(file, { timeout: 120_000 });
      } else {
        await buttons.nth(1).click();
        await ready.waitFor();
        load = () => row.click();
      }
      const watch = await page.evaluateHandle(watchFrames);
      await load();
      await page.waitForFunction(data => data.result !== null, watch, { timeout: 180_000, polling: 100 });
      const metrics = await watch.evaluate(data => data.result);
      await watch.dispose();
      await ready.waitFor({ state: 'attached' });
      const counts = await status.getAttribute('title');
      if (!counts || (expected && expected !== counts) || await row.count() !== 1) {
        throw Error('Cambió el recuento de piezas, triángulos o accesos.');
      }
      expected = counts;
      const before = Date.now();
      await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click();
      await status.filter({ hasText: /^0 / }).waitFor();
      await twoFrames(page);
      console.log(JSON.stringify({ name, phase, counts, ...metrics, undoMs: Date.now() - before }));
      await page.waitForTimeout(1000);
    }
    if (phases.includes('reinicio')) {
      await buttons.nth(1).click();
      await page.locator('.foco-recent-clear').click();
      await row.waitFor({ state: 'detached' });
    }
    if (errors.length) throw Error(errors.join(' · '));
    return expected;
  } finally {
    await ctx.close();
  }
}

for (const file of files) {
  if (!/\.(stl|3mf)$/i.test(file) || !(await stat(file)).isFile()) throw Error('Archivo de prueba inválido.');
  const profile = await mkdtemp(join(tmp, 'perfil-'));
  const counts = await run(profile, file, ['primera', 'reciente']);
  await run(profile, file, ['reinicio'], counts);
}
