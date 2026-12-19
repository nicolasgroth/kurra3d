/**
 * @file e2e/qa27-dividir-avanzado.spec.ts
 * @description QA27 (lote 7, interfaz Clásica) de Dividir avanzado: cortes a mano (planos rectos e inclinados, cruzados,
 * fuera de la pieza, coma decimal, pieza girada/escalada/hueca), Dividir por zonas, Comprobar encaje con espesor real,
 * Dividir por las partes de la figura y Vista de corte. La geometría se mide con `manifold-3d` en el propio recorrido.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import Module from 'manifold-3d';
import { itemAccion } from './acciones-helpers';
import { abrirKuraPorBoton, abrirWeb, crearPrimitiva, guardarDescarga, pasosAtras, yaLoGuarde } from './qa26-helpers';
import { modulesStorageState } from './modulesStorageState';
import { munecoStl } from './zonasMunecoStl';

type Malla = { id: string; nombre: string; pos: number[]; idx: number[]; meta: any };
let wasm: any;
async function W() { if (!wasm) { wasm = await Module(); wasm.setup(); } return wasm; }
const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());

async function mallas(page: Page): Promise<Malla[]> {
  return page.evaluate(async () => {
    const { applyTransformToMesh } = await import('/src/engine/primitives.ts');
    return (window as any).__s.getState().objects.map((o: any) => {
      const m = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
      return { id: o.id, nombre: o.name, pos: Array.from(m.positions), idx: Array.from(m.indices), meta: o.metadata?.split ? { code: o.metadata.split.code } : null };
    });
  });
}
async function man(m: { pos: number[]; idx: number[] }) {
  const w = await W();
  const mesh = new w.Mesh({ numProp: 3, vertProperties: new Float32Array(m.pos), triVerts: new Uint32Array(m.idx) });
  mesh.merge();
  return new w.Manifold(mesh); // lanza si no es un sólido cerrado
}
const piezas = async (page: Page) => (await mallas(page)).filter((m) => m.meta);
async function volumenes(page: Page): Promise<number[]> {
  const out: number[] = [];
  for (const m of await piezas(page)) out.push((await man(m)).volume());
  return out;
}
const cmd = async (page: Page, command: string, params: Record<string, unknown>) => {
  const r = await page.evaluate(async ([c, p]) => (window as any).__s.getState().executeCommand({ id: `qa27-${Math.random()}`, command: c, params: p }), [command, params] as const);
  if (!r.ok) throw new Error(`${command}: ${JSON.stringify(r).slice(0, 300)}`);
  return r.result;
};
const limpiar = (page: Page) => page.evaluate(() => (window as any).__s.setState({ objects: [], selectedIds: [] }));
const libre = (page: Page) => expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation), { timeout: 120_000 }).toBeNull();
const cerca = (a: number, b: number, tol = 0.02) => expect(Math.abs(a - b) / b).toBeLessThan(tol);
const sinRuido = (errs: string[]) => errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e));

// ---------------------------------------------------------------------------------------------------------------
// 1. Cortes a mano
// ---------------------------------------------------------------------------------------------------------------
type Plano = { eje?: 'x' | 'y' | 'z'; pos?: string; incl?: [string?, string?] };

/** Abre Dividir para imprimir sobre `id`, pasa a «A mano», agrega los planos por la interfaz y espera el cálculo. */
async function planosAMano(page: Page, id: string, planos: Plano[]) {
  await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), id);
  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  const panel = page.locator('.kura-split-panel');
  await expect(page.getByRole('button', { name: 'Dividir', exact: true })).toBeAttached({ timeout: 60_000 });
  await page.getByRole('radio', { name: 'A mano' }).check();
  for (let i = 0; i < planos.length; i++) {
    const p = planos[i], n = i + 1;
    await page.getByRole('button', { name: 'Agregar plano' }).click();
    if (p.eje) await panel.getByRole('combobox', { name: new RegExp(`plano ${n}`, 'i') }).first().selectOption(p.eje);
    if (p.pos !== undefined) {
      const c = panel.getByRole('spinbutton', { name: new RegExp(`^Posición del plano ${n} `) });
      await c.fill(p.pos); await c.press('Enter');
    }
    const incl = panel.getByRole('spinbutton', { name: new RegExp(`^Inclinación del plano ${n} `) });
    for (let k = 0; k < (p.incl?.length ?? 0); k++) {
      const v = p.incl![k];
      if (v === undefined) continue;
      await incl.nth(k).fill(v); await incl.nth(k).press('Enter');
    }
  }
  await expect.poll(async () => /Calculando/.test(await panel.innerText()), { timeout: 90_000 }).toBe(false);
  return panel;
}
async function dividirYEsperar(page: Page, esperadas: number) {
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir, (await page.locator('.kura-split-panel').innerText()).replace(/\n+/g, ' | ').slice(0, 1500)).toBeEnabled({ timeout: 40_000 });
  await dividir.click();
  await expect.poll(() => S(page, (s) => s.objects.filter((o: any) => o.metadata?.split).length), { timeout: 180_000 }).toBe(esperadas);
  await libre(page);
}

