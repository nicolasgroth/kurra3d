/**
 * @file e2e/encaje-espesor.spec.ts
 * @description «Comprobar encaje» mide el espesor real del solape, en la web real (con el Worker del motor) y mirando
 * solo lo que muestra el panel: dos cubos solapados 0,005 mm (bajo el mínimo de 0,01 mm) no aparecen como choque sino
 * como «Justo» con holgura 0; dos cubos solapados 1 mm aparecen como choque con «separa unos 1,25 mm» (1 mm más la
 * holgura de 0,25 mm). Piezas generadas por comandos.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189/ npx playwright test e2e/encaje-espesor.spec.ts --workers=1`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir } from './ux-escena-helpers';

const cmd = async (page: Page, command: string, params: Record<string, unknown>) => {
  const r = await page.evaluate(
    async ([c, p]) => (window as any).__s.getState().executeCommand({ id: `e2e-${Math.random()}`, command: c, params: p }),
    [command, params] as const,
  );
  if (!r.ok) throw new Error(`${command}: ${JSON.stringify(r).slice(0, 300)}`);
  return r.result;
};

const cubo = (page: Page, name: string, position: [number, number, number]) =>
  cmd(page, 'create_primitive', { type: 'box', width: 10, depth: 10, height: 10, name, placement: 'free', position });

test('encaje: un solape de 0,005 mm es contacto y uno de 1 mm es choque con «separa» del espesor', async ({ page }) => {
  test.setTimeout(180_000);
  const errores: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errores.push(m.text());
  });
  page.on('pageerror', (e) => errores.push(e.message));
  await abrir(page);

  // Dos pares lejos uno del otro: «Roce» se solapa 0,005 mm en X; «Cruce» se solapa 1 mm.
  await cubo(page, 'Roce A', [0, 0, 0]);
  await cubo(page, 'Roce B', [9.995, 0, 0]);
  await cubo(page, 'Cruce A', [0, 100, 0]);
  await cubo(page, 'Cruce B', [9, 100, 0]);
  await page.evaluate(() => (window as any).__s.setState({ selectedIds: [], toasts: [] }));

  await (await itemAccion(page, 'Comprobar encaje…')).click();
  const panel = page.locator('#kura-inspector-panel');
  await expect(panel.getByRole('heading', { name: 'Comprobar encaje' })).toBeVisible();
  await expect(panel.getByTestId('fit-check-scope')).toContainText('Se comprueban los 4 objetos visibles.');
  await panel.getByRole('button', { name: 'Comprobar', exact: true }).click();
  await expect(panel.getByTestId('fit-check-result')).toBeVisible({ timeout: 60_000 });

  // Un solo choque: el de 1 mm.
  await expect(panel.getByTestId('fit-check-count-clashes')).toHaveText('1');
  const cruce = panel.getByRole('option').filter({ hasText: 'Cruce A' });
  await expect(cruce).toHaveAttribute('data-status', 'interferes');
  await expect(cruce).toContainText(/Choque de [\d.,]+ mm³/);
  await expect(cruce).toContainText('separa unos 1,25 mm');

  // El de 0,005 mm no es choque: «Justo» con holgura 0.
  const roce = panel.getByRole('option').filter({ hasText: 'Roce A' });
  await expect(roce).toHaveAttribute('data-status', 'tight');
  await expect(roce).not.toContainText('Choque');
  await expect(roce).toContainText('Holgura 0,00 mm');

  expect(errores).toEqual([]);
});
