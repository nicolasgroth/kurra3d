/**
 * @file e2e/qa36-motor-avisos.spec.ts
 * @description Resultados del motor que salían mal sin aviso, por la interfaz real: Ahuecar un hongo de tallo macizo
 * conserva su altura y el panel dice qué pasó con el orificio; Medir da el volumen correcto de dos
 * cubos huecos encimados; Comprobar encaje no llama «Justo» a dos cubos que solo comparten una arista; Reparar cuenta
 * las caras que traía la malla; el diálogo de roscas acepta la holgura máxima del motor y avisa los pasos muy finos; una
 * pareja que no agarra deja un solo aviso; y Comprobar enroscado no da por enroscado un agujero ya restado que no agarra.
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

const elegir = (page: Page, id: string) => page.evaluate((i) => (window as any).__s.getState().selectObject(i, false), id);

const alto = (page: Page, id: string) =>
  page.evaluate((i) => (window as any).__s.getState().objects.find((o: any) => o.id === i).stats.dimensionsMm[1] as number, id);

/** Cono con la punta hacia abajo y su boca, de radio `radio`, a `altura` mm de la cama. */
async function conoInvertido(page: Page, radio: number, alto: number, altura: number): Promise<string> {
  const id = await crear(page, 'cone', { radius: radio, height: alto, segments: 96 }, [0, 0, 0]);
  await page.evaluate(([i, y]) => (window as any).__s.getState().setObjectTransform(i, { rotation: [Math.PI, 0, 0], position: [0, y, 0] }, true), [id, altura] as const);
  return id;
}

/** Hongo de 45 mm: tallo macizo de 4 mm de diámetro; `techo` es su sombrero. */
async function hongo(page: Page, techo: 'cylinder' | 'cone'): Promise<string> {
  // El cono de la app termina en punta arriba: girado queda hacia abajo, y mide 2 mm de radio donde entra el tallo.
  const sombrero = techo === 'cylinder'
    ? await crear(page, techo, { radius: 20, height: 15, segments: 96 }, [0, 30, 0])
    : await conoInvertido(page, 20, 16.67, 45);
  const tallo = await crear(page, 'cylinder', { radius: 2, height: 30.5, segments: 48 }, [0, 0, 0]);
  const { resultId } = await ejecutar(page, 'boolean_operation', { op: 'union', targetId: sombrero, toolIds: [tallo] });
  await elegir(page, resultId as string);
  return resultId as string;
}

async function ahuecar(page: Page, pared?: string): Promise<void> {
  const panel = panelDe(page);
  await panel.getByRole('button', { name: 'Ahuecar…' }).click();
  const drenaje = panel.getByRole('checkbox', { name: /drenaje/i });
  if (!(await drenaje.isChecked())) await drenaje.check();
  if (pared) await panel.getByRole('spinbutton', { name: /pared/i }).fill(pared);
  await panel.getByRole('button', { name: /^Ahuecar$/ }).click();
}

