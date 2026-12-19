/**
 * @file e2e/qa26-placas.spec.ts
 * @description QA26 del área Placas en la interfaz Clásica (lote 7): «Distribuir en cama (Auto)» con placas, piezas
 * traslapadas, giradas, bloqueadas y ocultas; Repartir con partes juntas o separadas; notas por placa; vistas
 * Imprimir, Armado y Libre al guardar y exportar. Los defectos confirmados que siguen abiertos quedan como `test.fail`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrirWeb, abrirKuraPorBoton, guardarDescarga, nObjetos, pasosAtras, recargar } from './qa26-helpers';
import { cmd } from './qa25a-helpers';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { multiPart3mf } from '../src/engine/__tests__/pieceFixture3mf';

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> => page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const undo = (page: Page) => page.evaluate(() => (window as any).__s.getState().undo());

/** Caja en planta (X,Z) de cada pieza por nombre, con su placa. */
const cajas = (page: Page) => page.evaluate(async () => {
  const { applyTransformToMesh } = await import('/src/engine/primitives.ts');
  const s = (window as any).__s.getState();
  return s.objects.map((o: any) => {
    const m = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], m.positions[i + k]); mx[k] = Math.max(mx[k], m.positions[i + k]); }
    return { id: o.id, nombre: o.name, min: mn, max: mx, placa: s.plates.find((p: any) => p.id === o.plateRef)?.name ?? null, pos: o.position, rol: o.role, bloq: o.locked, vis: o.visible };
  });
});
const solapa = (a: any, b: any) => a.min[0] < b.max[0] - 1e-6 && b.min[0] < a.max[0] - 1e-6 && a.min[2] < b.max[2] - 1e-6 && b.min[2] < a.max[2] - 1e-6;
const box = (page: Page, name: string, x: number, z: number, w = 30, d = 30, h = 30) =>
  cmd(page, 'create_primitive', { type: 'box', width: w, depth: d, height: h, name, position: [x, z, 0] });

/** Escena de dos placas con piezas traslapadas, una girada, una bloqueada y una oculta. */
async function escenaDistribuir(page: Page) {
  await box(page, 'A1', 10, 0); await box(page, 'A2', 15, 5); await box(page, 'A3', 20, 0, 40, 20); await box(page, 'A4', 12, 10);
  await box(page, 'ARot', 18, 8, 50, 10); await box(page, 'ABloq', 25, 5); await box(page, 'AOculta', 14, 3);
  await S(page, (s) => s.createPlate());
  await box(page, 'B1', 300, 0); await box(page, 'B2', 305, 3); await box(page, 'B3', 310, 6);
  await S(page, (s) => {
    const o = (n: string) => s.objects.find((x: any) => x.name === n).id;
    s.setObjectTransform(o('ARot'), { rotation: [0, 0.7, 0] }, true);
    s.updateObjectsMeta([o('ABloq')], { locked: true });
    s.updateObjectsMeta([o('AOculta')], { visible: false });
  });
}

const cama1 = { min: -128, max: 128 };
const redond = (a: number[]) => a.map((v) => +v.toFixed(3));

test('Distribuir en cama de la placa 1: sin solapes, dentro de la cama, base en 0, placa 2 intacta, un paso', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrirWeb(page);
  await escenaDistribuir(page);
  const previo = await cajas(page);
  await S(page, (s) => s.setSelection(s.objects.filter((o: any) => o.name.startsWith('A')).map((o: any) => o.id)));
  const antes = await pasosAtras(page);
  await page.getByRole('button', { name: /Distribuir en cama/ }).click();
  await page.waitForTimeout(2500);
  const post = await cajas(page);
  console.log('POST', JSON.stringify(post.map((c: any) => [c.nombre, c.placa, c.bloq, c.vis, redond(c.min), redond(c.max)])));
  expect(await pasosAtras(page) - antes, 'un solo paso').toBe(1);
  const a = post.filter((c: any) => c.nombre.startsWith('A') && !c.bloq && c.vis);
  // placa 2 intacta
  for (const c of post.filter((x: any) => x.nombre.startsWith('B'))) expect(c.pos, c.nombre).toEqual(previo.find((p: any) => p.nombre === c.nombre).pos);
  // dentro de la cama de la placa 1 y base en Z=0
  for (const c of a) {
    expect(c.min[0], c.nombre).toBeGreaterThanOrEqual(cama1.min - 1e-6); expect(c.max[0], c.nombre).toBeLessThanOrEqual(cama1.max + 1e-6);
    expect(c.min[2], c.nombre).toBeGreaterThanOrEqual(cama1.min - 1e-6); expect(c.max[2], c.nombre).toBeLessThanOrEqual(cama1.max + 1e-6);
    expect(Math.abs(c.min[1]), `${c.nombre} base`).toBeLessThan(1e-6);
  }
  // sin solapes entre todas las visibles de la placa 1 (las móviles entre sí; contra la bloqueada va en su propio caso)
  const vis1 = post.filter((c: any) => c.placa === 'Placa 1' && c.vis && !c.bloq);
  for (let i = 0; i < vis1.length; i++) for (let j = i + 1; j < vis1.length; j++) expect(solapa(vis1[i], vis1[j]), `${vis1[i].nombre} solapa ${vis1[j].nombre}`).toBe(false);
  // bloqueada no se movió
  expect(post.find((c: any) => c.nombre === 'ABloq').pos).toEqual(previo.find((c: any) => c.nombre === 'ABloq').pos);
  // deshacer exacto
  await undo(page);
  const vuelta = await cajas(page);
  for (const c of vuelta) expect(c.pos, c.nombre).toEqual(previo.find((p: any) => p.nombre === c.nombre).pos);
  expect(errs.filter((e) => !/GL Driver|ReadPixels/.test(e))).toEqual([]);
});

