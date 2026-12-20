/**
 * @file e2e/qa26-dividir.spec.ts
 * @description QA26 (lote 7, interfaz Clásica) del área Dividir y uniones: corte por plano con conectores (tarugo, clavija
 * cuadrada y cola de milano; ejes, desplazamiento con coma, tolerancia, cantidad, una mitad, deshacer), Dividir para
 * imprimir con una pieza hueca, pintada y girada, instrucciones de armado, Preparar/Volver a armar y guardar/reabrir `.kura`.
 * La geometría se mide con `manifold-3d` en el propio recorrido (independiente del motor de la app).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import Module from 'manifold-3d';
import { abrirWeb, abrirKuraPorBoton, crearPrimitiva, guardarDescarga, nObjetos, pasosAtras, recargar, resumenEscena } from './qa26-helpers';

type Malla = { nombre: string; pos: number[]; idx: number[]; rot: number[] };
let wasm: any;
async function W() { if (!wasm) { wasm = await Module(); wasm.setup(); } return wasm; }

type OpcCorte = { eje?: string; off?: string; tipo?: string; diam?: string; prof?: string; tol?: string; cant?: string; mitad?: string };

/** Abre el panel Cortar con la tecla C, rellena los campos reales y (opcional) pulsa «Ejecutar Corte». */
async function cortarUI(page: Page, id: string, o: OpcCorte, ejecutar = true) {
  await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), id);
  await page.keyboard.press('c');
  await page.locator('#cut-axis').waitFor();
  const sel = async (idc: string, v?: string) => { if (v !== undefined) await page.locator('#' + idc).selectOption(v); };
  await sel('cut-axis', o.eje); await sel('cut-conn', o.tipo); await sel('cut-keep', o.mitad);
  const num = async (idc: string, v?: string) => { if (v !== undefined) { const e = page.locator('#' + idc); await e.fill(v); await e.press('Tab'); } };
  await num('cut-offset-number', o.off); await num('cut-size', o.diam); await num('cut-depth', o.prof); await num('cut-tol', o.tol); await num('cut-count', o.cant);
  await page.waitForTimeout(600);
  if (ejecutar) {
    const b = page.getByRole('button', { name: 'Ejecutar Corte' });
    await expect(b).toBeEnabled({ timeout: 10_000 });
    await b.click();
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation), { timeout: 60_000 }).toBeNull();
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.some((x: any) => /mitad [AB]/.test(x.name))), { timeout: 30_000 }).toBe(true);
  }
}

async function mallas(page: Page): Promise<Malla[]> {
  return page.evaluate(async () => {
    const { applyTransformToMesh } = await import('/src/engine/primitives.ts');
    return (window as any).__s.getState().objects.map((o: any) => {
      const m = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
      return { nombre: o.name, pos: Array.from(m.positions), idx: Array.from(m.indices), rot: o.rotation };
    });
  });
}
async function man(m: { pos: number[]; idx: number[] }, shift: number[] = [0, 0, 0]) {
  const w = await W();
  const p = new Float32Array(m.pos.length);
  for (let i = 0; i < p.length; i++) p[i] = m.pos[i] + shift[i % 3];
  const mesh = new w.Mesh({ numProp: 3, vertProperties: p, triVerts: new Uint32Array(m.idx) });
  mesh.merge();
  return new w.Manifold(mesh); // lanza si la malla no es un sólido cerrado
}
const caja = async (min: number[], max: number[]) => (await W()).Manifold.cube([max[0] - min[0], max[1] - min[1], max[2] - min[2]], false).translate(min);
const bbox = (m: { pos: number[] }) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < m.pos.length; i++) { mn[i % 3] = Math.min(mn[i % 3], m.pos[i]); mx[i % 3] = Math.max(mx[i % 3], m.pos[i]); } return { mn, mx }; };

/**
 * Mide el corte de una caja alineada sin giro. Las mitades pueden quedar separadas; se rearman por sus extremos lejanos
 * (planos) y se mide: sobresalientes (machos) y huecos (hembras) contra la caja de cada lado, solape y holgura mínima.
 */
