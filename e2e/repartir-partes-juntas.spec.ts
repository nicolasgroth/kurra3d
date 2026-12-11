/**
 * @file e2e/repartir-partes-juntas.spec.ts
 * @description Recorrido del criterio 14 del lote fix/repartir-partes-juntas, sin leer el estado interno: importar un
 * 3MF generado (3 objetos de 2 partes: base negra y logo amarillo encima; 2 objetos de 1 parte), Repartir en placas con
 * las opciones por defecto, exportar la escena en 3MF y comprobar en el archivo exportado que cada logo sigue sobre su
 * base en la misma posición relativa que en el archivo original. Con la casilla «Exportar cada pieza como un objeto con sus
 * partes» (lote feat/exportar-piezas-3mf, marcada por defecto) el archivo trae 5 ítems de build (3 piezas con sus
 * partes y 2 sueltas); desmarcada, 8, uno por parte. Ejecuta con
 * `KURA_URL=http://127.0.0.1:5189 npx playwright test e2e/repartir-partes-juntas.spec.ts --workers=1`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { multiPart3mf } from '../src/engine/__tests__/pieceFixture3mf';

/** Posición del logo respecto de su base en el archivo generado (mínimos de caja, mm, Z arriba). */
const LOGO_OFFSET = [7, 4, 17];
const TOL_MM = 1e-3;

interface Box3 { min: number[]; max: number[]; color: string }

/** Ítems de `<build>` de un 3MF exportado. */
const buildItems = (bytes: Uint8Array) => (strFromU8(unzipSync(bytes)['3D/3dmodel.model']).match(/<item objectid=/g) ?? []).length;

/**
 * Cajas en mundo de las partes impresas de un 3MF exportado (vértices más la traslación de su `<item>`). Un ítem que
 * apunta a una pieza con sus partes (`<components>`) aporta una caja por parte.
 */
function exportedBoxes(bytes: Uint8Array): Box3[] {
  const xml = strFromU8(unzipSync(bytes)['3D/3dmodel.model']);
  const parts = new Map<string, string[]>();
  for (const m of xml.matchAll(/<object id="(\d+)"[^>]*>\s*<components>([\s\S]*?)<\/components>/g)) {
    parts.set(m[1], [...m[2].matchAll(/objectid="(\d+)"/g)].map((c) => c[1]));
  }
  const palette = [...xml.matchAll(/<base [^>]*displaycolor="(#[0-9A-Fa-f]{6})/g)].map((m) => m[1].toLowerCase());
  const objects = new Map<string, { verts: number[][]; color: string }>();
  for (const m of xml.matchAll(/<object id="(\d+)"[^>]*pindex="(\d+)"[^>]*>([\s\S]*?)<\/object>/g)) {
    const verts = [...m[3].matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map((v) => [+v[1], +v[2], +v[3]]);
    objects.set(m[1], { verts, color: palette[+m[2]] });
  }
  return [...xml.matchAll(/<item objectid="(\d+)"(?: transform="([^"]+)")?/g)].flatMap((item) =>
    (parts.get(item[1]) ?? [item[1]]).map((id) => ({ id, t: item[2]?.split(' ').map(Number) ?? [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] })),
  ).map(({ id, t }) => {
    const o = objects.get(id)!;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const v of o.verts) for (let k = 0; k < 3; k++) {
      const w = v[k] + t[9 + k];
      min[k] = Math.min(min[k], w);
      max[k] = Math.max(max[k], w);
    }
    return { min, max, color: o.color };
  });
}

/** Abre la app limpia sin enlazar los stores de desarrollo: el recorrido corre igual contra la compilación de producción. */
async function abrir(page: Page): Promise<void> {
  await page.goto(process.env.KURA_URL ?? 'http://127.0.0.1:5212/');
  await expect(page.getByRole('contentinfo').getByText('Manifold WASM Listo')).toBeVisible({ timeout: 90_000 });
  const discard = page.getByRole('button', { name: 'Descartar' });
  if (await discard.count()) await discard.first().click().catch(() => undefined);
}

test('Repartir conserva cada logo sobre su base (comprobado en el 3MF exportado)', async ({ page }) => {
  test.setTimeout(120_000);
  const dir = mkdtempSync(join(tmpdir(), 'repartir-partes-'));
  const source = join(dir, 'piezas.3mf');
  writeFileSync(source, new Uint8Array(multiPart3mf()));

  await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles(source);
  await expect(page.getByText('Importado piezas.3mf: 8 piezas').first()).toBeVisible({ timeout: 30_000 });

  /** Exporta la escena completa en 3MF por el diálogo y devuelve los bytes descargados (`pieces`: la casilla de piezas). */
  const exportScene = async (name: string, pieces = true) => {
    const file = join(dir, name);
    await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('radio', { name: /^3MF/ }).check();
    await dlg.getByRole('radio', { name: /Escena completa/ }).check();
    const casilla = dlg.getByRole('checkbox', { name: 'Exportar cada pieza como un objeto con sus partes' });
    await expect(casilla).toBeChecked();
    if (!pieces) await casilla.uncheck();
    const download = page.waitForEvent('download');
    await dlg.getByRole('button', { name: /^Exportar / }).click();
    await (await download).saveAs(file);
    await expect(dlg).toHaveCount(0);
    return new Uint8Array(readFileSync(file));
  };
  const importado = await exportScene('importado.3mf');
  expect(buildItems(importado)).toBe(5);
  const before = exportedBoxes(importado);
  expect(buildItems(await exportScene('sueltas.3mf', false))).toBe(8);

  // Repartir en placas con las opciones por defecto.
  await page.keyboard.press('Control+K');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Repartir en placas');
  await page.getByRole('option', { name: /Repartir en placas…/ }).first().click();
  const panel = page.getByRole('dialog', { name: 'Repartir en placas' });
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('arrange-summary')).toContainText('5 piezas colocadas', { timeout: 15_000 });
  await page.getByTestId('arrange-apply').click();
  await expect(panel).toHaveCount(0);

  const repartido = await exportScene('repartido.3mf');
  expect(buildItems(repartido)).toBe(5);
  const boxes = exportedBoxes(repartido);
  expect(boxes).toHaveLength(8);
  const logos = boxes.filter((b) => b.color === '#ffff00');
  const bases = boxes.filter((b) => b.color === '#000000');
  expect(logos).toHaveLength(3);
  expect(bases).toHaveLength(3);
  // Cada logo tiene una base distinta con la misma posición relativa del archivo original.
  const used = new Set<Box3>();
  for (const logo of logos) {
    const base = bases.find((b) => !used.has(b) && LOGO_OFFSET.every((d, k) => Math.abs(logo.min[k] - b.min[k] - d) <= TOL_MM));
    expect(base, `logo en ${logo.min.join(', ')} sin su base`).toBeDefined();
    used.add(base!);
  }
  // Repartir sí movió las piezas (si no, la comprobación anterior no probaría nada).
  const moved = boxes.filter((b, i) => b.min.some((v, k) => Math.abs(v - before[i].min[k]) > TOL_MM));
  expect(moved.length).toBeGreaterThan(0);
});