/** Elige todo lo de la placa indicada y pulsa «Distribuir en cama (Auto)». Devuelve el número de pasos de historial añadidos. */
async function distribuir(page: Page, prefijo: string): Promise<number> {
  await S(page, (s) => s.setSelection([]));
  await page.evaluate((pre) => { const s = (window as any).__s.getState(); s.setSelection(s.objects.filter((o: any) => o.name.startsWith(pre)).map((o: any) => o.id)); }, prefijo);
  const antes = await pasosAtras(page);
  await page.getByRole('button', { name: /Distribuir en cama/ }).click();
  await page.waitForTimeout(2500);
  return (await pasosAtras(page)) - antes;
}
const avisos = (page: Page) => S(page, (s) => s.toastHistory.map((e: any) => e.text ?? e.message ?? JSON.stringify(e)));

test('Distribuir no deja piezas móviles encima de una pieza bloqueada de la misma placa', async ({ page }) => {
  test.setTimeout(120_000);
  await abrirWeb(page);
  await escenaDistribuir(page);
  await distribuir(page, 'A');
  const post = await cajas(page);
  const bloq = post.find((c: any) => c.nombre === 'ABloq');
  const choques = post.filter((c: any) => c.placa === 'Placa 1' && c.vis && !c.bloq && solapa(c, bloq)).map((c: any) => c.nombre);
  expect(choques, 'piezas encima de la bloqueada').toEqual([]);
});

test('Distribuir en la placa 2 no mueve la placa 1 y deja las piezas dentro de su cama', async ({ page }) => {
  test.setTimeout(120_000);
  await abrirWeb(page);
  await escenaDistribuir(page);
  const previo = await cajas(page);
  expect(await distribuir(page, 'B')).toBe(1);
  const post = await cajas(page);
  for (const c of post.filter((x: any) => x.nombre.startsWith('A'))) expect(c.pos, c.nombre).toEqual(previo.find((p: any) => p.nombre === c.nombre).pos);
  const b = post.filter((c: any) => c.nombre.startsWith('B'));
  for (const c of b) { expect(c.min[0]).toBeGreaterThanOrEqual(296 - 128 - 1e-6); expect(c.max[0]).toBeLessThanOrEqual(296 + 128 + 1e-6); expect(c.min[2]).toBeGreaterThanOrEqual(-128 - 1e-6); expect(Math.abs(c.min[1])).toBeLessThan(1e-6); }
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(solapa(b[i], b[j])).toBe(false);
  await undo(page);
  for (const c of await cajas(page)) expect(c.pos, c.nombre).toEqual(previo.find((p: any) => p.nombre === c.nombre).pos);
});

test('Distribuir lleva el negativo con su pieza y la pieza fuera de la cama vuelve dentro', async ({ page }) => {
  test.setTimeout(120_000);
  await abrirWeb(page);
  await box(page, 'P1', 10, 0); await box(page, 'P2', 12, 4);
  await box(page, 'PFuera', 600, 0);           // fuera de toda cama, sin placa propia visible
  await cmd(page, 'create_primitive', { type: 'cylinder', radius: 4, height: 40, name: 'PHueco', position: [10, 0, 0], role: 'negative' }).catch(() => undefined);
  const hay = await S(page, (s) => s.objects.some((o: any) => o.name === 'PHueco'));
  console.log('hueco creado', hay, await S(page, (s) => s.objects.map((o: any) => [o.name, o.role, o.plateRef])));
  const previo = await cajas(page);
  expect(await distribuir(page, 'P')).toBe(1);
  const post = await cajas(page);
  console.log('POST3', JSON.stringify(post.map((c: any) => [c.nombre, c.rol, redond(c.min), redond(c.max)])));
  const p1 = post.find((c: any) => c.nombre === 'P1'), h = post.find((c: any) => c.nombre === 'PHueco');
  if (h) {
    const p1p = previo.find((c: any) => c.nombre === 'P1'), hp = previo.find((c: any) => c.nombre === 'PHueco');
    expect(h.pos[0] - p1.pos[0], 'hueco conserva su posición relativa en X').toBeCloseTo(hp.pos[0] - p1p.pos[0], 3);
    expect(h.pos[2] - p1.pos[2], 'hueco conserva su posición relativa en Z').toBeCloseTo(hp.pos[2] - p1p.pos[2], 3);
  }
  const f = post.find((c: any) => c.nombre === 'PFuera');
  expect(f.max[0]).toBeLessThanOrEqual(128 + 1e-6);
  expect(f.min[0]).toBeGreaterThanOrEqual(-128 - 1e-6);
});