test.describe('Ahuecar con orificio de drenaje', () => {
  test('hongo de sombrero plano: el orificio va al lado del tallo, el panel lo dice y la pieza no se corta', async ({ page }) => {
    test.setTimeout(120_000);
    const errs = await abrir(page, 1440, 900);
    const id = await hongo(page, 'cylinder');
    const antes = await alto(page, id);
    expect(antes).toBeCloseTo(45, 1);
    await ahuecar(page);
    const nota = panelDe(page).getByTestId('hollow-drain-note');
    await expect(nota).toContainText('se corrió al lado del punto más bajo', { timeout: 60_000 });
    expect(await alto(page, id)).toBeCloseTo(antes, 1);
    await page.evaluate(() => (window as any).__s.getState().undo());
    await expect(nota).toHaveCount(0);
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('hongo en punta: el orificio va más arriba, y con el radio que ofrece el panel queda junto al punto más bajo', async ({ page }) => {
    test.setTimeout(120_000);
    const errs = await abrir(page, 1024, 768);
    const id = await hongo(page, 'cone');
    const antes = await alto(page, id);
    await ahuecar(page);
    const nota = panelDe(page).getByTestId('hollow-drain-note');
    await expect(nota).toContainText(/quedó más arriba, hasta \d(,\d)? mm.*prueba con un radio de \d(,\d)? mm/, { timeout: 60_000 });
    await nota.scrollIntoViewIfNeeded();
    await expect(nota).toBeInViewport();
    expect(await alto(page, id)).toBeCloseTo(antes, 1);
    const radio = (await nota.textContent())!.match(/prueba con un radio de (\d(?:,\d)?) mm/)![1];
    await page.evaluate(() => (window as any).__s.getState().undo());
    await expect(nota).toHaveCount(0);
    await panelDe(page).getByRole('spinbutton', { name: /radio/i }).fill(radio.replace(',', '.'));
    await panelDe(page).getByRole('button', { name: /^Ahuecar$/ }).click();
    await expect(nota).toContainText('se corrió al lado del punto más bajo', { timeout: 60_000 });
    expect(await alto(page, id)).toBeCloseTo(antes, 1);
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('copa de base delgada, con los valores por defecto: el orificio se hace sin aviso y el tallo queda entero', async ({ page }) => {
    test.setTimeout(120_000);
    const errs = await abrir(page, 1024, 768);
    const boca = await conoInvertido(page, 30, 40, 81);
    const partes = [await crear(page, 'cylinder', { radius: 30, height: 5, segments: 96 }, [0, 0, 0]), await crear(page, 'cylinder', { radius: 4, height: 44, segments: 48 }, [0, 4.5, 0])];
    const { resultId } = await ejecutar(page, 'boolean_operation', { op: 'union', targetId: boca, toolIds: partes });
    const id = resultId as string;
    await elegir(page, id);
    await ahuecar(page);
    const hecho = () => page.evaluate((i) => (window as any).__s.getState().objects.find((o: any) => o.id === i).hollow as { drainHole?: boolean } | undefined, id);
    await expect.poll(hecho, { timeout: 60_000 }).toMatchObject({ enabled: true, drainHole: true });
    await expect(panelDe(page).getByTestId('hollow-drain-note')).toHaveCount(0);
    expect(await alto(page, id)).toBeCloseTo(81, 1);
    // Los bordes del orificio están en la cama; el del tallo, donde nace de la base, sigue completo.
    const bordes = await page.evaluate((i) => {
      const p = (window as any).__s.getState().objects.find((o: any) => o.id === i).mesh.positions as Float32Array;
      let cama = 0, tallo = 0;
      for (let v = 0; v < p.length; v += 3) {
        const r = Math.hypot(p[v], p[v + 2]);
        if (Math.abs(p[v + 1]) < 0.01 && r < 5) cama++;
        if (Math.abs(p[v + 1] - 5) < 0.05 && Math.abs(r - 4) < 0.05) tallo++;
      }
      return { cama, tallo };
    }, id);
    expect(bordes.cama).toBeGreaterThanOrEqual(24);
    expect(bordes.tallo).toBeGreaterThanOrEqual(48);
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('copa de base delgada inclinada 25°: el panel dice cuánto queda detrás de la rendija de la base', async ({ page }) => {
    test.setTimeout(120_000);
    const errs = await abrir(page, 1024, 768);
    const boca = await conoInvertido(page, 30, 40, 81);
    const partes = [await crear(page, 'cylinder', { radius: 30, height: 5, segments: 96 }, [0, 0, 0]), await crear(page, 'cylinder', { radius: 4, height: 44, segments: 48 }, [0, 4.5, 0])];
    const { resultId } = await ejecutar(page, 'boolean_operation', { op: 'union', targetId: boca, toolIds: partes });
    const id = resultId as string;
    await page.evaluate(([i, a]) => (window as any).__s.getState().setObjectTransform(i, { rotation: [a, 0, 0] }, true), [id, (25 * Math.PI) / 180] as const);
    await elegir(page, id);
    // Con una pared de 2,3 mm, el hueco de la base mide 0,4 mm de alto.
    await ahuecar(page, '2.3');
    const nota = panelDe(page).getByTestId('hollow-drain-note').filter({ hasText: 'no se vacía' });
    await expect(nota).toContainText(/1 parte del hueco no se vacía.*el paso hasta él mide menos de 0,8 mm.*unos \d.* de resina/, { timeout: 60_000 });
    await nota.scrollIntoViewIfNeeded();
    await expect(nota).toBeInViewport();
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('caja con un orificio de radio 25: el panel dice que se lleva el piso, no una pata', async ({ page }) => {
    const errs = await abrir(page, 1024, 768);
    const id = await crear(page, 'box', { width: 60, height: 60, depth: 60 }, [0, 0, 0]);
    await elegir(page, id);
    const panel = panelDe(page);
    await panel.getByRole('button', { name: 'Ahuecar…' }).click();
    const drenaje = panel.getByRole('checkbox', { name: /drenaje/i });
    if (!(await drenaje.isChecked())) await drenaje.check();
    await panel.getByRole('spinbutton', { name: /radio/i }).fill('25');
    await panel.getByRole('button', { name: /^Ahuecar$/ }).click();
    const nota = panel.getByTestId('hollow-drain-note');
    await expect(nota).toContainText(/buena parte del piso: ahí la pieza conserva el \d+ % de su sección/, { timeout: 60_000 });
    await expect(nota).not.toContainText(/pata|columna|barra/);
    expect(errs, errs.join('\n')).toEqual([]);
  });

  test('losa sobre columnas huecas y una base: el orificio va en la losa, el panel dice a qué altura y las columnas siguen enteras', async ({ page }) => {
    test.setTimeout(120_000);
    const errs = await abrir(page, 1024, 768);
    const losa = await crear(page, 'box', { width: 60, height: 15, depth: 60 }, [0, 32.5, 0]);
    const partes = [await crear(page, 'box', { width: 60, height: 3, depth: 60 }, [0, 0, 0])];
    for (const [x, z] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) {
      partes.push(await crear(page, 'cylinder', { radius: 3.5, height: 32, segments: 48 }, [x, 1, z]));
    }
    const { resultId } = await ejecutar(page, 'boolean_operation', { op: 'union', targetId: losa, toolIds: partes });
    const id = resultId as string;
    await elegir(page, id);
    const antes = await alto(page, id);
    expect(antes).toBeCloseTo(47.5, 1);
    await ahuecar(page);
    const nota = panelDe(page).getByTestId('hollow-drain-note');
    await expect(nota).toContainText(/quedó más arriba, hasta 3\d(,\d)? mm sobre el punto más bajo.*no se vacía.*prueba con un radio de \d(,\d)? mm/, { timeout: 60_000 });
    expect(await alto(page, id)).toBeCloseTo(antes, 1);
    // El borde donde cada columna nace de la base sigue completo: ninguna se cortó.
    const columnas = await page.evaluate((i) => {
      const p = (window as any).__s.getState().objects.find((o: any) => o.id === i).mesh.positions as Float32Array;
      const cerca = [0, 0, 0, 0];
      for (let v = 0; v < p.length; v += 3) if (Math.abs(p[v + 1] - 3) < 0.05 && Math.abs(Math.hypot(Math.abs(p[v]) - 20, Math.abs(p[v + 2]) - 20) - 3.5) < 0.05) cerca[(p[v] > 0 ? 1 : 0) + (p[v + 2] > 0 ? 2 : 0)]++;
      return cerca;
    }, id);
    for (const n of columnas) expect(n).toBeGreaterThanOrEqual(48);
    expect(errs, errs.join('\n')).toEqual([]);
  });
});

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
  expect(r.actions).toMatchObject({ removedDegenerateFaces: 0, removedDuplicateFaces: 0, removedLooseFaces: 2 });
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

test('Roscas: una tuerca con demasiada holgura se crea con su aviso a la vista, y la pareja no dice que enrosca', async ({ page }) => {
  const errs = await abrir(page, 1024, 768);
  const crear = async (diametro: string, holgura: string, tipo?: string) => {
    await page.evaluate(() => (window as any).__s.getState().setActiveDialog('thread'));
    if (tipo) await page.locator('#thread-kind').selectOption(tipo);
    for (const [campo, valor] of [['#thread-diam', diametro], ['#thread-clear', holgura]]) {
      await page.locator(campo).fill(valor);
      await page.locator(campo).press('Enter');
    }
    await page.getByRole('dialog').or(page.locator('.kura-panel')).getByRole('button', { name: /^Crear|^Generar/ }).last().click();
  };
  const aviso = (texto: string) => page.locator('.kura-toast').filter({ hasText: texto });
  await crear('3', '1,3', 'nut');
  await expect(aviso('Con 1,3 mm de holgura la rosca atraviesa la tuerca: sale perforada o en tiras y no sirve. Usa 0,27 mm o menos.')).toBeVisible();
  await expect(aviso('Creado')).toBeVisible();
  await page.evaluate(() => (window as any).__s.getState().resetMessages());

  await page.evaluate(() => (window as any).__s.getState().setActiveDialog('thread'));
  await page.getByRole('checkbox', { name: 'Crear la pareja que enrosca' }).check();
  await crear('8', '1');
  await expect(aviso('No enrosca: con 1 mm de holgura la rosca casi no agarra. Usa 0,7 mm o menos.')).toBeVisible({ timeout: 30_000 });
  // Un solo aviso, que dice las dos cosas y trae su «Deshacer»; en Mensajes tampoco queda otro.
  await expect(page.locator('.kura-toast')).toHaveCount(1);
  await expect(page.locator('.kura-toast')).toContainText('Creado: ');
  expect(await page.evaluate(() => (window as any).__s.getState().toastHistory.length)).toBe(1);
  await page.locator('.kura-toast').getByRole('button', { name: 'Deshacer' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(1);
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Roscas: un paso muy fino propone una holgura que agarra y dice que no se puede imprimir', async ({ page }) => {
  const errs = await abrir(page, 1024, 768);
  await page.evaluate(() => (window as any).__s.getState().setActiveDialog('thread'));
  const nota = page.getByText('Paso muy fino para imprimir');
  await expect(nota).toHaveCount(0);
  await page.locator('#thread-pitch').fill('0,25');
  await page.locator('#thread-pitch').press('Enter');
  await expect(page.locator('#thread-clear')).toHaveValue('0,1');
  await expect(nota).toBeVisible();
  await page.locator('#thread-pitch').fill('1,25');
  await page.locator('#thread-pitch').press('Enter');
  await expect(nota).toHaveCount(0);
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Comprobar enroscado: un agujero roscado ya restado de un bloque agarra con holgura normal y no con 1 mm', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  const colocar = (id: string, y: number) => page.evaluate(([i, alto]) => (window as any).__s.getState().setObjectTransform(i, { position: [0, alto, 0] }, true), [id, y] as const);
  for (const [clearanceMm, status, mensaje] of [[0.35, 'ok', /^Enrosca: /], [1, 'loose', /^No enrosca: donde están/]] as const) {
    const bloque = await crear(page, 'box', { width: 30, height: 10, depth: 30 }, [0, 0, 0]);
    const { id: agujero } = await ejecutar(page, 'create_thread', { kind: 'hole', diameterMm: 8, lengthMm: 12, clearanceMm });
    await colocar(agujero as string, 0);
    const { resultId } = await ejecutar(page, 'boolean_operation', { op: 'subtract', targetId: bloque, toolIds: [agujero] });
    const { id: perno } = await ejecutar(page, 'create_thread', { kind: 'bolt', diameterMm: 8, lengthMm: 25 });
    await colocar(perno as string, 0);
    // Ocho pasos sobre la cama: pasada la cabeza del perno y en fase con su rosca.
    await colocar(resultId as string, 10);
    const r = await ejecutar(page, 'check_screw_fit', { maleId: perno, femaleId: resultId, leadMm: 1.25 });
    expect(r).toMatchObject({ status, checked: 'pieces', fits: status === 'ok' });
    expect(r.message).toMatch(mensaje);
    await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { position: [60, 10, 0] }, true), resultId as string);
    expect(await ejecutar(page, 'check_screw_fit', { maleId: perno, femaleId: resultId, leadMm: 1.25 })).toMatchObject({ status: 'unchecked', reason: 'apart', checked: 'none', fits: false });
    await page.evaluate(() => (window as any).__s.setState({ objects: [], selectedIds: [] }));
  }
  expect(errs, errs.join('\n')).toEqual([]);
});

test('Reparar: con un agujero grande cerrado, el resumen y la advertencia quedan los dos a la vista', async ({ page }) => {
  const errs = await abrir(page, 1024, 768);
  const id = await page.evaluate(async () => (await (window as any).__s.getState().createPrimitive('box', { width: 40, height: 40, depth: 40 })).id);
  await page.evaluate((i) => {
    const store = (window as any).__s;
    store.setState((s: any) => ({ objects: s.objects.map((o: any) => (o.id === i ? { ...o, mesh: { positions: o.mesh.positions, indices: o.mesh.indices.slice(6) } } : o)) }));
    store.getState().resetMessages();
    void store.getState().repairObjectMesh(i);
  }, id);
  await expect(page.locator('.kura-toast').filter({ hasText: '1 agujero cerrado' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.kura-toast')).toHaveCount(2);
  expect(errs, errs.join('\n')).toEqual([]);
});