async function medirCorte(page: Page, caja0: { mn: number[]; mx: number[] }, ejeI: number, corte: number) {
  const ms = await mallas(page);
  const A = ms.find((m) => /mitad A/.test(m.nombre))!, B = ms.find((m) => /mitad B/.test(m.nombre))!;
  const bA = bbox(A), bB = bbox(B);
  const mA0 = await man(A), mB0 = await man(B); // lanzan si alguna no cierra
  let mejor: any = null;
  for (const [la, lb] of [['mn', 'mx'], ['mx', 'mn']] as const) {
    const sa = [0, 1, 2].map((k) => caja0[la][k] - bA[la][k]);
    const sb = [0, 1, 2].map((k) => caja0[lb][k] - bB[lb][k]);
    const mAa = await man(A, sa), mBa = await man(B, sb);
    const inter = mAa.intersect(mBa).volume();
    const un = { mn: [0, 1, 2].map((k) => Math.min(bA.mn[k] + sa[k], bB.mn[k] + sb[k])), mx: [0, 1, 2].map((k) => Math.max(bA.mx[k] + sa[k], bB.mx[k] + sb[k])) };
    const fuera = [0, 1, 2].reduce((a, k) => a + Math.max(0, caja0.mn[k] - un.mn[k]) + Math.max(0, un.mx[k] - caja0.mx[k]), 0);
    const puntaje = Math.abs(inter) + fuera * 1000;
    if (!mejor || puntaje < mejor.puntaje) mejor = { puntaje, aBaja: la === 'mn', mAa, mBa, inter };
  }
  const lo = await caja(caja0.mn, caja0.mx.map((v, k) => (k === ejeI ? corte : v)));
  const hi = await caja(caja0.mn.map((v, k) => (k === ejeI ? corte : v)), caja0.mx);
  const cA = mejor.aBaja ? lo : hi, cB = mejor.aBaja ? hi : lo;
  const machos = [mejor.mAa.subtract(cA), mejor.mBa.subtract(cB)];
  const hembras = [cA.subtract(mejor.mAa), cB.subtract(mejor.mBa)];
  const nMachos = machos.reduce((a, m) => a + m.decompose().length, 0), vMachos = machos.reduce((a, m) => a + m.volume(), 0);
  const nHembras = hembras.reduce((a, m) => a + m.decompose().length, 0), vHembras = hembras.reduce((a, m) => a + m.volume(), 0);
  const macho = machos[0].volume() > machos[1].volume() ? machos[0] : machos[1];
  const receptora = machos[0].volume() > machos[1].volume() ? mejor.mBa : mejor.mAa;
  const holgura = vMachos > 0 ? macho.minGap(receptora, 5) : null;
  return {
    n: ms.length, volA: mA0.volume(), volB: mB0.volume(), nMachos, vMachos, nHembras, vHembras, interf: mejor.inter as number, holgura,
    rotB: B.rot, otros: ms.filter((m) => !/mitad [AB]/.test(m.nombre)).map((m) => m.nombre),
  };
}

const CAJA = { mn: [-20, 20, -20], mx: [20, 60, 20] };
const V_CAJA = 64000;
const limpiar = (page: Page) => page.evaluate(() => (window as any).__s.setState({ objects: [], selectedIds: [] }));
async function cmd(page: Page, command: string, params: Record<string, unknown>) {
  const r = await page.evaluate(async ([c, p]) => (window as any).__s.getState().executeCommand({ id: `qa-${Math.random()}`, command: c, params: p }), [command, params] as const);
  if (!r.ok) throw new Error(`${command}: ${JSON.stringify(r).slice(0, 300)}`);
  return r.result;
}
const resumen = (page: Page) => page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => ({ n: o.name, v: Math.round(o.stats.volumeMm3), ok: o.stats.isManifold })));

async function cortarYMedir(page: Page, o: OpcCorte, ejeI: number, corte: number) {
  const id = await crearPrimitiva(page, 'box', 'Caja', [0, 20, 0], { width: 40, height: 40, depth: 40 });
  await cortarUI(page, id, o);
  const r = await medirCorte(page, CAJA, ejeI, corte);
  await limpiar(page);
  return r;
}