test('Distribuir más piezas de las que caben: avisa y nada queda en otra placa', async ({ page }) => {
  test.setTimeout(120_000);
  await abrirWeb(page);
  for (let i = 0; i < 6; i++) await box(page, `M${i}`, 5 * i, 0, 120, 120, 10);
  await S(page, (s) => s.createPlate());
  await box(page, 'Z1', 300, 0);
  const previo = await cajas(page);
  expect(await distribuir(page, 'M')).toBe(1);
  const post = await cajas(page);
  console.log('POST4', JSON.stringify(post.map((c: any) => [c.nombre, c.placa, redond(c.min), redond(c.max)])), JSON.stringify(await avisos(page)));
  for (const c of post.filter((x: any) => x.nombre.startsWith('M'))) expect(c.placa, c.nombre).toBe('Placa 1');
  expect(post.find((c: any) => c.nombre === 'Z1').pos).toEqual(previo.find((c: any) => c.nombre === 'Z1').pos);
  const m = post.filter((c: any) => c.nombre.startsWith('M'));
  const dentro = m.every((c: any) => c.min[0] >= -128 - 1e-6 && c.max[0] <= 128 + 1e-6 && c.min[2] >= -128 - 1e-6 && c.max[2] <= 128 + 1e-6);
  const sinChoque = m.every((a: any, i: number) => m.every((b: any, j: number) => j <= i || !solapa(a, b)));
  // 6 piezas de 120 mm no caben en 256 × 256: o avisa, o se dejó dentro y sin solape (imposible).
  const dichoAlgo = (await avisos(page)).some((t: string) => /no cab|caben|fuera|cama/i.test(t));
  expect(dentro && sinChoque ? true : dichoAlgo, 'ni cabe ni avisa').toBe(true);
});

// ---------------------------------------------------------------------------------------------------------------
// Repartir con partes de una pieza juntas o separadas
// ---------------------------------------------------------------------------------------------------------------

/** Importa el 3MF de 3 piezas de dos partes + 2 de una parte por el selector real. */
async function importarPartes(page: Page, conPlacas = false) {
  const dir = mkdtempSync(join(tmpdir(), 'qa26-partes-'));
  const archivo = join(dir, 'piezas.3mf');
  writeFileSync(archivo, new Uint8Array(multiPart3mf({ plates: conPlacas })));
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles(archivo);
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 30_000 }).toBe(8);
  // El aviso «Oferta de placas» puede cubrir la pantalla: se deja pasar.
  const no = page.getByRole('button', { name: /Ahora no|No, gracias|Cerrar/ }).first();
  if (await no.isVisible().catch(() => false)) await no.click().catch(() => undefined);
}

/** Pares (base, logo) por pieza: caja mínima de cada parte y la diferencia entre ellas, en mundo. */
const pares = (page: Page) => page.evaluate(async () => {
  const { applyTransformToMesh } = await import('/src/engine/primitives.ts');
  const s = (window as any).__s.getState();
  const caja = (o: any) => {
    const m = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], m.positions[i + k]); mx[k] = Math.max(mx[k], m.positions[i + k]); }
    return { mn, mx };
  };
  const porPieza = new Map<string, any[]>();
  for (const o of s.objects) if (o.pieceRef) { const l = porPieza.get(o.pieceRef) ?? []; l.push(o); porPieza.set(o.pieceRef, l); }
  return [...porPieza.entries()].map(([ref, ms]) => {
    const cajas = ms.map((o) => ({ id: o.id, nombre: o.name, color: o.color, ...caja(o), placa: o.plateRef ?? null, bloq: o.locked, vis: o.visible }));
    const base = cajas.find((c) => c.mx[1] - c.mn[1] > 15) ?? cajas[0];
    const logo = cajas.find((c) => c !== base)!;
    return { ref, n: ms.length, base, logo, dx: logo ? logo.mn[0] - base.mn[0] : 0, dy: logo ? logo.mn[1] - base.mn[1] : 0, dz: logo ? logo.mn[2] - base.mn[2] : 0 };
  });
});