test.describe('cortes a mano (módulo encendido por Ajustes › Módulos)', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext()).newPage();
    errs = await abrirWeb(page);
    // Encender el módulo por la interfaz.
    await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
    await page.getByRole('tab', { name: 'Módulos' }).click();
    const sw = page.getByRole('switch', { name: 'Cortes a mano' });
    await expect(sw).not.toBeChecked();
    await sw.click();
    await expect(sw).toBeChecked();
    await page.keyboard.press('Escape');
  });
  test.afterAll(async () => { await page.context().close(); });
  test.beforeEach(async () => { await limpiar(page); });

  test('un plano recto en X=0 de una caja 40: dos piezas cerradas, suma = 64000, un solo deshacer', async () => {
    test.setTimeout(240_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 40, depth: 40 });
    const antes = await pasosAtras(page);
    await planosAMano(page, id, [{ eje: 'x', pos: '0' }]);
    await dividirYEsperar(page, 2);
    const v = await volumenes(page);
    expect(v.reduce((a, b) => a + b, 0)).toBeGreaterThan(64000 * 0.985);
    expect(v.reduce((a, b) => a + b, 0)).toBeLessThan(64000 * 1.03); // conectores pueden agregar un poco
    expect(await pasosAtras(page)).toBe(antes + 1);
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
    await page.keyboard.press('Control+z');
    await expect.poll(() => S(page, (s) => s.objects.length)).toBe(1);
    expect(sinRuido(errs)).toEqual([]);
  });

  /** Crea la pieza, la divide con los planos y devuelve volumen original, de las piezas y si cerraron. */
  async function caso(opc: { hueca?: boolean; girada?: boolean; color?: string }, planos: Plano[], esperadas: number) {
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 40, depth: 40, ...(opc.color ? { color: opc.color } : {}) });
    let obj = id;
    if (opc.hueca) {
      const nucleo = await crearPrimitiva(page, 'box', 'Nucleo', [0, 8, 0], { width: 24, height: 24, depth: 24 });
      const r = await page.evaluate(async ({ a, b }) => (await (window as any).__s.getState().executeCommand({ id: 'q27h', command: 'boolean_operation', params: { op: 'subtract', targetId: a, toolIds: [b] } }, 'ui')).result.resultId as string, { a: id, b: nucleo });
      obj = r;
    }
    if (opc.girada) await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { rotation: [0.3, 0.5, 0.2], scale: [1.5, 1, 0.8] }, true), obj);
    if (opc.color) await page.evaluate(([i, c]) => { const st = (window as any).__s; st.setState({ objects: st.getState().objects.map((o: any) => (o.id === i ? { ...o, color: c } : o)) }); }, [obj, opc.color] as const);
    const orig = (await man((await mallas(page)).find((m) => m.id === obj)!)).volume();
    await planosAMano(page, obj, planos);
    await dividirYEsperar(page, esperadas);
    const ps = await piezas(page);
    const vols: number[] = [];
    for (const m of ps) vols.push((await man(m)).volume());
    return { orig, vols, suma: vols.reduce((a, b) => a + b, 0), colores: await S(page, (s) => s.objects.map((o: any) => o.color as string)) };
  }

  test('plano a 30 y a 45 grados: piezas cerradas, volumen que cuadra y la inclinacion se aplica de verdad', async () => {
    test.setTimeout(300_000);
    for (const g of [30, 45]) {
      await limpiar(page);
      const r = await caso({}, [{ eje: 'x', pos: '0', incl: [String(g)] }], 2);
      cerca(r.suma, r.orig, 0.03);
      // Con el plano inclinado g grados, la pieza que queda a un lado ocupa en X hasta 20·tan(g) mas alla del plano (sin conectores: ±2 mm).
      const ms = await piezas(page);
      const anchos = ms.map((m) => { let mn = Infinity, mx = -Infinity; for (let i = 0; i < m.pos.length; i += 3) { mn = Math.min(mn, m.pos[i]); mx = Math.max(mx, m.pos[i]); } return { mn, mx, ancho: mx - mn }; });
      console.log('inclinado', g, r.vols, anchos);
      const esperado = 20 + 20 * Math.tan((g * Math.PI) / 180); // ancho en X de cada pieza: 20 de un lado + 20·tan(g) del otro
      expect(Math.max(...anchos.map((x) => x.ancho))).toBeGreaterThan(esperado - 3);
    }
  });

  test('angulo 46 grados o negativo: el plano nunca pasa de 45; -30 se acepta', async () => {
    test.setTimeout(240_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 40, depth: 40 });
    const panel = await planosAMano(page, id, [{ eje: 'x', pos: '0' }]);
    const incl = panel.getByRole('spinbutton', { name: /^Inclinación del plano 1 /i }).first();
    await incl.fill('46'); await incl.press('Enter'); await incl.press('Tab');
    await page.waitForTimeout(800);
    const tilt = await S(page, (s) => s.splitPlanPreview.plan?.planes?.[0]);
    const val = await incl.inputValue();
    console.log('46 -> campo', val, 'plano', JSON.stringify(tilt), 'invalido', await incl.getAttribute('aria-invalid'));
    const n = tilt?.normal as number[] | undefined;
    const grados = n ? (Math.acos(Math.abs(n[0]) / Math.hypot(n[0], n[1], n[2])) * 180) / Math.PI : 0; // el eje del corte es X
    expect(grados).toBeLessThanOrEqual(45.01);
    await incl.fill('-30'); await incl.press('Enter'); await incl.press('Tab');
    await expect.poll(async () => /Calculando/.test(await panel.innerText()), { timeout: 60_000 }).toBe(false);
    expect(Number((await incl.inputValue()).replace(',', '.'))).toBe(-30);
    await dividirYEsperar(page, 2);
    const v = await volumenes(page);
    cerca(v[0] + v[1], 64000, 0.03);
  });

  test('dos planos que se cruzan (X=0 y Z=20): cuatro piezas de 16000', async () => {
    test.setTimeout(240_000);
    const r = await caso({}, [{ eje: 'x', pos: '0' }, { eje: 'z', pos: '20' }], 4);
    console.log('cruzados', r.vols);
    cerca(r.suma, r.orig, 0.03);
    for (const v of r.vols) cerca(v, 16000, 0.06);
  });

  test('coma decimal en la posicion (2,5): corte a 2,5 mm del centro', async () => {
    test.setTimeout(240_000);
    const r = await caso({}, [{ eje: 'x', pos: '2,5' }], 2);
    console.log('coma', r.vols);
    cerca(r.suma, r.orig, 0.03);
    const [a, b] = r.vols.sort((x, y) => x - y);
    expect(b - a).toBeGreaterThan(2 * 2.5 * 1600 * 0.8); // diferencia = 2*2,5*1600 = 8000 si la posicion se leyo bien
  });

  test('plano fuera de la pieza (500) y al borde (19,9): no deja piezas malas ni cuelga', async () => {
    test.setTimeout(300_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 40, depth: 40 });
    const panel = await planosAMano(page, id, [{ eje: 'x', pos: '19,9' }]);
    const campo = panel.getByRole('spinbutton', { name: /^Posición del plano 1 /i });
    const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
    await campo.fill('500'); await campo.press('Enter');
    console.log('tras 500:', await campo.inputValue());
    await page.waitForTimeout(800);
    expect(await campo.getAttribute('aria-invalid')).toBe('true');
    const posPlan = await S(page, (s) => s.splitPlanPreview.plan?.planes?.[0]?.position as number);
    console.log('plano tras 500: posicion del plan =', posPlan);
    expect(Math.abs(posPlan)).toBeLessThanOrEqual(20);
    await campo.fill('19,9'); await campo.press('Enter');
    await expect.poll(async () => /Calculando/.test(await panel.innerText()), { timeout: 60_000 }).toBe(false);
    const n = await S(page, (s) => s.objects.length);
    if (await dividir.isEnabled()) {
      await dividir.click();
      await libre(page);
      const ps = await piezas(page);
      console.log('astilla: piezas', ps.length);
      let suma = 0;
      for (const m of ps) suma += (await man(m)).volume();
      cerca(suma, 64000, 0.03);
    } else { expect(n).toBe(1); }
  });

  test('pieza girada y escalada: dos mitades cerradas, suma = volumen original', async () => {
    test.setTimeout(300_000);
    const r = await caso({ girada: true }, [{ eje: 'x', pos: '0' }], 2);
    console.log('girada', r.orig, r.vols);
    cerca(r.suma, r.orig, 0.03);
  });

  test('pieza hueca cortada por el medio: dos piezas cerradas, suma = volumen del hueco', async () => {
    test.setTimeout(300_000);
    const r = await caso({ hueca: true }, [{ eje: 'x', pos: '0' }], 2);
    console.log('hueca', r.orig, r.vols);
    cerca(r.orig, 64000 - 13824, 0.001);
    cerca(r.suma, r.orig, 0.03);
  });

  test('pieza pintada: las piezas conservan el color', async () => {
    test.setTimeout(240_000);
    const r = await caso({ color: '#ff0000' }, [{ eje: 'x', pos: '0' }], 2);
    console.log('pintada', r.colores);
    for (const c of r.colores) expect(c.toLowerCase()).toBe('#ff0000');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// 5. Vista de corte (módulo estable, tecla X)
// ---------------------------------------------------------------------------------------------------------------
test.describe('vista de corte: areas contra formula', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext()).newPage();
    errs = await abrirWeb(page, { ancho: 1024, alto: 768 });
  });
  test.afterAll(async () => { await page.context().close(); });
  test.beforeEach(async () => {
    await limpiar(page);
    await page.evaluate(() => (window as any).__s.setState({ sectionPlane: { enabled: false, heightMm: 10 } }));
  });
  const panel = () => page.getByTestId('section-view-panel');
  const filas = () => page.getByTestId('section-summary-item');
  const areaDe = async (i = 0) => {
    const t = await filas().nth(i).innerText();
    const m = /([\d.]+(?:,\d+)?)\s*mm²/.exec(t.replace(/\s/g, ' '));
    return { texto: t, area: m ? Number(m[1].replace('.', '').replace(',', '.')) : NaN };
  };
  async function abrirVista(alto: string) {
    if (!(await panel().isVisible().catch(() => false))) {
      await page.locator('body').click({ position: { x: 4, y: 4 } }).catch(() => undefined);
      await page.keyboard.press('x');
    }
    await page.evaluate(() => (window as any).__s.setState({ sectionPlane: { enabled: true, heightMm: 10 } }));
    await expect(panel()).toBeVisible();
    await panel().getByRole('radio', { name: 'Horizontal' }).check();
    const pos = panel().getByRole('textbox', { name: 'Posición (Z)' }).or(panel().getByRole('spinbutton', { name: 'Posición (Z)' })).first();
    await pos.fill(alto); await pos.press('Enter');
    await expect.poll(() => S(page, (s) => s.sectionPlane.heightMm)).toBe(Number(alto.replace(',', '.')));
  }

  test('caja 20x30 cortada en horizontal da 600 mm2; el corte no cambia la geometria ni deja pasos', async () => {
    test.setTimeout(120_000);
    await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 20, depth: 30, height: 40 });
    const antes = await S(page, (s) => JSON.stringify(s.objects.map((o: any) => [o.position, o.mesh.positions.length])));
    const pasos0 = await pasosAtras(page);
    await abrirVista('15');
    await expect(filas()).toHaveCount(1);
    const r = await areaDe();
    console.log('caja 20x30:', r.texto);
    expect(r.area).toBeCloseTo(600, 0);
    expect(r.texto).toMatch(/cerrada/);
    expect(await pasosAtras(page)).toBe(pasos0);
    expect(await S(page, (s) => JSON.stringify(s.objects.map((o: any) => [o.position, o.mesh.positions.length])))).toBe(antes);
  });

  test('caja hueca: area = exterior menos hueco; cilindro: pi r2', async () => {
    test.setTimeout(120_000);
    const a = await crearPrimitiva(page, 'box', 'Hueca', [0, 0, 0], { width: 40, depth: 40, height: 40 });
    const n = await crearPrimitiva(page, 'box', 'Nucleo', [0, 8, 0], { width: 24, depth: 24, height: 24 });
    await page.evaluate(async ({ a, n }) => { await (window as any).__s.getState().executeCommand({ id: 'q27v', command: 'boolean_operation', params: { op: 'subtract', targetId: a, toolIds: [n] } }, 'ui'); }, { a, n });
    await abrirVista('20');
    const h = await areaDe();
    console.log('hueca:', h.texto);
    expect(h.area).toBeCloseTo(1600 - 576, 0);
    await limpiar(page);
    await crearPrimitiva(page, 'cylinder', 'Cil', [0, 0, 0], { radius: 10, height: 30, segments: 96 });
    await panel().getByRole('textbox', { name: 'Posición (Z)' }).or(panel().getByRole('spinbutton', { name: 'Posición (Z)' })).first().fill('10');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await areaDe()).area, { timeout: 15_000 }).toBeGreaterThan(300);
    const c = await areaDe();
    console.log('cilindro:', c.texto);
    expect(Math.abs(c.area - Math.PI * 100) / (Math.PI * 100)).toBeLessThan(0.01);
  });

  test('plano inclinado 45 en un cubo de 20: area = 20 x 20 x raiz 2', async () => {
    test.setTimeout(120_000);
    await crearPrimitiva(page, 'box', 'Cubo', [0, 0, 0], { width: 20, depth: 20, height: 20 });
    await abrirVista('10');
    await panel().getByRole('radio', { name: 'Inclinado' }).check();
    const incl = panel().getByRole('slider', { name: 'Inclinación' });
    await incl.fill('45');
    await expect.poll(async () => (await areaDe()).area, { timeout: 15_000 }).toBeGreaterThan(500);
    const r = await areaDe();
    console.log('inclinado 45:', r.texto);
    expect(Math.abs(r.area - 400 * Math.SQRT2) / (400 * Math.SQRT2)).toBeLessThan(0.02);
  });

  test('pieza escalada y girada, y pieza oculta o borrada con la vista abierta', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Esc', [0, 0, 0], { width: 20, depth: 20, height: 20 });
    await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { scale: [2, 1, 1.5], rotation: [0, 0.5, 0] }, true), id);
    await abrirVista('5');
    const e = await areaDe();
    console.log('escalada/girada:', e.texto);
    expect(Math.abs(e.area - 40 * 30)).toBeLessThan(5); // escala X 2 (40) x Z 1,5 (30); girar sobre el eje vertical no cambia el area horizontal
    // oculta: no debe contarse en el resumen
    await page.evaluate((i) => (window as any).__s.setState({ objects: (window as any).__s.getState().objects.map((o: any) => (o.id === i ? { ...o, visible: false } : o)) }), id);
    await page.waitForTimeout(600);
    const nOculta = await filas().count();
    console.log('filas con la pieza oculta:', nOculta);
    expect(nOculta).toBe(0);
    // borrar con la vista abierta: sin error
    await page.evaluate((i) => (window as any).__s.getState().deleteObjects?.([i]) ?? (window as any).__s.setState({ objects: [] }), id);
    await page.waitForTimeout(400);
    await expect(panel()).toBeVisible();
    expect(sinRuido(errs)).toEqual([]);
  });

  test('mover la pieza con la vista abierta actualiza el resumen, y guardar y reabrir conserva la pieza', async () => {
    test.setTimeout(150_000);
    const id = await crearPrimitiva(page, 'box', 'Movida', [0, 0, 0], { width: 20, depth: 30, height: 40 });
    await abrirVista('15');
    expect((await areaDe()).area).toBeCloseTo(600, 0);
    const mover = (y: number) => page.evaluate(([i, v]) => (window as any).__s.getState().setObjectTransform(i, { position: [0, v, 0] }, true), [id, y] as const);
    await mover(100);
    await expect.poll(async () => (await filas().count()) ? filas().first().innerText() : '', { timeout: 15_000 }).not.toMatch(/600/);
    console.log('pieza fuera del plano: filas =', await filas().count());
    await mover(0);
    await expect.poll(async () => (await filas().count()) ? (await areaDe()).area : 0, { timeout: 15_000 }).toBeCloseTo(600, 0);
    const antes = JSON.stringify((await mallas(page)).map((m) => [m.nombre, m.pos.length]));
    const g = await guardarDescarga(page);
    await yaLoGuarde(page);
    await abrirKuraPorBoton(page, { name: g.nombre, mimeType: 'application/octet-stream', buffer: g.bytes });
    await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
    expect(JSON.stringify((await mallas(page)).map((m) => [m.nombre, m.pos.length]))).toBe(antes);
    console.log('seccion tras reabrir:', JSON.stringify(await S(page, (s) => s.sectionPlane)));
    expect(sinRuido(errs)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// 3. Comprobar encaje con espesor real
// ---------------------------------------------------------------------------------------------------------------
test.describe('comprobar encaje: espesor real', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext()).newPage();
    errs = await abrirWeb(page);
  });
  test.afterAll(async () => { await page.context().close(); });
  test.beforeEach(async () => { await limpiar(page); });

  async function comprobar() {
    await page.evaluate(() => (window as any).__s.setState({ selectedIds: [], toasts: [] }));
    const p = page.locator('#kura-inspector-panel');
    const boton = p.getByRole('button', { name: /^(Comprobar|Volver a comprobar)$/ }).first();
    if (!(await boton.isVisible().catch(() => false))) await (await itemAccion(page, 'Comprobar encaje…')).click();
    await boton.click();
    await libre(page);
    await expect(p.getByTestId('fit-check-result')).toBeVisible({ timeout: 60_000 });
    return p;
  }
  const caja = (n: string, pos: [number, number, number], lado = 10) => crearPrimitiva(page, 'box', n, pos, { width: lado, depth: lado, height: lado });

  test('solape de 2 mm en un eje y en diagonal: la profundidad informada es el espesor real', async () => {
    test.setTimeout(180_000);
    await caja('Eje A', [0, 0, 0]); await caja('Eje B', [8, 0, 0]);
    await caja('Diag A', [0, 100, 0]); await caja('Diag B', [8, 100, 8]);
    const p = await comprobar();
    const eje = p.getByRole('option').filter({ hasText: 'Eje A' });
    const diag = p.getByRole('option').filter({ hasText: 'Diag A' });
    const te = await eje.innerText(), td = await diag.innerText();
    console.log('eje:', te.replace(/\n/g, ' | '), '\ndiag:', td.replace(/\n/g, ' | '));
    await expect(eje).toContainText('separa unos 2,25 mm');
    // en diagonal el espesor minimo para separar es 2 mm (en cualquiera de los dos ejes) y no la diagonal (2,83)
    await expect(diag).toHaveAttribute('data-status', 'interferes');
    expect(td).toMatch(/separa unos 2,25 mm/);
    expect(sinRuido(errs)).toEqual([]);
  });

  test('cilindro en agujero con holgura conocida de 0,2 mm: informa 0,20 mm', async () => {
    test.setTimeout(180_000);
    const bloque = await crearPrimitiva(page, 'box', 'Bloque', [0, 0, 0], { width: 30, depth: 30, height: 20 });
    const agujero = await crearPrimitiva(page, 'cylinder', 'Agujero', [0, -1, 0], { radius: 5.2, height: 22, segments: 128 });
    await page.evaluate(async ({ a, b }) => { await (window as any).__s.getState().executeCommand({ id: 'q27e', command: 'boolean_operation', params: { op: 'subtract', targetId: a, toolIds: [b] } }, 'ui'); }, { a: bloque, b: agujero });
    await crearPrimitiva(page, 'cylinder', 'Eje', [0, 0, 0], { radius: 5, height: 20, segments: 128 });
    const p = await comprobar();
    const t = (await p.getByTestId('fit-check-result').innerText()).replace(/\n/g, ' | ');
    console.log('holgura:', t);
    expect(t).toMatch(/0,2\d? mm|0,19 mm|0,20 mm/);
    expect(await p.getByTestId('fit-check-count-clashes').innerText()).toBe('0');
  });

  test('con una pieza oculta queda una sola visible: la accion lo dice y no cambia la escena', async () => {
    test.setTimeout(120_000);
    await caja('Vis A', [0, 0, 0]); const b = await caja('Oculta B', [8, 0, 0]);
    await page.evaluate((i) => { const s = (window as any).__s; s.setState({ objects: s.getState().objects.map((o: any) => (o.id === i ? { ...o, visible: false } : o)), selectedIds: [] }); }, b);
    const item = await itemAccion(page, 'Comprobar encaje…');
    await expect(item).toBeDisabled();
    expect(await item.getAttribute('title')).toMatch(/dos objetos visibles/);
    expect(await S(page, (s) => s.objects.find((o: any) => o.name === 'Oculta B').visible)).toBe(false);
  });

  test('dos cajas giradas 30 grados que se solapan 2 mm: separarlas por X pide 2 / cos 30 mas la holgura (2,56 mm)', async () => {
    test.setTimeout(120_000);
    const g = Math.PI / 6, d = 18;
    const a = await caja('Gir A', [0, 0, 0], 20);
    // el giro del visor es sobre el eje vertical (Y interno): el eje X local queda en (cos, 0, -sin)
    const b = await caja('Gir B', [d * Math.cos(g), 0, -d * Math.sin(g)], 20);
    for (const id of [a, b]) await page.evaluate(([i, r]) => (window as any).__s.getState().setObjectTransform(i, { rotation: [0, r, 0] }, true), [id, g] as const);
    const p = await comprobar();
    const t = (await p.getByRole('option').first().innerText()).replace(/\n/g, ' | ');
    console.log('giradas:', t);
    expect(t).toMatch(/separa unos 2,(5[5-7]|6) mm hacia −X/);
  });

  test('pieza encerrada en una cavidad: holgura 0,20 mm si cabe y choque si sobra', async () => {
    test.setTimeout(180_000);
    for (const [lado, choques] of [[19.6, '0'], [20.4, '1']] as const) {
      await limpiar(page);
      const bloque = await caja('Bloque', [0, 0, 0], 40);
      const nucleo = await caja('Nucleo', [0, 10, 0], 20);
      await page.evaluate(async ({ a, b }) => { await (window as any).__s.getState().executeCommand({ id: 'q27c', command: 'boolean_operation', params: { op: 'subtract', targetId: a, toolIds: [b] } }, 'ui'); }, { a: bloque, b: nucleo });
      await caja('Dentro', [0, 20 - lado / 2, 0], lado);
      const p = await comprobar();
      const t = (await p.getByTestId('fit-check-result').innerText()).replace(/\n/g, ' | ');
      console.log('encerrada', lado, t);
      expect(await p.getByTestId('fit-check-count-clashes').innerText()).toBe(choques);
      if (choques === '0') expect(t).toMatch(/0,20? mm/);
    }
  });

  test.fail('pieza centrada en una cavidad con 0,2 mm por lado: el consejo no propone moverla, porque ningun lado tiene de donde ganar', async () => {
    test.setTimeout(120_000);
    const bloque = await caja('Bloque', [0, 0, 0], 40);
    const nucleo = await caja('Nucleo', [0, 10, 0], 20);
    await page.evaluate(async ({ a, b }) => { await (window as any).__s.getState().executeCommand({ id: 'q27m', command: 'boolean_operation', params: { op: 'subtract', targetId: a, toolIds: [b] } }, 'ui'); }, { a: bloque, b: nucleo });
    await caja('Dentro', [0, 10.2, 0], 19.6);
    const p = await comprobar();
    const t = (await p.getByTestId('fit-check-result').innerText()).replace(/\n/g, ' | ');
    expect(t).toContain('agranda el hueco');
    // Obtenido: «... o sepáralas 0,05 mm hacia +Z»; moverla 0,05 mm deja 0,15 mm del otro lado.
    expect(t).not.toMatch(/sepáralas/);
  });

  test('las piezas de un Dividir con espiga, en su lugar, no chocan entre si', async () => {
    test.setTimeout(240_000);
    const id = await crearPrimitiva(page, 'box', 'Barra', [0, 0, 0], { width: 300, depth: 40, height: 40 });
    await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), id);
    await (await itemAccion(page, 'Dividir para imprimir…')).click();
    const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
    await expect(dividir).toBeEnabled({ timeout: 60_000 });
    await dividir.click();
    await expect.poll(() => S(page, (s) => s.objects.filter((o: any) => o.metadata?.split).length), { timeout: 120_000 }).toBeGreaterThan(1);
    await libre(page);
    await page.keyboard.press('Escape');
    const ms = await piezas(page);
    const cajas = ms.map((m) => [0, 1, 2].map((k) => { let mn = Infinity, mx = -Infinity; for (let i = k; i < m.pos.length; i += 3) { mn = Math.min(mn, m.pos[i]); mx = Math.max(mx, m.pos[i]); } return [+mn.toFixed(2), +mx.toFixed(2)]; }));
    console.log('piezas de la barra:', JSON.stringify(cajas));
    let solape = 0;
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) solape += (await man(ms[i])).intersect(await man(ms[j])).volume();
    console.log('solape real entre piezas (mm3):', solape);
    const p = await comprobar();
    console.log('encaje de la division:', (await p.getByTestId('fit-check-result').innerText()).replace(/\n/g, ' | '));
    expect(solape).toBeLessThan(0.5);
    expect(await p.getByTestId('fit-check-count-clashes').innerText()).toBe('0');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// 4. Dividir por las partes de la figura (módulo encendido por storageState)