// Fórmulas: macho = n·π·r²·p (cilindro) ; hembra = n·π·(r+tol)²·(p+tol)
const piR2 = (r: number) => Math.PI * r * r;

test.describe('corte por plano con conectores', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => { page = await browser.newPage(); errs = await abrirWeb(page); });
  test.afterAll(async () => { await page.close(); });

  test('tarugo cilíndrico en Z (eje y interno): volumen, cantidad, cierre, solape cero y holgura = tolerancia', async () => {
    test.setTimeout(120_000);
    const r = await cortarYMedir(page, { eje: 'y', tipo: 'dowel', diam: '8', prof: '6', tol: '0,25', cant: '2' }, 1, 40);
    expect(r.n).toBe(2);
    expect(r.nMachos).toBe(2); expect(r.nHembras).toBe(2);
    expect(r.vMachos).toBeGreaterThan(0.95 * 2 * piR2(4) * 6); expect(r.vMachos).toBeLessThan(1.001 * 2 * piR2(4) * 6);
    expect(r.vHembras).toBeGreaterThan(0.95 * 2 * piR2(4.25) * 6.25); expect(r.vHembras).toBeLessThan(1.001 * 2 * piR2(4.25) * 6.25);
    expect(r.volA + r.volB).toBeCloseTo(V_CAJA + r.vMachos - r.vHembras, 0);
    expect(Math.abs(r.interf)).toBeLessThan(0.01);
    expect(r.holgura!).toBeGreaterThan(0.95 * 0.25); expect(r.holgura!).toBeLessThan(1.05 * 0.25);
  });

  test('tarugo en X con desplazamiento «5,5» (coma): el corte cae en 5,5 y el volumen cuadra', async () => {
    test.setTimeout(120_000);
    const r = await cortarYMedir(page, { eje: 'x', off: '5,5', tipo: 'dowel', diam: '8', prof: '6', tol: '0,25', cant: '2' }, 0, 5.5);
    expect(r.nMachos).toBe(2); expect(r.nHembras).toBe(2);
    expect(r.volA + r.volB).toBeCloseTo(V_CAJA + r.vMachos - r.vHembras, 0);
    expect(Math.abs(r.interf)).toBeLessThan(0.01);
    expect(Math.min(r.volA, r.volB)).toBeGreaterThan(14.5 * 1600 - r.vHembras - 1);
    expect(r.holgura!).toBeGreaterThan(0.2);
  });

  test('tarugo en Y de usuario (eje z interno), 3 conectores, desplazamiento «-7,5»: 3 machos y 3 huecos', async () => {
    test.setTimeout(120_000);
    const r = await cortarYMedir(page, { eje: 'z', off: '-7,5', tipo: 'dowel', diam: '8', prof: '6', tol: '0,25', cant: '3' }, 2, 7.5);
    expect(r.nMachos).toBe(3); expect(r.nHembras).toBe(3);
    expect(r.volA + r.volB).toBeCloseTo(V_CAJA + r.vMachos - r.vHembras, 0);
    expect(Math.abs(r.interf)).toBeLessThan(0.01);
  });

  for (const [tol, cant] of [['0,05', '1'], ['1', '4']] as const) {
    test(`tolerancia en los extremos del rango (${tol}) con ${cant} conector(es): holgura medida = tolerancia`, async () => {
      test.setTimeout(120_000);
      const r = await cortarYMedir(page, { eje: 'y', tipo: 'dowel', diam: '6', prof: '6', tol, cant }, 1, 40);
      expect(r.nMachos).toBe(+cant); expect(r.nHembras).toBe(+cant);
      const t = Number(tol.replace(',', '.'));
      expect(r.holgura!).toBeGreaterThan(0.95 * t); expect(r.holgura!).toBeLessThan(1.05 * t);
      expect(Math.abs(r.interf)).toBeLessThan(0.01);
    });
  }

  test('clavija cuadrada: cantidad y cierre; el macho entra (sin solape)', async () => {
    test.setTimeout(120_000);
    const r = await cortarYMedir(page, { eje: 'y', tipo: 'peg', diam: '8', prof: '6', tol: '0,5', cant: '3' }, 1, 40);
    expect(r.nMachos).toBe(3); expect(r.nHembras).toBe(3);
    expect(r.volA + r.volB).toBeCloseTo(V_CAJA + r.vMachos - r.vHembras, 0);
    expect(Math.abs(r.interf)).toBeLessThan(0.01);
    expect(r.holgura!).toBeGreaterThan(0.2);
  });

  test('clavija cuadrada: la holgura medida es la tolerancia pedida (0,5 mm)', async () => {
    test.setTimeout(120_000);
    const r = await cortarYMedir(page, { eje: 'y', tipo: 'peg', diam: '8', prof: '6', tol: '0,5', cant: '2' }, 1, 40);
    expect(r.holgura!).toBeGreaterThan(0.5 - 0.02); expect(r.holgura!).toBeLessThan(0.5 + 0.02);
  });

  test('cola de milano en Y y en X: cantidad, cierre, sin solape y holgura positiva', async () => {
    test.setTimeout(160_000);
    for (const [eje, k, corte] of [['y', 1, 40], ['x', 0, 0]] as const) {
      const r = await cortarYMedir(page, { eje, tipo: 'dovetail', diam: '10', prof: '8', tol: '0,5', cant: '2' }, k, corte);
      expect(r.nMachos, eje).toBe(2); expect(r.nHembras, eje).toBe(2);
      expect(r.volA + r.volB, eje).toBeCloseTo(V_CAJA + r.vMachos - r.vHembras, 0);
      expect(Math.abs(r.interf), eje).toBeLessThan(0.01);
      expect(r.holgura!, eje).toBeGreaterThan(0.2);
    }
  });

  test('valores fuera de rango: profundidad > máximo, plano fuera de la pieza y tolerancia 0, 5, texto o negativa no ejecutan', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 20, 0], { width: 40, height: 40, depth: 40 });
    await cortarUI(page, id, { eje: 'y', tipo: 'dowel', prof: '30' }, false);
    await expect(page.getByRole('alert').filter({ hasText: /profundidad/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ejecutar Corte' })).toBeDisabled();
    await page.locator('#cut-depth').fill('6'); await page.locator('#cut-depth').press('Tab');
    await page.locator('#cut-offset-number').fill('30'); await page.locator('#cut-offset-number').press('Tab');
    await page.waitForTimeout(500);
    await expect(page.getByRole('button', { name: 'Ejecutar Corte' })).toBeDisabled();
    await page.locator('#cut-offset-number').fill('0'); await page.locator('#cut-offset-number').press('Tab');
    for (const v of ['0', '5', 'abc', '-1', '0,04', '1,01']) {
      const e = page.locator('#cut-tol'); await e.fill(v); await e.press('Tab'); await page.waitForTimeout(300);
      await expect(page.getByRole('button', { name: 'Ejecutar Corte' }), `tolerancia ${v}`).toBeDisabled();
    }
    await page.keyboard.press('Escape');
    expect(await nObjetos(page)).toBe(1);
    await limpiar(page);
  });

  test('pieza girada y con escala no uniforme: las dos mitades cierran y el volumen cuadra con el del mundo (con tarugo)', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 30, 0], { width: 40, height: 40, depth: 40 });
    await cmd(page, 'transform_object', { id, rotation: [0, 0.4, 0], scale: [1, 1.5, 1] });
    await cortarUI(page, id, { eje: 'y', tipo: 'dowel', off: '3', diam: '8', prof: '6', tol: '0,25', cant: '2' });
    const ms = await mallas(page);
    expect(ms).toHaveLength(2);
    const vols = await Promise.all(ms.map(async (m) => (await man(m)).volume()));
    // 40·40·40·1.5 = 96000, menos 2 huecos y más 2 machos (≈ −104 mm³ como en la caja sin girar)
    expect(vols[0] + vols[1]).toBeGreaterThan(96000 - 160); expect(vols[0] + vols[1]).toBeLessThan(96000 - 40);
    expect((await resumen(page)).every((o: any) => o.ok)).toBe(true);
    await limpiar(page);
  });

  test('pieza hueca: el corte con conectores se rechaza con motivo (no deja un macho en el aire)', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 20, 0], { width: 40, height: 40, depth: 40 });
    await cmd(page, 'hollow_object', { id, wallThickness: 2.2 });
    await cortarUI(page, id, { eje: 'y', tipo: 'dowel', diam: '8', prof: '6', tol: '0,25', cant: '2' }, false);
    await expect(page.getByRole('button', { name: 'Ejecutar Corte' })).toBeDisabled();
    await expect(page.getByRole('alert').filter({ hasText: /conector/i }).first()).toBeVisible();
    // sin conectores sí corta y las mitades cierran
    await page.locator('#cut-conn').selectOption('none');
    await page.getByRole('button', { name: 'Ejecutar Corte' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 30_000 }).toBe(2);
    expect((await resumen(page)).every((o: any) => o.ok)).toBe(true);
    await limpiar(page);
  });

  test('conservar una sola mitad y deshacer/rehacer es un solo paso exacto', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 20, 0], { width: 40, height: 40, depth: 40 });
    const p0 = await pasosAtras(page);
    await cortarUI(page, id, { eje: 'y', tipo: 'dowel', mitad: 'positive' });
    const una = await resumen(page);
    expect(una).toHaveLength(1);
    expect(una[0].ok).toBe(true);
    expect(await pasosAtras(page)).toBe(p0 + 1);
    await page.keyboard.press('Control+z');
    await expect.poll(() => resumen(page).then((r) => r.length)).toBe(1);
    expect((await resumen(page))[0]).toMatchObject({ n: 'Caja', v: V_CAJA });
    expect(await pasosAtras(page)).toBe(p0);
    await page.keyboard.press('Control+y');
    await expect.poll(() => resumen(page).then((r) => r[0].n)).toMatch(/mitad/);
    expect(await resumen(page)).toEqual(una);
    await limpiar(page);
    expect(errs, errs.join('\n')).toEqual([]);
  });
});