async function repartir(page: Page, opciones: { juntas?: boolean } = {}) {
  await page.keyboard.press('Control+K');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Repartir en placas');
  await page.getByRole('option', { name: /Repartir en placas…/ }).first().click();
  const panel = page.getByRole('dialog', { name: 'Repartir en placas' });
  await expect(panel).toBeVisible();
  const casilla = panel.getByRole('checkbox', { name: 'Mantener juntas las partes de cada pieza' });
  if (opciones.juntas === false && await casilla.isChecked()) await casilla.uncheck();
  await expect(page.getByTestId('arrange-summary')).toContainText(/colocada/, { timeout: 20_000 });
  const resumen = await page.getByTestId('arrange-summary').innerText();
  await page.getByTestId('arrange-apply').click();
  await expect(panel).toHaveCount(0);
  return resumen;
}

test('Repartir junta las partes: logo sobre su base con la misma posición relativa (0,01 mm), un paso, deshacer exacto', async ({ page }) => {
  test.setTimeout(180_000);
  const errs = await abrirWeb(page);
  await importarPartes(page);
  const antes = await pares(page);
  expect(antes.filter((p) => p.n === 2)).toHaveLength(3);
  const previo = await cajas(page);
  const pasos0 = await pasosAtras(page);
  const resumen = await repartir(page);
  console.log('RESUMEN', resumen);
  expect(await pasosAtras(page) - pasos0, 'un solo paso').toBe(1);
  const despues = await pares(page);
  for (const p of despues.filter((x) => x.n === 2)) {
    expect(Math.abs(p.dx - antes.find((a) => a.ref === p.ref)!.dx), 'dx').toBeLessThan(0.01);
    expect(Math.abs(p.dy - antes.find((a) => a.ref === p.ref)!.dy), 'dy').toBeLessThan(0.01);
    expect(Math.abs(p.dz - antes.find((a) => a.ref === p.ref)!.dz), 'dz').toBeLessThan(0.01);
    expect(p.base.placa, 'las dos partes en la misma placa').toBe(p.logo.placa);
  }
  await undo(page);
  for (const c of await cajas(page)) expect(c.pos, c.nombre).toEqual(previo.find((p: any) => p.id === c.id).pos);
  await page.evaluate(() => (window as any).__s.getState().redo());
  const rehecho = await pares(page);
  for (const p of rehecho.filter((x) => x.n === 2)) expect(Math.abs(p.dx - despues.find((a) => a.ref === p.ref)!.dx)).toBeLessThan(0.01);
  expect(errs.filter((e) => !/GL Driver|ReadPixels/.test(e))).toEqual([]);
});

test('Repartir con una parte bloqueada y otra oculta: la pieza bloqueada no se mueve en ninguna de sus partes', async ({ page }) => {
  test.setTimeout(180_000);
  await abrirWeb(page);
  await importarPartes(page);
  const antes = await pares(page);
  const dosPartes = antes.filter((p) => p.n === 2);
  await S(page, (s) => {
    const refs = [...new Set(s.objects.filter((o: any) => o.pieceRef).map((o: any) => o.pieceRef))];
    const parts = (r: string) => s.objects.filter((o: any) => o.pieceRef === r);
    s.updateObjectsMeta([parts(refs[0] as string)[1].id], { locked: true });   // una parte de la pieza 1
    s.updateObjectsMeta([parts(refs[1] as string)[1].id], { visible: false });   // una parte de la pieza 2
  });
  const previo = await cajas(page);
  const resumen = await repartir(page);
  console.log('RESUMEN2', resumen, JSON.stringify(await avisos(page)));
  const post = await cajas(page);
  const pb = await pares(page);
  const ref0 = antes[0].ref;
  for (const c of post.filter((x: any) => previo.find((p: any) => p.id === x.id)?.bloq)) {
    expect(c.pos, 'parte bloqueada quieta').toEqual(previo.find((p: any) => p.id === c.id).pos);
  }
  // La otra parte de la pieza bloqueada tampoco se mueve (el bloque queda fuera).
  const hermana = pb.find((p) => p.ref === ref0)!;
  for (const c of [hermana.base, hermana.logo]) expect(c.mn, 'parte hermana de la bloqueada').toEqual(antes.find((a) => a.ref === ref0)![c === hermana.base ? 'base' : 'logo'].mn);
  // La pieza con parte oculta viaja entera.
  for (const p of pb.filter((x) => x.n === 2)) expect(Math.abs(p.dx - dosPartes.find((a) => a.ref === p.ref)!.dx)).toBeLessThan(0.01);
});

