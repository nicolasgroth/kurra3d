/**
 * @file e2e/repartir-separar-partes.spec.ts
 * @description Recorrido del criterio 8 del lote feat/repartir-separar-partes: importar el 3MF generado de piezas de
 * dos colores (3 de base negra con logo amarillo y 2 grises), abrir Repartir, elegir «Una placa por color», desmarcar
 * «Mantener juntas las partes de cada pieza», aplicar y comprobar que cada placa queda con un solo color; Deshacer y
 * ver las piezas enteras otra vez (la casilla vuelve a ofrecerse y las placas dejan de separar los colores). Solo se
 * lee el estado interno para contar colores por placa. Ejecuta con
 * `KURA_URL=http://127.0.0.1:5189 npx playwright test e2e/repartir-separar-partes.spec.ts --workers=1`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { multiPart3mf } from '../src/engine/__tests__/pieceFixture3mf';

/** Abre la app limpia (misma preparación que el recorrido de partes juntas). */
async function abrir(page: Page): Promise<void> {
  await page.goto(process.env.KURA_URL ?? 'http://127.0.0.1:5212/');
  await expect(page.getByRole('contentinfo').getByText('Manifold WASM Listo')).toBeVisible({ timeout: 90_000 });
  const discard = page.getByRole('button', { name: 'Descartar' });
  if (await discard.count()) await discard.first().click().catch(() => undefined);
}

/** Cantidad de colores base distintos en cada placa (lo único que se lee del estado interno). */
async function coloresPorPlaca(page: Page): Promise<number[]> {
  return page.evaluate(async () => {
    const { useKuraStore } = await import('/src/store/useKuraStore.ts');
    const objs = useKuraStore.getState().objects as Array<{ role: string; plateRef?: string; color: string }>;
    const map = new Map<string, Set<string>>();
    for (const o of objs) {
      if (o.role !== 'solid') continue;
      const k = o.plateRef ?? '';
      const set = map.get(k) ?? new Set<string>();
      set.add(o.color.toLowerCase());
      map.set(k, set);
    }
    return [...map.values()].map((s) => s.size).sort();
  });
}

async function abrirRepartir(page: Page) {
  await page.keyboard.press('Control+K');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Repartir en placas');
  await page.getByRole('option', { name: /Repartir en placas…/ }).first().click();
  const panel = page.getByRole('dialog', { name: 'Repartir en placas' });
  await expect(panel).toBeVisible();
  return panel;
}

test('Repartir con la casilla desmarcada deja un color por placa y Deshacer devuelve las piezas enteras', async ({ page }) => {
  test.setTimeout(120_000);
  const dir = mkdtempSync(join(tmpdir(), 'repartir-separar-'));
  const source = join(dir, 'piezas-dos-colores.3mf');
  writeFileSync(source, new Uint8Array(multiPart3mf()));
  // Material para la evaluación: el mismo archivo que usa este recorrido.
  mkdirSync('.eval-tmp/lote-repartir', { recursive: true });
  writeFileSync('.eval-tmp/lote-repartir/piezas-dos-colores.3mf', new Uint8Array(multiPart3mf()));

  await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles(source);
  await expect(page.getByText('Importado piezas-dos-colores.3mf: 8 piezas').first()).toBeVisible({ timeout: 30_000 });

  // Una placa por color con las partes juntas: la placa de los negros arrastra los logos amarillos (placa de dos colores).
  let panel = await abrirRepartir(page);
  await panel.getByRole('radio', { name: /Una placa por color/ }).check();
  const casilla = panel.getByRole('checkbox', { name: /Mantener juntas las partes de cada pieza/ });
  await expect(casilla).toBeVisible();
  await expect(casilla).toBeChecked();
  await expect(page.getByTestId('arrange-summary')).toContainText('placas', { timeout: 15_000 });
  await expect(page.getByTestId('arrange-summary')).not.toContainText('separar');

  // Desmarcar por teclado y ver que el resumen anuncia cuántas piezas se separan.
  await casilla.focus();
  await page.keyboard.press('Space');
  await expect(casilla).not.toBeChecked();
  await expect(page.getByTestId('arrange-summary')).toContainText('Se separarán 3 piezas', { timeout: 15_000 });
  // A 1024 px de ancho la casilla y su ayuda se ven completas y el botón sigue a la vista.
  await page.setViewportSize({ width: 1024, height: 700 });
  await expect(casilla).toBeInViewport();
  await expect(page.getByTestId('arrange-apply')).toBeInViewport();
  await page.screenshot({ path: '.eval-tmp/lote-repartir/panel-1024.png' });
  await page.getByTestId('arrange-apply').click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByText(/3 piezas separadas/).first()).toBeVisible();

  const separado = await coloresPorPlaca(page);
  expect(separado.length).toBeGreaterThanOrEqual(3);
  expect(separado.every((n) => n === 1), `colores por placa: ${separado.join(',')}`).toBe(true);

  // Deshacer: vuelven las piezas enteras (sin placas por color y con la casilla otra vez disponible).
  await page.getByRole('button', { name: 'Deshacer' }).first().click();
  const deshecho = await coloresPorPlaca(page);
  expect(deshecho).toEqual([3]);
  panel = await abrirRepartir(page);
  await expect(panel.getByRole('checkbox', { name: /Mantener juntas las partes de cada pieza/ })).toBeChecked();
});