test('Dividir una pieza hueca, pintada y girada por cama chica: volumen, cierre, colores, 1 paso, instrucciones, Preparar/Volver a armar y .kura', async ({ page }) => {
  test.setTimeout(300_000);
  const errs = await abrirWeb(page);
  const id = await crearPrimitiva(page, 'box', 'Hueca <b>|*', [0, 20, 0], { width: 90, height: 40, depth: 40 });
  await cmd(page, 'hollow_object', { id, wallThickness: 2.2 });
  const o0 = await page.evaluate((i) => { const o = (window as any).__s.getState().objects.find((x: any) => x.id === i); const p = o.mesh.positions; let hx = -Infinity, lx = Infinity, mid = 0; for (let k = 0; k < p.length; k += 3) { hx = Math.max(hx, p[k]); lx = Math.min(lx, p[k]); } mid = (hx + lx) / 2; return { vol: o.stats.volumeMm3 as number, c: [mid, 0, 0], hx, lx }; }, id);
  await page.evaluate(() => (window as any).__s.getState().setPaintSettings({ paintRadiusMm: 18 }));
  await cmd(page, 'paint_object', { id, color: '#ef4444', localPoint: [o0.hx, 0, 0] });
  await cmd(page, 'paint_object', { id, color: '#22c55e', localPoint: [o0.lx, 0, 0] });
  await cmd(page, 'transform_object', { id, rotation: [0, 0, 0.35] });
  const colores0 = await page.evaluate((i) => [...new Set((window as any).__s.getState().objects.find((x: any) => x.id === i).mesh.faceColors ?? [])], id);
  expect(colores0).toEqual(expect.arrayContaining(['#ef4444', '#22c55e']));
  await page.evaluate((i) => (window as any).__s.getState().setSelection([i]), id);
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  for (const label of ['Ancho X (mm)', 'Fondo Y (mm)', 'Alto Z (mm)']) { const f = page.getByLabel(label, { exact: true }); await f.fill('50'); await f.press('Enter'); }
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir).toBeEnabled({ timeout: 120_000 });
  const p0 = await pasosAtras(page);
  await dividir.click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.filter((o: any) => o.metadata?.split).length), { timeout: 180_000 }).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation), { timeout: 60_000 }).toBeNull();
  expect(await pasosAtras(page)).toBe(p0 + 1);
  const info = await page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => ({ n: o.name, v: o.stats.volumeMm3 as number, ok: o.stats.isManifold as boolean, cols: [...new Set(o.mesh.faceColors ?? [])] as string[] })));
  expect(info.length).toBeGreaterThan(1);
  expect(info.every((o: any) => o.ok)).toBe(true);
  const suma = info.reduce((a: number, o: any) => a + o.v, 0);
  expect(Math.abs(suma - o0.vol) / o0.vol).toBeLessThan(0.01); // conserva el hueco (no es la caja maciza de 144000)
  const todos = new Set(info.flatMap((o: any) => o.cols));
  expect(todos.has('#ef4444')).toBe(true); expect(todos.has('#22c55e')).toBe(true);
  // cada pieza es un sólido cerrado medido por fuera
  for (const m of await mallas(page)) await man(m);
  const res0 = await resumenEscena(page);
  // instrucciones: el nombre con marcas HTML/Markdown se escapa
  await page.evaluate(() => (window as any).__s.getState().setSelection([(window as any).__s.getState().objects[0].id]));
  await page.getByRole('button', { name: 'Instrucciones de armado' }).first().click();
  await page.getByTestId('asm-instr').waitFor();
  const pasosUI = await page.locator('[data-testid^="asm-instr-step-"]').count();
  expect(pasosUI).toBe(info.length);
  const dMd = page.waitForEvent('download'); await page.getByRole('button', { name: 'Markdown' }).click();
  const md = readFileSync((await (await dMd).path())!, 'utf8');
  console.log('ARM md', md.replace(/\n/g, ' ~ ').slice(0, 900));
  expect(md).not.toMatch(/<b>/);
  const dHtml = page.waitForEvent('download'); await page.getByRole('button', { name: 'HTML' }).click();
  const html = readFileSync((await (await dHtml).path())!, 'utf8');
  expect(html).not.toMatch(/<b>\|/);
  expect(html).not.toMatch(/<script/i);
  await page.keyboard.press('Escape');
  // preparar / volver a armar
  await page.getByRole('button', { name: 'Preparar para imprimir' }).first().click();
  await page.waitForTimeout(2500);
  const vb = page.getByRole('button', { name: 'Volver a armar' }).first();
  await expect(vb).toBeVisible({ timeout: 10_000 });
  const antesV = await pasosAtras(page);
  await vb.click(); await page.waitForTimeout(1500);
  const res1 = await resumenEscena(page);
  const dif = res1.objetos.flatMap((o: any, i: number) => o.pos.map((v: number, k: number) => Math.abs(v - res0.objetos[i].pos[k])));
  expect(Math.max(...dif)).toBeLessThan(0.01);
  console.log('pasos preparar/volver', antesV, await pasosAtras(page));
  // guardar y reabrir
  await page.evaluate(() => (window as any).__s.getState().clearSelection());
  const g = await guardarDescarga(page);
  await recargar(page, true);
  await abrirKuraPorBoton(page, { name: 'dividida.kura', mimeType: 'application/octet-stream', buffer: g.bytes });
  await expect.poll(() => nObjetos(page), { timeout: 60_000 }).toBe(res0.objetos.length);
  const res2 = await resumenEscena(page);
  res2.objetos.forEach((o: any, i: number) => { expect(o.nombre).toBe(res0.objetos[i].nombre); expect(o.vol).toBe(res0.objetos[i].vol); expect(o.suma).toBe(res0.objetos[i].suma); });
  expect(await page.evaluate(() => (window as any).__s.getState().objects.filter((o: any) => o.metadata?.split).length)).toBe(info.length);
  const cols2 = await page.evaluate(() => [...new Set((window as any).__s.getState().objects.flatMap((o: any) => o.mesh.faceColors ?? []))]);
  expect(cols2).toEqual(expect.arrayContaining(['#ef4444', '#22c55e']));
  await page.evaluate(() => (window as any).__s.getState().setSelection([(window as any).__s.getState().objects[0].id]));
  await page.getByRole('button', { name: 'Preparar para imprimir' }).first().click();
  await expect(page.getByRole('button', { name: 'Volver a armar' }).first()).toBeVisible({ timeout: 10_000 });
  expect(errs, errs.join('\n')).toEqual([]);
});