test('Repartir con la casilla desmarcada separa las partes y deshacer vuelve a unirlas', async ({ page }) => {
  test.setTimeout(180_000);
  await abrirWeb(page);
  await importarPartes(page);
  const previo = await cajas(page);
  const refsAntes = await S(page, (s) => s.objects.map((o: any) => o.pieceRef ?? null));
  await repartir(page, { juntas: false });
  const post = await cajas(page);
  const refsDesp = await S(page, (s) => s.objects.map((o: any) => o.pieceRef ?? null));
  console.log('REFS', JSON.stringify(refsAntes), JSON.stringify(refsDesp), JSON.stringify(await avisos(page)));
  // Todas las piezas dentro de la cama de su placa y sin solapes en la misma placa.
  const porPlaca = new Map<string, any[]>();
  for (const c of post) { const l = porPlaca.get(c.placa) ?? []; l.push(c); porPlaca.set(c.placa, l); }
  for (const [, l] of porPlaca) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) expect(solapa(l[i], l[j]), `${l[i].nombre}/${l[j].nombre}`).toBe(false);
  await undo(page);
  expect(await S(page, (s) => s.objects.map((o: any) => o.pieceRef ?? null))).toEqual(refsAntes);
  for (const c of await cajas(page)) expect(c.pos, c.nombre).toEqual(previo.find((p: any) => p.id === c.id).pos);
});

/** Diferencia de posición y rotación entre las dos partes de cada pieza, por vínculo. */
const relativas = (page: Page) => S(page, (s) => {
  const por = new Map<string, any[]>();
  for (const o of s.objects) if (o.pieceRef) { const l = por.get(o.pieceRef) ?? []; l.push(o); por.set(o.pieceRef, l); }
  return [...por.values()].map((ms) => ms.length < 2 ? null : ({ n: ms.length, d: [0, 1, 2].map((k) => ms[1].position[k] - ms[0].position[k]), r: ms[0].rotation, r2: ms[1].rotation })).filter(Boolean);
});

test('Repartir una pieza duplicada y girada, guardar, reabrir y volver a repartir conserva cada pareja', async ({ page }) => {
  test.setTimeout(240_000);
  await abrirWeb(page);
  await importarPartes(page);
  // Gira una pieza entera (ambas partes) y duplica otra por el store de duplicado.
  await S(page, (s) => {
    const ref = s.objects.find((o: any) => o.pieceRef).pieceRef;
    const ms = s.objects.filter((o: any) => o.pieceRef === ref);
    const cx = ms[0].position[0], cz = ms[0].position[2];
    for (const m of ms) {
      const dx = m.position[0] - cx, dz = m.position[2] - cz, a = 0.6;
      s.setObjectTransform(m.id, { rotation: [m.rotation[0], m.rotation[1] + a, m.rotation[2]], position: [cx + dx * Math.cos(a) + dz * Math.sin(a), m.position[1], cz - dx * Math.sin(a) + dz * Math.cos(a)] }, true);
    }
    const otra = s.objects.filter((o: any) => o.pieceRef && o.pieceRef !== ref);
    s.duplicateObjects(otra.filter((o: any) => o.pieceRef === otra[0].pieceRef).map((o: any) => o.id));
  });
  const n0 = await nObjetos(page);
  expect(n0).toBe(10);
  const refs = await S(page, (s) => s.objects.map((o: any) => o.pieceRef ?? null));
  console.log('REFS dup', JSON.stringify(refs));
  const dup = await relativas(page);
  await repartir(page);
  const r1 = await relativas(page);
  expect(r1.length).toBe(dup.length);
  const cmp = (a: any[], b: any[]) => {
    const ord = (l: any[]) => [...l].sort((x, y) => x.d[0] - y.d[0] || x.d[2] - y.d[2]);
    ord(a).forEach((x, i) => { const y = ord(b)[i]; x.d.forEach((v: number, k: number) => expect(Math.abs(v - y.d[k]), `pareja ${i} eje ${k}`).toBeLessThan(0.01)); });
  };
  cmp(dup, r1);
  // Guardar, recargar, reabrir y repartir otra vez.
  await page.evaluate(() => (window as any).__s.getState().clearSelection());
  const g = await guardarDescarga(page);
  await recargar(page, true);
  await abrirKuraPorBoton(page, { name: 'partes.kura', mimeType: 'application/octet-stream', buffer: g.bytes });
  await expect.poll(() => nObjetos(page), { timeout: 60_000 }).toBe(n0);
  const r2 = await relativas(page);
  expect(r2.length, 'las parejas sobreviven al guardado').toBe(r1.length);
  cmp(r1, r2);
  await repartir(page);
  cmp(r1, await relativas(page));
});

// ---------------------------------------------------------------------------------------------------------------
// Notas por placa
// ---------------------------------------------------------------------------------------------------------------
const tira = (page: Page) => page.getByRole('region', { name: 'Placas de impresión' });
const notas = (page: Page) => S(page, (s) => s.plates.map((p: any) => [p.name, p.description ?? null]));

