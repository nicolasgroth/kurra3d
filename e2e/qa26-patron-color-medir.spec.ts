/**
 * @file e2e/qa26-patron-color-medir.spec.ts
 * @description QA26 (lote 7, Clásica): Patrón (fila, rejilla, circular, espejo, unir, guardar y reabrir), separar por
 * colores con profundidad, volumen real de partes que se cruzan y unidades de Medir, orificio de drenaje del ahuecado
 * y campos con expresiones y unidades. Mide con números (fórmula, malla cerrada, suma de volúmenes).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { stl as stlEsf, sphereTris, type V3 } from './esferas-stl-helpers';
import { stlCubes } from './ux-escena-helpers';
import { abrirWeb, abrirKuraPorBoton, crearPrimitiva, guardarDescarga, importarArchivos, medidasEscena, pasosAtras, recargar, resumenEscena } from './qa26-helpers';

const st = <T,>(page: Page, fn: (s: any) => T): Promise<T> => page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const panel = (page: Page) => page.getByRole('dialog', { name: 'Patrón' });

async function abrirPatron(page: Page) {
  await page.keyboard.press('Control+K');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Patrón');
  await page.getByRole('option', { name: /Patrón…/ }).first().click();
  await expect(panel(page)).toBeVisible();
}
async function campo(page: Page, nombre: string, valor: string) {
  const c = page.getByRole('spinbutton', { name: nombre, exact: true });
  await c.fill(valor);
  await c.press('Enter');
}
/** Pieza asimétrica: cubo escalado y girado (por el store, cerrando el arrastre), seleccionado. */
async function piezaAsimetrica(page: Page, nombre = 'Asim', pos: [number, number, number] = [0, 0, 0]) {
  const id = await crearPrimitiva(page, 'box', nombre, pos, { width: 20, height: 20, depth: 20 });
  await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { rotation: [0.3, 0.7, 0.2], scale: [1, 2, 0.5] }, true), id);
  await page.evaluate((i) => (window as any).__s.getState().selectObject(i), id);
  return id;
}

/** Pinta una cara con el pincel (por el store: es la medida; el gesto del pincel no es lo probado). */
async function pintar(page: Page, id: string, color: string, radio = 8) {
  await page.evaluate(([i, c, r]) => {
    const g = (window as any).__s.getState();
    g.setPaintSettings({ paintColor: c, paintRadiusMm: r });
    const o = g.objects.find((x: any) => x.id === i);
    const p = o.mesh.positions; let top = -Infinity, cx = 0, cz = 0;
    for (let k = 1; k < p.length; k += 3) top = Math.max(top, p[k]);
    let n = 0; for (let k = 0; k < p.length; k += 3) if (p[k + 1] > top - 1e-4) { cx += p[k]; cz += p[k + 2]; n++; }
    g.paintObjectSurface(i, [cx / n, top, cz / n], null, 'brush');
  }, [id, color, radio] as const);
}

async function limpiar(page: Page) {
  await page.evaluate(() => { const g = (window as any).__s.getState(); g.deleteObjects(g.objects.map((o: any) => o.id)); });
}