// Defecto corregido (19-dic, lote B): de 8 contactos de 100 a 204 mm² solo 4 quedaban como unión (B1a–A1b, B1a–B1c, B1a–C1b
// y C1b–B1c faltaban): la pieza que absorbía un fragmento de otra celda no buscaba uniones desde esa celda.
test('Dividir una pieza hueca y girada: todo par de piezas que se toca en más de 50 mm² tiene su unión registrada', async ({ page }) => {
  test.setTimeout(300_000);
  const errs = await abrirWeb(page);
  const id = await crearPrimitiva(page, 'box', 'Hueca <b>|*', [0, 20, 0], { width: 90, height: 40, depth: 40 });
  await cmd(page, 'hollow_object', { id, wallThickness: 2.2 });
  const o0 = await page.evaluate((i) => { const o = (window as any).__s.getState().objects.find((x: any) => x.id === i); const p = o.mesh.positions; let hx = -Infinity, lx = Infinity, mid = 0; for (let k = 0; k < p.length; k += 3) { hx = Math.max(hx, p[k]); lx = Math.min(lx, p[k]); } mid = (hx + lx) / 2; return { vol: o.stats.volumeMm3 as number, c: [mid, 0, 0], hx, lx }; }, id);
  await page.evaluate(() => (window as any).__s.getState().setPaintSettings({ paintRadiusMm: 18 }));
  await cmd(page, 'paint_object', { id, color: '#ef4444', localPoint: [o0.hx, 0, 0] });
  await cmd(page, 'paint_object', { id, color: '#22c55e', localPoint: [o0.lx, 0, 0] });
  await cmd(page, 'transform_object', { id, rotation: [0, 0, 0.35] });
  const colores0 = await page.evaluate((i) => [...new Set((window as any).__s.getState().objects.find((x: any) => x.id === i).mesh.faceColors ?? [])], id);
  expect(colores0).toEqual(expect.arrayContaining(['#ef4444', '#22c55e']));
  await page.evaluate((i) => (window as any).__s.getState().setSelection([i]), id);
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  for (const label of ['Ancho X (mm)', 'Fondo Y (mm)', 'Alto Z (mm)']) { const f = page.getByLabel(label, { exact: true }); await f.fill('50'); await f.press('Enter'); }
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir).toBeEnabled({ timeout: 120_000 });
  const p0 = await pasosAtras(page);
  await dividir.click();
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.filter((o: any) => o.metadata?.split).length), { timeout: 180_000 }).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation), { timeout: 60_000 }).toBeNull();
  expect(await pasosAtras(page)).toBe(p0 + 1);
  const ms = await mallas(page);
  const piezas = await page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => ({ n: (o.name as string).split(' · ').pop()!, uniones: (o.metadata?.split?.joints ?? []).map((j: any) => [j.a, j.b].sort().join('–')) as string[] })));
  const registradas = new Set(piezas.flatMap((p: { uniones: string[] }) => p.uniones));
  // Área de contacto = volumen del solape al empujar una pieza 0,02 mm contra la otra, dividido por el empuje.
  const E = 0.02, sinUnion: string[] = [];
  for (let a = 0; a < ms.length; a++) for (let b = a + 1; b < ms.length; b++) {
    let area = 0;
    for (const d of [[E, 0, 0], [-E, 0, 0], [0, E, 0], [0, -E, 0], [0, 0, E], [0, 0, -E]]) area = Math.max(area, (await man(ms[a], d)).intersect(await man(ms[b])).volume() / E);
    const par = [piezas[a].n, piezas[b].n].sort().join('–');
    if (area > 50 && !registradas.has(par)) sinUnion.push(`${par}: ${area.toFixed(0)} mm²`);
  }
  expect(sinUnion, 'contactos sin unión').toEqual([]);
});