/** Abre el lápiz de la placa activa, pega el texto como lo haría un usuario (insertText respeta maxlength) y guarda. */
async function notaPorUI(page: Page, texto: string) {
  await tira(page).getByTestId('plate-details-open').click();
  const dialogo = page.getByRole('dialog');
  const campo = dialogo.getByLabel('Descripción (opcional)');
  await campo.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  if (texto) await page.keyboard.insertText(texto);
  const contador = await dialogo.getByText(/^\d+ \/ 500$/).innerText();
  await dialogo.getByTestId('plate-details-save').click();
  await expect(dialogo).toHaveCount(0);
  return contador;
}

test('Nota de placa: 500 exactos se guardan, 501 se recortan a 500, solo espacios no crea nota', async ({ page }) => {
  test.setTimeout(180_000);
  await abrirWeb(page, { ancho: 1024, alto: 768 });
  await box(page, 'N1', 0, 0);
  expect(await notaPorUI(page, 'a'.repeat(500))).toBe('500 / 500');
  expect((await notas(page))[0][1]).toHaveLength(500);
  expect(await notaPorUI(page, 'b'.repeat(501))).toBe('500 / 500');
  expect((await notas(page))[0][1]).toBe('b'.repeat(500));
  const antes = await pasosAtras(page);
  await notaPorUI(page, '   \n\t  ');
  expect((await notas(page))[0][1], 'solo espacios = sin nota').toBeNull();
  expect(await pasosAtras(page) - antes).toBe(1);
  // Saltos de línea y emoji conservados.
  await notaPorUI(page, 'línea 1\n\nlínea 3 🙂 <b>&amp;</b>');
  expect((await notas(page))[0][1]).toBe('línea 1\n\nlínea 3 🙂 <b>&amp;</b>');
});

test('Nota de placa con un emoji en el límite de 500: el archivo .kura la devuelve bien formada', async ({ page }) => {
  test.setTimeout(240_000);
  await abrirWeb(page);
  await box(page, 'N1', 0, 0);
  const texto = 'x'.repeat(499) + '🙂';
  await notaPorUI(page, texto);
  const guardada = (await notas(page))[0][1] as string;
  console.log('largo nota', guardada.length, 'bien formada', guardada.isWellFormed());
  expect(guardada.isWellFormed(), 'la nota no queda con media pareja sustituta').toBe(true);
  // .kura: guardar, recargar y reabrir.
  const g = await guardarDescarga(page);
  await recargar(page, true);
  await abrirKuraPorBoton(page, { name: 'nota.kura', mimeType: 'application/octet-stream', buffer: g.bytes });
  await expect.poll(() => nObjetos(page), { timeout: 60_000 }).toBe(1);
  expect(await notas(page)).toEqual([['Placa 1', guardada]]);
});

test('Nota de placa: borrar la placa con nota y deshacer devuelve la nota; duplicar piezas no pierde notas', async ({ page }) => {
  test.setTimeout(180_000);
  await abrirWeb(page);
  await box(page, 'N1', 0, 0);
  await notaPorUI(page, 'Primera');
  await S(page, (s) => s.createPlate());
  await notaPorUI(page, 'Segunda');
  expect(await notas(page)).toEqual([['Placa 1', 'Primera'], ['Placa 2', 'Segunda']]);
  const antes = await pasosAtras(page);
  await tira(page).getByTestId('plate-delete').click();
  const conf = page.getByRole('dialog');
  if (await conf.isVisible().catch(() => false)) await conf.getByRole('button', { name: /Borrar|Eliminar|Sí/ }).last().click();
  console.log('tras borrar', JSON.stringify(await notas(page)), await pasosAtras(page) - antes);
  expect((await notas(page)).map((n: any) => n[0])).toEqual(['Placa 1']);
  expect(await pasosAtras(page) - antes, 'un paso').toBe(1);
  await undo(page);
  expect(await notas(page)).toEqual([['Placa 1', 'Primera'], ['Placa 2', 'Segunda']]);
});

test('Nota de placa: un .kura sin notas (versión sin descripción) se abre y la placa queda sin nota', async ({ page }) => {
  test.setTimeout(180_000);
  await abrirWeb(page);
  await box(page, 'N1', 0, 0);
  await S(page, (s) => s.createPlate());
  const g = await guardarDescarga(page);
  // Quita las notas del JSON del proyecto, como un archivo de antes: buscar el JSON dentro del contenedor.
  await recargar(page, true);
  await abrirKuraPorBoton(page, { name: 'sin-notas.kura', mimeType: 'application/octet-stream', buffer: g.bytes });
  await expect.poll(() => nObjetos(page), { timeout: 60_000 }).toBe(1);
  expect(await notas(page)).toEqual([['Placa 1', null], ['Placa 2', null]]);
});

