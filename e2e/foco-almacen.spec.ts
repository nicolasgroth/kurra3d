/**
 * @file e2e/foco-almacen.spec.ts
 * @description Prueba las transacciones reales del almacén de modelos recientes en Chromium.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';

type StorageModule = typeof import('../src/store/recentModelStorage');
const moduleUrl = '/src/store/recentModelStorage.ts';

async function openStoragePage(page: Page) {
  // Origen de Vite sin montar la aplicación ni ejecutar su hidratación automática.
  await page.route('**/prueba-almacen', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/prueba-almacen');
}

test.beforeEach(async ({ page }) => openStoragePage(page));

test('consultar y olvidar sin copias no deja una base vacía', async ({ page }) => {
  const exists = await page.evaluate(async url => {
    const { recentStorage }: StorageModule = await import(url);
    const databases = indexedDB.databases.bind(indexedDB);
    const present = async () => (await databases()).some(db => db.name === 'kurra-foco-recent-models');
    const open = indexedDB.open.bind(indexedDB);
    let opens = 0;
    indexedDB.open = (name, version) => { opens++; return open(name, version); };
    await recentStorage({ type: 'load' });
    await recentStorage({ type: 'clear', ifPresent: true });
    const initialOpens = opens;
    const loaded = await present();
    await recentStorage({ type: 'clear' });
    const cleared = await present();
    Object.defineProperty(indexedDB, 'databases', { value: undefined });
    await recentStorage({ type: 'remove', id: 'ausente' });
    await recentStorage({ type: 'clear' });
    return [initialOpens, loaded, cleared, await present()];
  }, moduleUrl);
  expect(exists).toEqual([0, false, false, false]);
});

test('conserva el lote tras un fallo y evita restaurar identificadores borrados', async ({ page }) => {
  const result = await page.evaluate(async url => {
    const { recentStorage }: StorageModule = await import(url);
    const row = (order: number) => ({
      id: String(order), time: 1, order, asReference: false, materials: [],
      file: { name: order + '.stl', data: new Blob(['modelo ' + order]) },
    });
    const load = () => recentStorage({ type: 'load' });
    const ids = async () => (await load()).map(item => item.id);
    const rows = Array.from({ length: 6 }, (_, i) => row(i));
    await recentStorage({ type: 'save', rows, updating: new Set() });
    const first = await (await load())[0].file.data.text();
    // El segundo put falla tras encolar dos expulsiones y la primera inserción.
    const invalid = { ...row(7), uncloneable: () => {} };
    const error = await recentStorage({ type: 'save', rows: [row(6), invalid], updating: new Set() })
      .then(() => null, e => e.name);
    const afterFailure = await ids();
    await recentStorage({ type: 'remove', id: '0' });
    await recentStorage({ type: 'save', rows: [row(0)], updating: new Set(['0']) });
    const afterUpdate = await ids();
    Object.defineProperty(indexedDB, 'databases', { value: undefined });
    await recentStorage({ type: 'clear' });
    return { first, error, afterFailure, afterUpdate, afterClear: await ids() };
  }, moduleUrl);
  expect(result).toEqual({
    first: 'modelo 0', error: 'DataCloneError',
    afterFailure: ['0', '1', '2', '3', '4', '5'],
    afterUpdate: ['1', '2', '3', '4', '5'], afterClear: [],
  });
});

test('dos pestañas respetan el orden, el tope y un borrado mientras se reabre la copia', async ({ page, context }) => {
  // Las dos pestañas comparten el mismo almacenamiento de prueba.
  const other = await context.newPage();
  await openStoragePage(other);
  const kept = await page.evaluate(async url => {
    const { recentStorage, RECENT_MODELS_LIMIT }: StorageModule = await import(url);
    const rows = Array.from({ length: RECENT_MODELS_LIMIT + 2 }, (_, order) => ({
      id: String(20 - order), order, time: 1, asReference: false, materials: [],
      file: { name: order + '.3mf', data: new Blob(['pieza']) },
    }));
    await recentStorage({ type: 'save', rows, updating: new Set() });
    return (await recentStorage({ type: 'load' })).map(row => row.id);
  }, moduleUrl);
  expect(kept).toEqual(['20', '19', '18', '17', '16', '15']);
  const [id] = kept;
  // Ambas transacciones compiten. Si el borrado llega primero, el guardado obsoleto
  // no puede volver a añadir la fila. Si llega al final, debe retirarla igualmente.
  await Promise.all([
    page.evaluate(async ({ url, id }) => {
      const { recentStorage }: StorageModule = await import(url);
      await recentStorage({ type: 'remove', id });
    }, { url: moduleUrl, id }),
    other.evaluate(async ({ url, id }) => {
      const { recentStorage }: StorageModule = await import(url);
      const row = { id, order: 0, time: 2, asReference: false, materials: [],
        file: { name: '0.3mf', data: new Blob(['pieza']) } };
      await recentStorage({ type: 'save', rows: [row], updating: new Set([id]) });
    }, { url: moduleUrl, id }),
  ]);
  const after = await other.evaluate(async url => {
    const { recentStorage }: StorageModule = await import(url);
    return (await recentStorage({ type: 'load' })).map(row => row.id);
  }, moduleUrl);
  expect(after).toEqual(kept.slice(1));
});

test('una cuota insuficiente conserva las copias anteriores en IndexedDB', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'La cuota aislada se controla mediante Chromium.');
  const cdp = await page.context().newCDPSession(page);
  const origin = new URL(page.url()).origin;
  try {
    await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1024 * 1024 });
    const result = await page.evaluate(async url => {
      const { recentStorage }: StorageModule = await import(url);
      const save = (id: string, bytes: number) => recentStorage({ type: 'save', updating: new Set(), rows: [{
        id, order: 0, time: 1, asReference: false, materials: [],
        file: { name: id + '.stl', data: new Blob([new Uint8Array(bytes)]) },
      }] });
      await save('pequeña', 1024);
      const error = await save('grande', 4 * 1024 * 1024).then(() => null, e => e.name);
      return { error, ids: (await recentStorage({ type: 'load' })).map(row => row.id) };
    }, moduleUrl);
    expect(result).toEqual({ error: 'QuotaExceededError', ids: ['pequeña'] });
  } finally {
    await cdp.send('Storage.overrideQuotaForOrigin', { origin });
    await cdp.detach();
  }
});
