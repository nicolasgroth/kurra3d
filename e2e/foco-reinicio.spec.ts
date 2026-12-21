/**
 * @file e2e/foco-reinicio.spec.ts
 * @description Prueba reinicios del navegador, materiales, preferencias y fallos de almacenamiento.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { chromium, expect, test, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { abrir, stlCubes } from './ux-escena-helpers';

const viewport = { width: 1024, height: 768 };
const recent = (page: Page) => page.locator('.foco-recent-load');
const menu = (page: Page) => page.locator('.kura-import-split > button').nth(1);
const count = (page: Page) => page.evaluate(() => (window as any).__s.getState().objects.length as number);
const file = (name: string, data: string) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(data) });

async function start(page: Page) {
  await abrir(page);
  if (!await page.locator('.foco-spaces').isVisible()) await page.getByTestId('layout-switch').click();
  await expect(page.locator('.foco-spaces')).toBeVisible();
  await expect.poll(() => count(page)).toBe(0);
}

async function choose(page: Page, files: string | ReturnType<typeof file>[]) {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.kura-import-split > button').first().click();
  await (await chooser).setFiles(files);
}

async function undo(page: Page) {
  await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click();
  await expect.poll(() => count(page)).toBe(0);
}

test.use({ locale: 'es-CL', viewport });

test('Foco recupera las copias locales tras cerrar Chromium y mantiene los materiales OBJ', async ({}, info) => {
  test.setTimeout(300_000);
  // Un perfil de prueba único por recorrido. No se utiliza el navegador del usuario.
  const profile = info.outputPath('perfil');
  const local = info.outputPath('pieza-local.stl');
  const launch = () => chromium.launchPersistentContext(profile, { headless: true, viewport, locale: 'es-CL' });
  const first = await launch();
  try {
    const page = first.pages()[0] ?? await first.newPage();
    await start(page);
    await writeFile(local, stlCubes([[0, 0, 0]], 14));
    await choose(page, local);
    await expect.poll(() => count(page)).toBe(1);
    await expect(recent(page)).toHaveAttribute('data-saved', 'true');
    await undo(page);
    await choose(page, [
      file('malo.stl', 'archivo inválido'),
      file('piezas.obj', [
        'mtllib piezas.mtl',
        'o Base', 'v 0 0 0', 'v 10 0 0', 'v 0 10 0', 'usemtl rojo', 'f 1 2 3',
        'o Tapa', 'v 0 0 5', 'v 10 0 5', 'v 0 10 5', 'usemtl azul', 'f 4 5 6',
      ].join('\n')),
      file('piezas.mtl', 'newmtl rojo\nKd 1 0 0\nnewmtl azul\nKd 0 0 1\n'),
    ]);
    await expect.poll(() => count(page)).toBe(2);
    await expect(recent(page).filter({ hasText: 'piezas.obj' })).toHaveAttribute('data-saved', 'true');
    await expect(recent(page)).toHaveCount(2);
    await undo(page);
  } finally {
    await first.close();
  }

  // El original ha cambiado. La reapertura usa la copia que quedó en IndexedDB.
  await writeFile(local, 'ya no es un STL');
  const second = await launch();
  try {
    const page = second.pages()[0] ?? await second.newPage();
    // Al reiniciar, abrir() puede pulsar «Descartar» si quedó un autoguardado
    // del primer arranque. Cancelar solo ese diálogo en el perfil de prueba.
    const aviso = page.getByRole('dialog').filter({
      has: page.getByRole('heading', { name: 'Descartar borrador', exact: true }),
    });
    await page.addLocatorHandler(aviso, async () => {
      await aviso.getByRole('button', { name: 'Cancelar', exact: true }).click();
    }, { times: 1 });
    await start(page);
    let prompts = 0;
    page.on('filechooser', () => { prompts++; });
    await menu(page).click();
    await expect(recent(page)).toHaveCount(2);
    await expect(recent(page).filter({ hasText: 'malo.stl' })).toHaveCount(0);
    const popover = page.locator('.kura-import-popover:visible');
    await popover.screenshot({ path: info.outputPath('recientes.png') });
    expect(await popover.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const help = page.locator('.foco-recent-help');
    await help.click();
    await expect(popover).toContainText('256 MiB');
    await expect(help).toHaveAttribute('aria-expanded', 'true');
    await help.click();
    await expect(page.locator('.foco-recent-guide')).toHaveCount(0);
    await recent(page).filter({ hasText: 'piezas.obj' }).click();
    await expect.poll(() => count(page)).toBe(2);
    const colors = await page.evaluate(() => (window as any).__s.getState().objects.map((o: { color: string }) => o.color).sort());
    expect(colors).toEqual(['#0000ff', '#ff0000']);
    await undo(page);
    await menu(page).click();
    await page.locator('.foco-recent-row').filter({ hasText: 'piezas.obj' }).locator('.foco-recent-remove').click();
    await expect(recent(page)).toHaveCount(1);
    await recent(page).filter({ hasText: 'pieza-local.stl' }).click();
    await expect.poll(() => count(page)).toBe(1);
    expect(prompts).toBe(0);
    await undo(page);
    await page.keyboard.press('Control+,');
    await page.locator('#settings-tab-project').click();
    const remember = page.locator('#settings-recent-remember');
    await expect(remember).toBeChecked();
    await remember.uncheck();
    await expect(remember).not.toBeChecked();
    await expect(page.locator('.foco-recent-models')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await choose(page, [file('sin-registro.stl', stlCubes([[0, 0, 0]]))]);
    await expect.poll(() => count(page)).toBe(1);
    await undo(page);
    await expect(recent(page)).toHaveCount(0);
    await page.keyboard.press('Control+,');
    await page.locator('#settings-tab-project').click();
    await remember.check();
    await expect(remember).toBeChecked();
    await page.keyboard.press('Escape');
    await choose(page, [file('nueva.stl', stlCubes([[0, 0, 0]]))]);
    await expect(recent(page)).toHaveAttribute('data-saved', 'true');
    await expect(recent(page)).toContainText('nueva.stl');
    await undo(page);
  } finally {
    await second.close();
  }
});

test('si IndexedDB está bloqueado la importación conserva una copia de sesión', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await start(page);
  await choose(page, [file('sesion.stl', stlCubes([[0, 0, 0]]))]);
  await expect.poll(() => count(page)).toBe(1);
  await menu(page).click();
  await expect(recent(page)).toHaveAttribute('data-saved', 'false');
  await expect(recent(page)).toContainText('Solo esta sesión');
  await recent(page).click();
  await expect.poll(() => count(page)).toBe(2);
  await menu(page).click();
  await page.locator('.foco-recent-remove').click();
  await expect(recent(page)).toHaveCount(0);
  expect(await count(page)).toBe(2);
});

test('al fallar el borrado permite reintentar y sincroniza el resultado con otra pestaña', async ({ page, context }) => {
  await start(page);
  await choose(page, [file('ventanas.stl', stlCubes([[0, 0, 0]]))]);
  await expect(recent(page)).toHaveAttribute('data-saved', 'true');
  await undo(page);
  const other = await context.newPage();
  await start(other);
  await expect(recent(other)).toHaveAttribute('data-saved', 'true');
  await menu(page).click();
  // Interrumpir solo el primer borrado de esta base y conservar el manejo real de abort.
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.clear;
    IDBObjectStore.prototype.clear = function () {
      const request = original.call(this);
      if (this.transaction.db.name === 'kurra-foco-recent-models') {
        IDBObjectStore.prototype.clear = original;
        this.transaction.abort();
      }
      return request;
    };
  });
  const clear = page.locator('.foco-recent-clear');
  await clear.click();
  await expect(page.locator('.foco-recent-models [role=status]')).toContainText('No se pudo');
  await expect(recent(page)).toHaveCount(1);
  await expect(clear).toBeEnabled();
  await clear.click();
  await expect(recent(page)).toHaveCount(0);
  await expect(recent(other)).toHaveCount(0);
});

test('quitar A borra la copia en disco si otra pestaña quitó B al terminar de guardar A', async ({ page, context }) => {
  const otra = await context.newPage();
  await start(otra);
  await choose(otra, [file('B.stl', stlCubes([[0, 0, 0]]))]);
  await expect(recent(otra)).toHaveAttribute('data-saved', 'true');
  await undo(otra);
  await start(page);
  await expect(recent(page)).toContainText('B.stl');

  // La escritura en IndexedDB es real. Retener solo el aviso de confirmación
  // permite quitar B cuando A ya está en disco y aún figura como temporal.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      const tx = this.transaction;
      if (tx.db.name === 'kurra-foco-recent-models' && tx.oncomplete) {
        IDBObjectStore.prototype.put = put;
        const confirm = tx.oncomplete;
        tx.oncomplete = event => {
          window.addEventListener('confirmar-A', () => confirm.call(tx, event), { once: true });
          document.body.dataset.copiaLista = 'A';
        };
      }
      return request;
    };
  });
  await choose(page, [file('A.stl', stlCubes([[0, 0, 0]], 24))]);
  await expect(page.locator('body')).toHaveAttribute('data-copia-lista', 'A');
  await expect(recent(page)).toHaveCount(2);
  await menu(otra).click();
  await otra.locator('.foco-recent-remove').click();
  await expect(recent(page)).toHaveCount(1);
  await expect(recent(page)).toContainText('A.stl');
  await page.evaluate(() => window.dispatchEvent(new Event('confirmar-A')));
  await expect(recent(page)).toHaveAttribute('data-saved', 'true');
  await menu(page).click();
  await page.locator('.foco-recent-remove').click();
  await expect(recent(page)).toHaveCount(0);
  const disk = await otra.evaluate(async url => {
    const { recentStorage }: typeof import('../src/store/recentModelStorage') = await import(url);
    return (await recentStorage({ type: 'load' })).map(row => row.file.name);
  }, '/src/store/recentModelStorage.ts');
  expect(disk).toEqual([]);
});

test('si no se puede consultar la preferencia de recientes importa sin archivar el modelo', async ({ page }) => {
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key: string) {
      if (key === 'kura3d-recent-remember') throw new DOMException('blocked', 'SecurityError');
      return read.call(this, key);
    };
  });
  await start(page);
  await choose(page, [file('privado.stl', stlCubes([[0, 0, 0]]))]);
  await expect.poll(() => count(page)).toBe(1);
  await menu(page).click();
  await expect(page.locator('.foco-recent-models [role=status]')).toContainText('Almacenamiento local no disponible');
  await expect(recent(page)).toHaveCount(0);
  const saved = await page.evaluate(async () => (await indexedDB.databases()).some(db => db.name === 'kurra-foco-recent-models'));
  expect(saved).toBe(false);
});