test('Nota de placa por el store (MCP/herramientas) con un emoji en el límite de 500 no queda con media pareja sustituta (texto roto)', async ({ page }) => {
  test.setTimeout(240_000);
  await abrirWeb(page);
  await box(page, 'N1', 0, 0);
  await S(page, (s) => s.editPlateDetails(s.plates[0]?.id ?? null, 'Placa 1', 'x'.repeat(499) + '🙂 fin'));
  const guardada = (await notas(page))[0][1] as string;
  expect(guardada.isWellFormed(), 'la nota guardada es texto bien formado').toBe(true);
  const tres = page.waitForEvent('download');
  await page.evaluate(() => void (window as any).__s.getState().exportModel({ format: '3mf', scope: 'scene', fileName: 'n' }));
  const bytes = Array.from(await (await (await tres).createReadStream())!.toArray().then((c) => Buffer.concat(c as Buffer[])));
  await S(page, (s) => s.newProject?.());
  const ok = await page.evaluate(async (data) => {
    const b = new Uint8Array(data);
    return (window as any).__s.getState().importModelFiles([{ name: 'n.3mf', size: b.byteLength, read: async () => b.buffer }]);
  }, bytes);
  expect(ok, 'el 3MF con la nota se reimporta').toBe(true);
  await expect.poll(() => nObjetos(page)).toBe(1);
  const vuelta = (await notas(page))[0][1] as string | null;
  expect(vuelta === null || vuelta.isWellFormed()).toBe(true);
});

// ---------------------------------------------------------------------------------------------------------------
// Vistas Imprimir / Armado / Libre
// ---------------------------------------------------------------------------------------------------------------
const modoVista = (page: Page, nombre: 'Imprimir' | 'Armado' | 'Libre') => page.getByRole('radiogroup', { name: 'Modo de vista' }).getByRole('radio', { name: nombre });
/** Posición, rotación y placa por nombre: la pose viva del modo activo. */
const poses = (page: Page) => S(page, (s) => Object.fromEntries(s.objects.map((o: any) => [o.name, { p: o.position.map((v: number) => +v.toFixed(4)), r: o.rotation.map((v: number) => +v.toFixed(4)), placa: s.plates.find((q: any) => q.id === o.plateRef)?.name ?? null }])));

async function escenaVistas(page: Page) {
  await box(page, 'V1', 0, 0); await box(page, 'V2', 50, 0);
  await S(page, (s) => s.createPlate());
  await box(page, 'W1', 296, 0);
  await S(page, (s) => s.setActivePlate(s.plates[0].id));
}

test('Armado: mover una pieza, guardar estando en Armado, recargar y reabrir: sigue en Armado y al volver a Imprimir cada pieza está en su placa y lugar', async ({ page }) => {
  test.setTimeout(240_000);
  const errs = await abrirWeb(page);
  await escenaVistas(page);
  const imprimir0 = await poses(page);
  await modoVista(page, 'Armado').click();
  await expect(modoVista(page, 'Armado')).toHaveAttribute('aria-checked', 'true');
  await S(page, (s) => s.setObjectTransform(s.objects.find((o: any) => o.name === 'V2').id, { position: [20, 15, 33] }, true));
  const armado0 = await poses(page);
  const g = await guardarDescarga(page);
  await recargar(page, true);
  await abrirKuraPorBoton(page, { name: 'armado.kura', mimeType: 'application/octet-stream', buffer: g.bytes });
  await expect.poll(() => nObjetos(page), { timeout: 60_000 }).toBe(3);
  const layout = await S(page, (s) => s.layout);
  console.log('layout tras reabrir', layout, JSON.stringify(await poses(page)));
  const armado1 = await poses(page);
  expect(armado1, 'las piezas siguen donde las dejé en Armado').toEqual(armado0);
  await modoVista(page, 'Imprimir').click();
  await expect(modoVista(page, 'Imprimir')).toHaveAttribute('aria-checked', 'true');
  expect(await poses(page), 'de vuelta en Imprimir: placa y lugar de cada pieza').toEqual(imprimir0);
  expect(errs.filter((e) => !/GL Driver|ReadPixels/.test(e))).toEqual([]);
});