// ---------------------------------------------------------------------------------------------------------------
test.describe('por las partes de la figura', () => {
  test.use({ storageState: modulesStorageState(process.env.KURA_URL ?? 'http://127.0.0.1:5189/', ['kura.split-natural']) });
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext({ storageState: modulesStorageState(process.env.KURA_URL ?? 'http://127.0.0.1:5189/', ['kura.split-natural']) })).newPage();
    errs = await abrirWeb(page);
  });
  test.afterAll(async () => { await page.context().close(); });
  test.beforeEach(async () => { await limpiar(page); });

  async function abrirNatural(id: string, alto: string) {
    await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), id);
    await (await itemAccion(page, 'Dividir para imprimir…')).click();
    for (const [label, v] of [['Ancho X (mm)', '200'], ['Fondo Y (mm)', '200'], ['Alto Z (mm)', alto]] as const) {
      const f = page.getByLabel(label, { exact: true }); await f.fill(v); await f.press('Enter');
    }
    const acostar = page.getByRole('checkbox', { name: 'Permitir acostar piezas' });
    if (await acostar.isChecked()) await acostar.uncheck();
    await page.getByLabel('Cómo cortar').selectOption('natural');
  }

  test('pesa con cuello conocido: el plano cae en el cilindro, volumen que cuadra, piezas cerradas y un deshacer', async () => {
    test.setTimeout(300_000);
    const big = await crearPrimitiva(page, 'sphere', 'G', [0, 0, 0], { radius: 60, segments: 64 });
    const neck = await crearPrimitiva(page, 'cylinder', 'C', [0, 105, 0], { radius: 8, height: 40, segments: 48 });
    const head = await crearPrimitiva(page, 'sphere', 'H', [0, 135, 0], { radius: 25, segments: 64 });
    const id = await page.evaluate(async ({ big, neck, head }) => (await (window as any).__s.getState().executeCommand({ id: 'q27p', command: 'boolean_operation', params: { op: 'union', targetId: big, toolIds: [neck, head] } }, 'ui')).result.resultId as string, { big, neck, head });
    const orig = (await man((await mallas(page)).find((m) => m.id === id)!)).volume();
    const antes = await pasosAtras(page);
    await abrirNatural(id, '160');
    const pos = () => page.evaluate(() => (window as any).__s.getState().splitPlanPreview.plan?.planes?.[0]?.position as number | undefined);
    await expect(page.getByTestId('split-natural-summary')).toContainText(/Cortes en partes de la figura: 1/, { timeout: 60_000 });
    await expect.poll(pos, { timeout: 60_000 }).toBeGreaterThan(118);
    const z = (await pos())!;
    console.log('plano del cuello en', z);
    expect(z).toBeLessThan(137);
    await page.getByRole('button', { name: 'Dividir', exact: true }).click();
    await expect.poll(() => S(page, (s) => s.objects.filter((o: any) => o.metadata?.split).length), { timeout: 120_000 }).toBe(2);
    await libre(page);
    const v = await volumenes(page);
    console.log('partes', orig, v);
    cerca(v[0] + v[1], orig, 0.03);
    expect(await pasosAtras(page)).toBe(antes + 1);
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
    await page.keyboard.press('Control+z');
    await expect.poll(() => S(page, (s) => s.objects.length)).toBe(1);
    expect(sinRuido(errs)).toEqual([]);
  });

  test('una caja sin estrechamientos: no inventa un corte en el cuello', async () => {
    test.setTimeout(200_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 60, depth: 60, height: 200 });
    await abrirNatural(id, '160');
    await page.waitForTimeout(3000);
    const resumen = await page.getByTestId('split-natural-summary').innerText().catch(() => '(sin resumen)');
    console.log('caja alta:', resumen);
    expect(resumen).toMatch(/No se encontraron estrechamientos/);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// 2. Dividir por zonas (módulo encendido por storageState)
// ---------------------------------------------------------------------------------------------------------------
test.describe('dividir por zonas', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext({ storageState: modulesStorageState(process.env.KURA_URL ?? 'http://127.0.0.1:5189/', ['kura.split-zones']) })).newPage();
    errs = await abrirWeb(page, { ancho: 1024, alto: 768 });
  });
  test.afterAll(async () => { await page.context().close(); });
  test.beforeEach(async () => { await limpiar(page); });

  async function detectar() {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
    (await chooser).setFiles({ name: 'muneco.stl', mimeType: 'model/stl', buffer: await munecoStl() });
    await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
    await (await itemAccion(page, 'Dividir para imprimir…')).click();
    await page.locator('.kura-split-panel').getByLabel('Cómo cortar').selectOption('zones');
    const editor = page.getByTestId('zones-editor');
    await editor.getByRole('button', { name: 'Detectar' }).click();
    await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 120_000 });
    return editor;
  }

  test('detectar, mover la pieza antes de cortar, cortar: piezas cerradas, volumen que cuadra, un deshacer, guardar y reabrir', async () => {
    test.setTimeout(420_000);
    const editor = await detectar();
    const orig = await S(page, (s) => ({ id: s.objects[0].id as string, vol: s.objects[0].stats.volumeMm3 as number, past: s.past.length as number }));
    const cortar = page.getByRole('button', { name: 'Cortar por zonas' });
    await expect(cortar).toBeEnabled({ timeout: 30_000 });
    // Mover la pieza despues de Detectar y antes de cortar (por el store, cerrado el arrastre)
    await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { position: [30, 0, 10] }, true), orig.id);
    await page.waitForTimeout(800);
    const estadoCortar = await cortar.isEnabled().catch(() => false);
    console.log('tras mover: Cortar por zonas habilitado =', estadoCortar, '| filas =', await page.locator('.kura-zones-row').count());
    if (!estadoCortar || (await page.locator('.kura-zones-row').count()) === 0) { await editor.getByRole('button', { name: 'Detectar' }).click(); await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 120_000 }); }
    await expect(cortar).toBeEnabled({ timeout: 30_000 });
    await cortar.click();
    await expect.poll(() => S(page, (s) => s.objects.filter((o: any) => o.metadata?.split).length), { timeout: 240_000 }).toBe(6);
    await libre(page);
    const v = await volumenes(page); // lanza si alguna no cierra
    const suma = v.reduce((a, b) => a + b, 0);
    console.log('zonas: original', orig.vol, 'suma', suma);
    cerca(suma, orig.vol, 0.03);
    expect(await pasosAtras(page)).toBe(orig.past + 2); // mover (1) + cortar (1)
    const nombres = await S(page, (s) => s.objects.map((o: any) => o.name as string));
    for (const n of nombres) expect(n).toMatch(/ · /);
    // guardar y reabrir despues de cortar
    const guardado = await guardarDescarga(page);
    await yaLoGuarde(page);
    await abrirKuraPorBoton(page, { name: guardado.nombre, mimeType: 'application/octet-stream', buffer: guardado.bytes });
    await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(6);
    const nombres2 = await S(page, (s) => s.objects.map((o: any) => o.name as string));
    expect(nombres2.sort()).toEqual(nombres.sort());
    const suma2 = (await volumenes(page)).reduce((a, b) => a + b, 0);
    cerca(suma2, suma, 0.001);
    expect(sinRuido(errs)).toEqual([]);
  });

  test('cambiar la seleccion entre Detectar y Cortar no corta la pieza equivocada', async () => {
    test.setTimeout(240_000);
    await detectar();
    const otra = await crearPrimitiva(page, 'box', 'Otra', [150, 0, 0], { width: 20, height: 20, depth: 20 });
    await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), otra);
    await page.waitForTimeout(800);
    const cortar = page.getByRole('button', { name: 'Cortar por zonas' });
    const visible = await cortar.isVisible().catch(() => false);
    const habil = visible && await cortar.isEnabled();
    console.log('con otra pieza seleccionada: visible', visible, 'habilitado', habil, '| filas', await page.locator('.kura-zones-row').count());
    if (habil) { await cortar.click(); await page.waitForTimeout(2000); await libre(page); }
    const v = await S(page, (s) => s.objects.find((o: any) => o.name === 'Otra')?.stats.volumeMm3 as number | undefined);
    expect(v).toBeCloseTo(8000, 0);
  });

  test('unir todas las zonas en una y cortar: no entrega piezas malas ni pierde volumen', async () => {
    test.setTimeout(300_000);
    const editor = await detectar();
    const vol0 = await S(page, (s) => s.objects[0].stats.volumeMm3 as number);
    for (let i = 0; i < 6; i++) {
      const filas = page.locator('.kura-zones-row');
      const n = await filas.count();
      if (n <= 1) break;
      await filas.nth(0).locator('input[type="checkbox"]').check();
      // la zona vecina de la primera segun las fronteras
      const par = await page.evaluate(() => (document.querySelector('[data-testid="zone-boundary"]')?.getAttribute('data-zones') ?? '').split('|'));
      for (const id of par) await page.locator(`.kura-zones-row[data-zone-id="${id}"] input[type="checkbox"]`).check();
      const unir = editor.getByRole('button', { name: 'Unir', exact: true });
      if (!(await unir.isEnabled())) break;
      await unir.click();
      await expect(filas).toHaveCount(n - 1, { timeout: 60_000 });
    }
    const n = await page.locator('.kura-zones-row').count();
    console.log('zonas tras unir todo:', n);
    const cortar = page.getByRole('button', { name: 'Cortar por zonas' });
    const habil = await cortar.isEnabled();
    console.log('Cortar por zonas habilitado con 1 zona:', habil);
    if (habil) {
      await cortar.click();
      await libre(page);
      await page.waitForTimeout(1500);
      const v = await volumenes(page);
      cerca(v.reduce((a, b) => a + b, 0), vol0, 0.03);
    }
    expect(n).toBe(1);
  });
});