test.describe('Patrón', () => {
  test('fila con coma decimal: posiciones contra la fórmula, volumen positivo, un paso', async ({ page }) => {
    const errs = await abrirWeb(page);
    const id = await piezaAsimetrica(page);
    expect(await st(page, (s) => s.selectedIds)).toContain(id);
    const pos0 = await st(page, (s) => s.objects[0].position);
    const pasos = await pasosAtras(page);
    await abrirPatron(page);
    await campo(page, 'Piezas en total', '4');
    await campo(page, 'Distancia (mm)', '33,5');
    await page.getByTestId('pattern-apply').click();
    await expect(panel(page)).toBeHidden();
    const objs = await st(page, (s) => s.objects.map((o: any) => ({ p: o.position, r: o.rotation, e: o.scale, v: o.stats.volumeMm3 })));
    expect(objs.length).toBe(4);
    const xs = objs.map((o: any) => +(o.p[0] - pos0[0]).toFixed(3)).sort((a: number, b: number) => a - b);
    expect(xs).toEqual([0, 33.5, 67, 100.5]);
    for (const o of objs) { expect(o.v).toBeGreaterThan(0); expect(o.e).toEqual([1, 2, 0.5]); expect(o.r).toEqual(objs[0].r); }
    expect(await pasosAtras(page)).toBe(pasos + 1);
    expect(errs).toEqual([]);
  });

  test('espejo de pieza asimétrica girada, escalada y pintada: caja reflejada, volumen +, colores, un paso', async ({ page }) => {
    const errs = await abrirWeb(page);
    const id = await piezaAsimetrica(page, 'Asim', [10, 15, 5]);
    await pintar(page, id, '#ff0000');
    const [orig] = await medidasEscena(page);
    expect(orig.colores).toContain('#ff0000');
    const pasos = await pasosAtras(page);
    await abrirPatron(page);
    await page.getByTestId('pattern-kind-mirror').click();
    await page.getByTestId('pattern-plane-x').check().catch(() => page.getByTestId('pattern-plane-x').click());
    await campo(page, 'Desplazar el plano (mm)', '30');
    await page.getByTestId('pattern-apply').click();
    await expect(panel(page)).toBeHidden();
    const m = await medidasEscena(page);
    expect(m.length).toBe(2);
    const o = m.find((x) => x.id === id)!;
    const r = m.find((x) => x.id !== id)!;
    expect(o.vol).toBeGreaterThan(0);
    expect(r.vol).toBeGreaterThan(0);
    expect(r.vol).toBeCloseTo(o.vol, 0);
    expect(r.cerrada).toBe(true);
    // El plano X es único: el punto medio entre la caja original y la reflejada coincide por ambos lados.
    const coord = (o.min[0] + r.max[0]) / 2;
    expect((o.max[0] + r.min[0]) / 2).toBeCloseTo(coord, 2);
    expect(r.min[1]).toBeCloseTo(o.min[1], 2);
    expect(r.max[2]).toBeCloseTo(o.max[2], 2);
    expect(r.colores).toContain('#ff0000');
    expect(await pasosAtras(page)).toBe(pasos + 1);
    await page.keyboard.press('Control+z');
    expect(await st(page, (s) => s.objects.length)).toBe(1);
    expect(errs).toEqual([]);
  });

  test('circular con punto central y copias giradas, pieza negativa pintada en la placa 2: radio, giro 72°, rol, placa, colores', async ({ page }) => {
    const errs = await abrirWeb(page);
    const id = await piezaAsimetrica(page, 'Asim', [40, 10, 0]);
    await pintar(page, id, '#00ff00');
    await page.evaluate((i) => {
      const g = (window as any).__s.getState();
      const p2 = g.createPlate({ name: 'Placa 2' });
      g.assignToPlate(p2.id, [i]);
      g.updateObjectMeta(i, { role: 'negative' });
    }, id);
    expect(await st(page, (s) => s.objects[0].role)).toBe('negative');
    await page.evaluate((i) => (window as any).__s.getState().selectObject(i), id);
    const pasos = await pasosAtras(page);
    await abrirPatron(page);
    await page.getByTestId('pattern-kind-circular').click();
    await campo(page, 'Piezas en total', '5');
    await page.getByTestId('pattern-center-point').click();
    for (const a of ['X', 'Y', 'Z']) await campo(page, `Punto ${a} (mm)`, '0');
    await page.getByTestId('pattern-apply').click();
    await expect(panel(page)).toBeHidden();
    const o = await st(page, (s) => s.objects.map((x: any) => ({ p: x.position, role: x.role, pl: x.plateRef, c: [...new Set(x.mesh.faceColors ?? [])] })));
    expect(o.length).toBe(5);
    for (const x of o) {
      expect(x.role).toBe('negative');
      expect(x.pl).toBe(o[0].pl);
      expect(x.c).toContain('#00ff00');
      expect(Math.hypot(x.p[0], x.p[2])).toBeCloseTo(40, 2);
      expect(x.p[1]).toBeCloseTo(10, 2);
    }
    const ang = o.map((x: any) => Math.atan2(x.p[2], x.p[0]) * 180 / Math.PI).map((a: number) => ((a % 360) + 360) % 360).sort((a: number, b: number) => a - b);
    const d = ang.map((a: number, i: number) => (ang[(i + 1) % 5] - a + 360) % 360);
    for (const k of d) expect(k).toBeCloseTo(72, 1);
    expect(await pasosAtras(page)).toBe(pasos + 1);
    expect(errs).toEqual([]);
  });

  test('rejilla 3×2 con coma decimal y «unir en una sola pieza» con copias que se tocan: una pieza, volumen = suma', async ({ page }) => {
    const errs = await abrirWeb(page);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 10, 0], { width: 20, height: 20, depth: 20 });
    await page.evaluate((i) => (window as any).__s.getState().selectObject(i), id);
    await abrirPatron(page);
    await page.getByTestId('pattern-grid').check();
    await campo(page, 'Piezas en total', '3');
    await campo(page, 'Filas', '2');
    await campo(page, 'Distancia (mm)', '20');
    await campo(page, 'Distancia entre filas (mm)', '20,5');
    await expect(page.getByTestId('pattern-summary')).toContainText('Se crearán 5 piezas');
    await page.getByTestId('pattern-union').check();
    const pasos = await pasosAtras(page);
    await page.getByTestId('pattern-apply').click();
    await expect(panel(page)).toBeHidden({ timeout: 30_000 });
    const m = await medidasEscena(page);
    expect(m.length).toBe(1);
    expect(m[0].cerrada).toBe(true);
    expect(m[0].vol).toBeCloseTo(6 * 8000, -1);
    expect(await pasosAtras(page)).toBe(pasos + 1);
    expect(errs).toEqual([]);
  });

  test('el patrón (grupo, colores, giro) sobrevive a guardar, recargar y reabrir el .kura', async ({ page }) => {
    const errs = await abrirWeb(page);
    const id = await piezaAsimetrica(page);
    await pintar(page, id, '#ff0000');
    await abrirPatron(page);
    await campo(page, 'Piezas en total', '3');
    await page.getByTestId('pattern-apply').click();
    await expect(panel(page)).toBeHidden();
    const antes = await resumenEscena(page);
    const col = await st(page, (s) => s.objects.map((o: any) => (o.mesh.faceColors ?? []).filter((c: string) => c === '#ff0000').length));
    expect(antes.objetos.length).toBe(3);
    expect(antes.grupos.length).toBe(1);
    const { bytes } = await guardarDescarga(page);
    await recargar(page, true);
    expect(await st(page, (s) => s.objects.length)).toBe(0);
    await abrirKuraPorBoton(page, { name: 'patron.kura', mimeType: 'application/octet-stream', buffer: bytes });
    await expect.poll(() => st(page, (s) => s.objects.length), { timeout: 30_000 }).toBe(3);
    const despues = await resumenEscena(page);
    expect(despues.objetos).toEqual(antes.objetos);
    expect(despues.grupos).toEqual(antes.grupos);
    expect(await st(page, (s) => s.objects.map((o: any) => (o.mesh.faceColors ?? []).filter((c: string) => c === '#ff0000').length))).toEqual(col);
    expect(errs).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Separar por colores con profundidad
// ---------------------------------------------------------------------------------------------------------------

/** Colorea (faceColors) las caras cuyo centro cumple `donde` (coordenadas locales); el resto queda con `base`. */
async function colorearCaras(page: Page, id: string, reglas: Array<{ color: string; donde: string }>, base = '#22c55e') {
  await page.evaluate(([i, rs, b]) => {
    const s = (window as any).__s, st = s.getState();
    const o = st.objects.find((x: any) => x.id === i);
    const p = o.mesh.positions, ix = o.mesh.indices, fc: string[] = [];
    const fns = (rs as any[]).map((r) => ({ c: r.color, f: new Function('x', 'y', 'z', `return ${r.donde}`) }));
    for (let t = 0; t < ix.length / 3; t++) {
      const cx = (p[3 * ix[3 * t]] + p[3 * ix[3 * t + 1]] + p[3 * ix[3 * t + 2]]) / 3;
      const cy = (p[3 * ix[3 * t] + 1] + p[3 * ix[3 * t + 1] + 1] + p[3 * ix[3 * t + 2] + 1]) / 3;
      const cz = (p[3 * ix[3 * t] + 2] + p[3 * ix[3 * t + 1] + 2] + p[3 * ix[3 * t + 2] + 2]) / 3;
      fc.push((fns.find((r) => r.f(cx, cy, cz))?.c ?? b) as string);
    }
    s.setState({ objects: st.objects.map((x: any) => (x.id === i ? { ...x, mesh: { ...x.mesh, faceColors: fc } } : x)) });
  }, [id, reglas, base] as const);
}

async function separar(page: Page, id: string, depthMm: number) {
  return page.evaluate(async ([i, d]) => {
    const r = await (window as any).__s.getState().splitObjectByColor(i, { depthMm: d });
    return r.map((o: any) => o.id) as string[];
  }, [id, depthMm] as const);
}

test.describe('Separar por colores con profundidad', () => {
  test('cubo con la cara superior pintada: profundidad 1, 2,5 y mayor que la pieza; piezas cerradas, suma = original, capa acotada', async ({ page }) => {
    const errs = await abrirWeb(page);
    for (const [d, tope] of [[1, 400], [2.5, 1000], [10, 4000.5]] as const) {
      await limpiar(page);
      // El cubo de la primitiva ocupa y de 0 a 20 en local: la cara superior está en y = 20.
      const id = await crearPrimitiva(page, 'box', 'Cubo', [0, 10, 0], { width: 20, height: 20, depth: 20 });
      await colorearCaras(page, id, [{ color: '#f97316', donde: 'y > 19.9' }]);
      await separar(page, id, d);
      const m = await medidasEscena(page);
      expect(m.length, `profundidad ${d}: piezas`).toBe(2);
      expect(m.every((x) => x.cerrada), `profundidad ${d}: cerradas`).toBe(true);
      expect(m.reduce((a, x) => a + x.vol, 0), `profundidad ${d}: suma`).toBeCloseTo(8000, 0);
      const capa = m.find((x) => x.colores.includes('#f97316') || x.color.toLowerCase() === '#f97316');
      expect(capa, `profundidad ${d}: hay capa naranja`).toBeTruthy();
      // Las capas se encuentran en inglete con las paredes vecinas: nunca pasan de cara × profundidad.
      expect(capa!.vol, `profundidad ${d}: volumen de la capa`).toBeLessThanOrEqual(tope);
      expect(capa!.vol).toBeGreaterThan(tope * 0.5);
    }
    expect(errs).toEqual([]);
  });

  test('pieza girada y escalada en Y: la capa es la misma que sin escala (profundidad en mm reales)', async ({ page }) => {
    await abrirWeb(page);
    const id = await crearPrimitiva(page, 'box', 'Cubo', [0, 20, 0], { width: 20, height: 20, depth: 20 });
    await colorearCaras(page, id, [{ color: '#f97316', donde: 'y > 19.9' }]);
    await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { scale: [1, 2, 1], rotation: [0, 0.6, 0] }, true), id);
    const antes = (await medidasEscena(page))[0];
    await separar(page, id, 1);
    const m = await medidasEscena(page);
    expect(m.reduce((a, x) => a + x.vol, 0)).toBeCloseTo(antes.vol, 0);
    const capa = m.find((x) => x.colores.includes('#f97316') || x.color.toLowerCase() === '#f97316')!;
    // 361,33 mm³ es lo que da el cubo de 20 sin escala con profundidad 1 mm.
    expect(capa.vol).toBeCloseTo(361.33, 0);
    expect(capa.max[1] - capa.min[1]).toBeCloseTo(1, 1);
  });

  test('tres colores que se encuentran en una arista: sin traslape, todas cerradas, suma = original', async ({ page }) => {
    await abrirWeb(page);
    const id = await crearPrimitiva(page, 'box', 'Cubo', [0, 10, 0], { width: 20, height: 20, depth: 20 });
    await colorearCaras(page, id, [{ color: '#f97316', donde: 'y > 19.9' }, { color: '#3b82f6', donde: 'x > 9.9' }]);
    await separar(page, id, 2);
    const m = await medidasEscena(page);
    expect(m.length).toBe(3);
    expect(m.every((x) => x.cerrada)).toBe(true);
    expect(m.reduce((a, x) => a + x.vol, 0)).toBeCloseTo(8000, 0);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Volumen real de partes que se cruzan y unidades de Medir
// ---------------------------------------------------------------------------------------------------------------

/** Importa un STL, lo deja seleccionado, abre Medir y devuelve el texto de totales, la nota de volumen real y el volumen del store. */
async function medirSTL(page: Page, nombre: string, buffer: Buffer, antes?: (id: string) => Promise<void>) {
  await limpiar(page);
  await importarArchivos(page, [{ name: nombre, buffer }]);
  await expect.poll(() => st(page, (s) => s.objects.length), { timeout: 30_000 }).toBeGreaterThan(0);
  const n = await st(page, (s) => s.objects.length);
  const id = await st(page, (s) => s.objects[0].id as string);
  if (antes) await antes(id);
  await page.evaluate((i) => (window as any).__s.getState().selectObject(i), id);
  await page.evaluate(() => (window as any).__s.getState().setActiveTool('measure'));
  const totales = page.getByTestId('measure-object-totals');
  await expect(totales).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500);
  const texto = (await totales.innerText()).replace(/\s+/g, ' ');
  const notaLoc = page.getByTestId('real-volume-note');
  const nota = (await notaLoc.count()) ? await notaLoc.innerText() : '';
  const vol = await st(page, (s) => s.objects[0].stats.volumeMm3 as number);
  return { n, texto, nota, vol, id };
}
/** Volumen que muestra el panel, en mm³ (entiende «cm³» y «mm³»). */
function volumenMm3(texto: string): number {
  const m = /volumen ([\d.,]+)\s*(mm|cm|m)/.exec(texto);
  if (!m) throw new Error(`sin volumen en: ${texto}`);
  const v = parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
  return v * (m[2] === 'cm' ? 1000 : m[2] === 'm' ? 1e9 : 1);
}

test.describe('Volumen real de partes que se cruzan (Medir)', () => {
  test.setTimeout(240_000);
  test('dos cubos cruzados, uno dentro de otro y escala no uniforme: el volumen es el de la unión', async ({ page }) => {
    await abrirWeb(page);
    // Dos cubos de 40 con 20 de traslape en X: unión = 2·64000 − 20·40·40 = 96000.
    const dos = await medirSTL(page, 'dos.stl', Buffer.from(stlCubes([[0, 0, 0], [20, 0, 0]], 40)));
    console.log('DOS', JSON.stringify(dos));
    expect(volumenMm3(dos.texto)).toBeCloseTo(96000, -2);
    // Uno dentro de otro (40 y 20 centrados): unión = 64000, no 72000.
    const dentro = await medirSTL(page, 'dentro.stl', Buffer.from(stlCubes([[0, 0, 0]], 40).replace('endsolid prueba', '') + stlCubes([[0, 0, 0]], 20).replace('solid prueba', '')));
    console.log('DENTRO', JSON.stringify(dentro));
    expect(volumenMm3(dentro.texto)).toBeCloseTo(64000, -2);
    // Escala no uniforme [2,1,1] sobre los dos cubos: 192000.
    const esc = await medirSTL(page, 'dos.stl', Buffer.from(stlCubes([[0, 0, 0], [20, 0, 0]], 40)), async (id) => {
      await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { scale: [2, 1, 1] }, true), id);
    });
    console.log('ESC', JSON.stringify(esc));
    expect(volumenMm3(esc.texto)).toBeCloseTo(192000, -2);
  });

  test('tres cubos que se cruzan en cadena, sin caras que coincidan: Medir muestra la unión (144000 mm³)', async ({ page }) => {
    await abrirWeb(page);
    const tres = await medirSTL(page, 'cadena.stl', Buffer.from(stlCubes([[0, 0, 0], [25, 0, 0], [50, 0, 0]], 40)));
    await expect.poll(async () => volumenMm3((await page.getByTestId('measure-object-totals').innerText()).replace(/\s+/g, ' ')), { timeout: 20_000 }).toBeCloseTo(144000, -2);
    void tres;
  });

  // Defecto corregido (lote G): al importar, dos partes con una cara exacta en común quedan soldadas (aquí el primer y el tercer cubo
  // en x = 20) y Medir mostraba la suma sin aviso.
  test('tres cubos que se cruzan, dos de ellos con una cara en común: Medir muestra la unión (128000 mm³) o dice que es aproximado, no la suma (192000)', async ({ page }) => {
    await abrirWeb(page);
    const tres = await medirSTL(page, 'tres.stl', Buffer.from(stlCubes([[0, 0, 0], [20, 0, 0], [40, 0, 0]], 40)));
    await page.waitForTimeout(12_000);
    const texto = (await page.getByTestId('measure-object-totals').innerText()).replace(/\s+/g, ' ');
    console.log('TRES', texto, tres.nota);
    expect(volumenMm3(texto)).toBeCloseTo(128000, -2);
  });

  test('dos esferas que se cruzan: volumen contra la fórmula de la unión (lente)', async ({ page }) => {
    await abrirWeb(page);
    const r = 15, d = 20;
    const esf = (c: V3) => sphereTris(r, c, 64, 32);
    const exacto = 2 * (4 / 3) * Math.PI * r ** 3 - (Math.PI * (4 * r + d) * (2 * r - d) ** 2) / 12;
    const m = await medirSTL(page, 'esferas.stl', stlEsf([...esf([0, 0, 0]), ...esf([d, 0, 0])]));
    console.log('ESFERAS', JSON.stringify(m), 'exacto', exacto);
    expect(Math.abs(volumenMm3(m.texto) - exacto) / exacto).toBeLessThan(0.02);
  });

  test('unidades de Medir: cm, pulgadas, mL y litros con una pieza de valor conocido; el cambio no altera la pieza', async ({ page }) => {
    await abrirWeb(page);
    await medirSTL(page, 'cubo.stl', Buffer.from(stlCubes([[0, 0, 0]], 100)));
    const antes = await st(page, (s) => ({ pos: s.objects[0].position, esc: s.objects[0].scale, vol: s.objects[0].stats.volumeMm3, tri: s.objects[0].stats.triangles }));
    const textos: Record<string, string> = {};
    for (const u of ['mm', 'cm', 'm', 'in', 'ft']) {
      await page.evaluate((x) => (window as any).__s.getState().setUnitSystem(x), u);
      await page.waitForTimeout(400);
      textos[u] = (await page.getByTestId('measure-object-totals').innerText()).replace(/\s+/g, ' ');
    }
    console.log('UNIDADES', JSON.stringify(textos));
    // Cubo de 100 mm: 1 000 000 mm³ = 1000 cm³ = 1000 mL = 1 L = 61,02 in³.
    expect(textos.cm).toMatch(/1\.?000(,0+)? ?cm/);
    expect(textos.cm).toMatch(/1(,0+)? ?L|1\.000(,0+)? ?mL/);
    expect(textos.in).toMatch(/61,0\d* ?in/);
    const despues = await st(page, (s) => ({ pos: s.objects[0].position, esc: s.objects[0].scale, vol: s.objects[0].stats.volumeMm3, tri: s.objects[0].stats.triangles }));
    expect(despues).toEqual(antes);
  });
});