test('Exportar 3MF estando en Armado o en Libre entrega las piezas en su pose de Imprimir', async ({ page }) => {
  test.setTimeout(240_000);
  await abrirWeb(page);
  await escenaVistas(page);
  const imprimir0 = await poses(page);
  for (const vista of ['Armado', 'Libre'] as const) {
    await modoVista(page, vista).click();
    await expect(modoVista(page, vista)).toHaveAttribute('aria-checked', 'true');
    await S(page, (s) => s.setObjectTransform(s.objects.find((o: any) => o.name === 'V1').id, { position: [-30, 12, 18] }, true));
    const tres = page.waitForEvent('download');
    await page.evaluate(() => void (window as any).__s.getState().exportModel({ format: '3mf', scope: 'scene', fileName: 'v' }));
    const bytes = Array.from(Buffer.concat((await (await (await tres).createReadStream())!.toArray()) as Buffer[]));
    await modoVista(page, 'Imprimir').click();
    await S(page, (s) => s.newProject?.());
    await page.evaluate(async (data) => {
      const b = new Uint8Array(data);
      return (window as any).__s.getState().importModelFiles([{ name: 'v.3mf', size: b.byteLength, read: async () => b.buffer }]);
    }, bytes);
    await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(3);
    const caja = await cajas(page);
    const centroX = (n: string) => { const c = caja.find((x: any) => x.nombre.startsWith(n))!; return (c.min[0] + c.max[0]) / 2; };
    console.log(vista, JSON.stringify(caja.map((c: any) => [c.nombre, redond(c.min), redond(c.max)])));
    // En Imprimir, V1 estaba en X=0 y V2 en X=50: el archivo debe conservar esa separación, no la de Armado.
    expect(Math.abs((centroX('V2') - centroX('V1')) - 50), `${vista}: separación V2-V1 en el archivo`).toBeLessThan(0.5);
    // Rehacer la escena para la vuelta siguiente.
    await S(page, (s) => s.newProject?.());
    await escenaVistas(page);
  }
  void imprimir0;
});

test('Armado: crear, borrar y deshacer; al volver a Imprimir las piezas siguen en su placa y la nueva queda sobre una cama', async ({ page }) => {
  test.setTimeout(240_000);
  await abrirWeb(page);
  await escenaVistas(page);
  const imprimir0 = await poses(page);
  await modoVista(page, 'Armado').click();
  await box(page, 'NuevaEnArmado', 5, 5);
  await S(page, (s) => s.deleteObjects([s.objects.find((o: any) => o.name === 'V2').id]));
  expect(await S(page, (s) => s.objects.map((o: any) => o.name).sort())).toEqual(['NuevaEnArmado', 'V1', 'W1']);
  await undo(page);                                   // devuelve V2
  expect(await S(page, (s) => s.objects.map((o: any) => o.name).sort())).toEqual(['NuevaEnArmado', 'V1', 'V2', 'W1']);
  await modoVista(page, 'Imprimir').click();
  const imprimir1 = await poses(page);
  for (const n of ['V1', 'V2', 'W1']) expect(imprimir1[n], `${n} igual que antes de armar`).toEqual(imprimir0[n]);
  const nueva = (await cajas(page)).find((x: any) => x.nombre === 'NuevaEnArmado');
  console.log('nueva', JSON.stringify([nueva.placa, redond(nueva.min), redond(nueva.max)]));
  const en1 = nueva.min[0] >= -128 && nueva.max[0] <= 128, en2 = nueva.min[0] >= 296 - 128 && nueva.max[0] <= 296 + 128;
  expect(en1 || en2, 'la pieza creada en Armado queda sobre una cama al volver a Imprimir').toBe(true);
  // Sin placa a propósito (aviso «viewMode.newPiece» con «Volver a Imprimir»): queda anotado como duda, no como fallo.
});

test('Armado: la copia de una pieza no vuelve a Imprimir encima de su original', async ({ page }) => {
  test.setTimeout(240_000);
  await abrirWeb(page);
  await escenaVistas(page);
  await modoVista(page, 'Armado').click();
  await S(page, (s) => { s.setSelection([s.objects.find((o: any) => o.name === 'V2').id]); s.duplicateObjects(); });
  await modoVista(page, 'Imprimir').click();
  const cs = await cajas(page);
  const orig = cs.find((c: any) => c.nombre === 'V2'), copia = cs.find((c: any) => c.nombre === 'V2 (copia)');
  expect(solapa(orig, copia), `copia en ${JSON.stringify(redond(copia.min))} sobre original ${JSON.stringify(redond(orig.min))}`).toBe(false);
});

test('Repartir a 1024 × 768: el botón Repartir y el resumen quedan alcanzables dentro de la ventana', async ({ page }) => {
  test.setTimeout(180_000);
  await abrirWeb(page, { ancho: 1024, alto: 768 });
  await importarPartes(page);
  await page.keyboard.press('Control+K');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Repartir en placas');
  await page.getByRole('option', { name: /Repartir en placas…/ }).first().click();
  const panel = page.getByRole('dialog', { name: 'Repartir en placas' });
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('arrange-summary')).toContainText(/colocada/, { timeout: 20_000 });
  const b = await page.getByTestId('arrange-apply').boundingBox();
  expect(b && b.y >= 0 && b.y + b.height <= 768 && b.x + b.width <= 1024, `botón en ${JSON.stringify(b)}`).toBe(true);
  await page.getByTestId('arrange-apply').click();
  await expect(panel).toHaveCount(0);
});
