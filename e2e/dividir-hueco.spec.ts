/**
 * @file e2e/dividir-hueco.spec.ts
 * @description Recorrido de «Dividir para imprimir» con un modelo ahuecado: una caja de 100 mm se ahueca (pared 5 mm,
 * sin agujero de drenaje: la cavidad queda cerrada) y se une a una barra maciza de 300 mm; el panel de Dividir la parte
 * en dos por la barra, así que la cavidad queda entera dentro de una pieza. Medida: la suma de los volúmenes de las
 * piezas es la del modelo ahuecado (no la de la caja maciza), la pieza con la caja pesa lo que su caja menos el hueco,
 * y no aparece el aviso de que el rearmado difiere del original. Evidencia en `.eval-tmp/dividir-hueco/`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { abrir, crear } from './ux4-helpers';

const EV = 'G:/proyectos/kura3d/.eval-tmp/dividir-hueco';
const state = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const ejecutar = (page: Page, command: string, params: Record<string, unknown>) =>
  page.evaluate(async ([c, p]) => {
    const r = await (window as any).__s.getState().executeCommand({ id: `e2e-${Math.random()}`, command: c, params: p }, 'ui');
    if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 400));
    return r.result;
  }, [command, params] as const);

test('dividir un modelo ahuecado: cada pieza conserva su parte del hueco', async ({ page }) => {
  test.setTimeout(240_000);
  const errs = await abrir(page, 1024, 768);
  // Caja de 100 × 60 × 60 (X −200…−100) ahuecada con pared de 5 mm; barra maciza de 301 mm (X −101…200) pegada.
  const caja = await crear(page, 'box', { width: 100, height: 60, depth: 60 }, [-150, 0, 0]);
  const maciza = await state(page, (s) => s.objects[0].stats.volumeMm3 as number);
  await ejecutar(page, 'hollow_object', { objectId: caja, wallThickness: 5, drainHole: false });
  const ahuecada = await state(page, (s) => s.objects[0].stats.volumeMm3 as number);
  const hueco = maciza - ahuecada;
  expect(hueco).toBeGreaterThan(150_000);
  const barra = await crear(page, 'box', { width: 301, height: 60, depth: 60 }, [49.5, 0, 0]);
  const unido = await ejecutar(page, 'boolean_operation', { op: 'union', targetId: caja, toolIds: [barra] });
  const modelo = await state(page, (s) => s.objects.find((o: any) => o.metadata?.split === undefined).stats.volumeMm3 as number);
  expect(Math.abs(modelo - (ahuecada + 300 * 60 * 60))).toBeLessThan(0.005 * modelo);
  await page.evaluate((id) => (window as any).__s.getState().selectObject?.(id), unido.resultId as string);

  // Dividir desde el panel: cama de 220 × 220 × 160, un corte en X que cae en la barra (lejos de la caja hueca)
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  for (const [label, v] of [['Ancho X (mm)', '220'], ['Fondo Y (mm)', '220'], ['Alto Z (mm)', '160']] as const) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill(v);
    await field.press('Enter');
  }
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir).toBeEnabled({ timeout: 60_000 });
  const planos = await state(page, (s) => s.splitPlanPreview.plan.planes.map((p: any) => [p.axis, p.position]));
  expect(planos.length).toBe(1);
  expect(planos[0][1]).toBeGreaterThan(-95);
  await dividir.click();
  await expect.poll(() => state(page, (s) => s.objects.filter((o: any) => o.metadata?.split).length), { timeout: 180_000 }).toBe(2);
  await page.screenshot({ path: `${EV}/piezas.png` });

  // Medida: las piezas suman el volumen del modelo ahuecado; la de la caja lleva el hueco
  const piezas = await state(page, (s) => s.objects.filter((o: any) => o.metadata?.split).map((o: any) => ({
    code: o.metadata.split.code as string, volume: o.stats.volumeMm3 as number, manifold: o.stats.isManifold as boolean,
  })));
  for (const p of piezas) expect(p.manifold).toBe(true);
  const total = piezas.reduce((s, p) => s + p.volume, 0);
  expect(Math.abs(total - modelo)).toBeLessThan(0.005 * modelo);
  // La pieza de la caja va de X = −200 al plano: maciza pesaría (plano + 200) · 60 · 60; con el hueco, eso menos el hueco.
  const conHueco = [...piezas].sort((a, b) => a.volume - b.volume)[0];
  const rellena = (planos[0][1] + 200) * 60 * 60;
  expect(Math.abs(rellena - hueco - conHueco.volume)).toBeLessThan(0.01 * rellena);
  await expect(page.getByText(/difieren del original/)).toHaveCount(0);

  // El comando `split_for_bed` (el que usa el MCP con la app abierta) da las mismas piezas que el panel; solo cambian las
  // marcas grabadas y la holgura de sus opciones por defecto (decenas de mm³), no el hueco (unos 200 000 mm³)
  await page.evaluate(() => (window as any).__s.getState().undo());
  await expect.poll(() => state(page, (s) => s.objects.filter((o: any) => o.metadata?.split).length)).toBe(0);
  const id = await state(page, (s) => s.objects[0].id as string);
  await ejecutar(page, 'split_for_bed', { id, bedWidthMm: 220, bedDepthMm: 220, bedHeightMm: 160 });
  const porComando = await state(page, (s) => s.objects.filter((o: any) => o.metadata?.split).map((o: any) => o.stats.volumeMm3 as number));
  const ordenar = (v: number[]) => [...v].sort((a, b) => a - b);
  expect(porComando).toHaveLength(2);
  ordenar(porComando).forEach((v, i) => expect(Math.abs(v - ordenar(piezas.map((p) => p.volume))[i])).toBeLessThan(0.001 * v));
  expect(errs, errs.join('\n')).toEqual([]);
});
