/**
 * @file e2e/pareja-enrosca.spec.ts
 * @description Recorrido del diálogo de roscas a 1024 px: con el tipo en «tuerca» (largo = alto de tuerca, M8 6,4 mm),
 * al marcar «Crear la pareja que enrosca» el campo de largo pasa al largo por defecto del perno (M8 20 mm), al
 * desmarcar vuelve al alto de tuerca, y la pareja creada lleva un perno de ese largo y su tuerca. Consola sin errores.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect } from '@playwright/test';
import { abrir } from './qa12-helpers';

test.use({ viewport: { width: 1024, height: 800 } });

test('pareja que enrosca desde «tuerca»: el largo es el del perno y el perno creado lo mide', async ({ page }) => {
  const errores: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  await abrir(page);
  await page.evaluate(() => (window as any).__s.setState({ activeDialog: 'thread' }));

  const largo = page.getByLabel('Longitud roscada (mm)', { exact: true });
  const pareja = page.getByRole('checkbox', { name: 'Crear la pareja que enrosca' });
  await page.getByLabel('Tipo de pieza roscada').selectOption('nut');
  await expect(largo).toHaveValue('6,4');

  await pareja.check();
  await expect(largo).toHaveValue(/^20(,0)?$/);
  await pareja.uncheck();
  await expect(page.getByLabel('Tipo de pieza roscada')).toHaveValue('nut');
  await expect(largo).toHaveValue('6,4');
  await pareja.check();
  await expect(largo).toHaveValue(/^20(,0)?$/);

  await page.getByRole('button', { name: /Crear pareja/ }).click();
  await expect(page.getByText(/Enrosca: holgura mínima/)).toBeVisible({ timeout: 60_000 });
  const piezas = await page.evaluate(() =>
    (window as any).__s.getState().objects.map((o: any) => ({ kind: o.parametric?.thread?.kind, lengthMm: o.parametric?.thread?.lengthMm })),
  );
  expect(piezas).toHaveLength(2);
  expect(piezas.find((p: { kind: string }) => p.kind === 'bolt')).toEqual({ kind: 'bolt', lengthMm: 20 });
  expect(piezas.find((p: { kind: string }) => p.kind === 'nut')).toEqual({ kind: 'nut', lengthMm: 6.4 });
  expect(errores).toEqual([]);
});
