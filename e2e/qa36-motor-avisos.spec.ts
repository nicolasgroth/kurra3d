/**
 * @file e2e/qa36-motor-avisos.spec.ts
 * @description Resultados del motor que salían mal sin aviso, por la interfaz real: Medir da el volumen correcto de dos
 * cubos huecos encimados; Comprobar encaje no llama «Justo» a dos cubos que solo comparten una arista; Reparar cuenta
 * las caras que traía la malla; y el diálogo de roscas acepta la holgura máxima del motor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { abrir, crear } from './ux4-helpers';

const panelDe = (page: Page) => page.locator('#kura-inspector-panel');

const ejecutar = (page: Page, command: string, params: Record<string, unknown>) =>
  page.evaluate(async ([c, p]) => {
    const r = await (window as any).__s.getState().executeCommand({ id: `e2e-${Math.random()}`, command: c, params: p }, 'ui');
    if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 400));
    return r.result;
  }, [command, params] as const);

test('Medir: dos cubos huecos encimados dan 51.242 mm³, no 73.166', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  const ids: string[] = [];
  for (const at of [[0, 0, 0], [3, 2, 1]] as Array<[number, number, number]>) {
    const id = await crear(page, 'box', { width: 40, height: 40, depth: 40 }, at);
    await ejecutar(page, 'hollow_object', { objectId: id, wallThickness: 5, drainHole: false });
    ids.push(id);
  }
  await page.evaluate((all) => {
    const s = (window as any).__s.getState();
    s.selectObject(s.combineObjects(all, 'Cubos').id, false);
  }, ids);
  const volumen = panelDe(page).getByTestId('inspector-volume');
  await expect(volumen).toContainText('51.242 mm³', { timeout: 30_000 });
  await expect(volumen.getByTestId('real-volume-approx')).toHaveCount(0);
  await page.keyboard.press('d');
  await expect(page.getByTestId('measure-section-object').getByTestId('measure-object-totals')).toContainText('51.242 mm³', { timeout: 15_000 });
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Comprobar encaje: dos cubos que comparten una arista se tocan sin encajar; cara con cara sigue «Justo»', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  await crear(page, 'box', { width: 20, height: 20, depth: 20 }, [0, 0, 0]);
  const b = await crear(page, 'box', { width: 20, height: 20, depth: 20 }, [20, 0, 20]);
  await page.evaluate(() => (window as any).__s.setState({ selectedIds: [], toasts: [] }));
  await (await itemAccion(page, 'Comprobar encaje…')).click();
  const panel = panelDe(page);
  const comprobar = panel.getByRole('button', { name: 'Comprobar', exact: true });
  await comprobar.click();
  const par = panel.getByRole('option').first();
  await expect(par).toHaveAttribute('data-status', 'ok', { timeout: 60_000 });
  await expect(par).toContainText('solo se tocan (o casi) en una arista o un punto');
  await expect(par).toContainText('no encajan entre sí');
  await expect(panel.getByTestId('fit-check-clean')).toContainText('1 se toca (o casi) solo en una arista o un punto y no encaja');
  await page.evaluate((id) => (window as any).__s.getState().setObjectTransform(id, { position: [20, 0, 0] }, true), b);
  await panel.getByRole('button', { name: /^(Comprobar|Volver a comprobar)$/ }).first().click();
  await expect(par).toHaveAttribute('data-status', 'tight', { timeout: 60_000 });
  await expect(par).not.toContainText('no encajan entre sí');
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Reparar: un cubo con dos triángulos sueltos informa 2 caras, no 4', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  const id = await crear(page, 'box', { width: 20, height: 20, depth: 20 });
  await page.evaluate((i) => {
    const store = (window as any).__s;
    const sueltos = [40, 0, 0, 45, 0, 0, 40, 5, 0, 60, 0, 0, 65, 0, 0, 60, 5, 0];
    store.setState((s: any) => ({
      objects: s.objects.map((o: any) => {
        if (o.id !== i) return o;
        const n = o.mesh.positions.length / 3;
        return { ...o, mesh: { positions: Float32Array.from([...o.mesh.positions, ...sueltos]), indices: Uint32Array.from([...o.mesh.indices, ...[0, 1, 2, 3, 4, 5].map((k) => n + k)]) } };
      }),
    }));
  }, id);
  const r = await ejecutar(page, 'repair_mesh', { objectId: id });
  const { removedDegenerateFaces, removedDuplicateFaces } = r.actions as Record<string, number>;
  expect(removedDegenerateFaces + removedDuplicateFaces).toBe(2);
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Roscas: el diálogo acepta 1,5 mm de holgura, como el motor, y rechaza 1,6', async ({ page }) => {
  const errs = await abrir(page, 1024, 768);
  await page.evaluate(() => (window as any).__s.getState().setActiveDialog('thread'));
  const holgura = page.locator('#thread-clear');
  await holgura.fill('1,5');
  await holgura.press('Enter');
  await expect(holgura).not.toHaveAttribute('aria-invalid', 'true');
  await holgura.fill('1,6');
  await holgura.press('Enter');
  await expect(holgura).toHaveAttribute('aria-invalid', 'true');
  expect(errs, errs.join('\n')).toEqual([]);
});
