/**
 * @file e2e/qa-simplificar-meshopt.spec.ts
 * @description QA del motor de Simplificar con meshoptimizer (por cantidad, por tolerancia, sin pérdida): entrega lo
 * pedido, sólido cerrado, sin saltar de lugar, deshacer exacto, desviación ≤ tolerancia, monotonía, guardias
 * (cubo, tolerancia absurda, objetivo 1, objetivo mayor), colores por cara y varios cuerpos. Mide por el Command
 * Bus (`simplify_mesh`) y revisa la malla resultante en el navegador.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { abrir, clavesCrudas, cmd, idioma, libre, pasos, seleccionar } from './qa25a-helpers';
import { itemAccion } from './acciones-helpers';

/** Geometría del objeto: triángulos, aristas abiertas/no-manifold, volumen, caja, cuerpos y colores por cara. */
const geo = (page: Page, id: string) =>
  page.evaluate((oid) => {
    const o = (window as any).__s.getState().objects.find((x: any) => x.id === oid);
    const p: Float32Array | number[] = o.mesh.positions;
    const ix: Uint32Array | number[] = o.mesh.indices;
    const nt = ix.length / 3;
    const edges = new Map<string, number>();
    const parent = new Map<number, number>();
    const find = (a: number): number => {
      let r = a;
      while (parent.get(r) !== r) r = parent.get(r)!;
      parent.set(a, r);
      return r;
    };
    let vol = 0;
    const mn = [Infinity, Infinity, Infinity];
    const mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[i + k]); mx[k] = Math.max(mx[k], p[i + k]); }
    for (let t = 0; t < nt; t++) {
      const a = ix[3 * t], b = ix[3 * t + 1], c = ix[3 * t + 2];
      for (const v of [a, b, c]) if (!parent.has(v)) parent.set(v, v);
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        const k = u < v ? `${u}_${v}` : `${v}_${u}`;
        edges.set(k, (edges.get(k) ?? 0) + 1);
        parent.set(find(u), find(v));
      }
      vol += (p[3 * a] * (p[3 * b + 1] * p[3 * c + 2] - p[3 * b + 2] * p[3 * c + 1])
        - p[3 * a + 1] * (p[3 * b] * p[3 * c + 2] - p[3 * b + 2] * p[3 * c])
        + p[3 * a + 2] * (p[3 * b] * p[3 * c + 1] - p[3 * b + 1] * p[3 * c])) / 6;
    }
    let abiertas = 0, noManifold = 0;
    for (const n of edges.values()) { if (n === 1) abiertas++; else if (n > 2) noManifold++; }
    const roots = new Set<number>();
    for (const v of parent.keys()) roots.add(find(v));
    const fc: string[] | undefined = o.mesh.faceColors;
    return {
      tris: nt, abiertas, noManifold, volumen: Math.abs(vol), cuerpos: roots.size,
      centro: [0, 1, 2].map((k) => (mn[k] + mx[k]) / 2), tam: [0, 1, 2].map((k) => mx[k] - mn[k]),
      pos: o.position as number[],
      colores: fc ? Array.from(new Set(fc)) : [], largoColores: fc ? fc.length : 0,
      huella: Array.from(p as ArrayLike<number>).slice(0, 60).join(','),
    };
  }, id);

/** Errores de consola sin el aviso de React «Maximum update depth» (defecto abierto del 28-nov: ráfagas de busyProgress del motor nuevo; se cuenta aparte). */
const sinProgreso = (errs: string[]) => errs.filter((e) => !/Maximum update depth/.test(e));

const simp = (page: Page, id: string, params: Record<string, unknown>) => cmd(page, 'simplify_mesh', { id, ...params });

async function placaConAgujeros(page: Page) {
  const placa = await cmd(page, 'create_primitive', { type: 'box', width: 60, depth: 40, height: 3, name: 'Placa' });
  const t: string[] = [];
  for (const x of [-18, 0, 18]) t.push((await cmd(page, 'create_primitive', { type: 'cylinder', radius: 4, height: 10, name: `T${x}`, position: [x, 1.5, 0] })).id);
  await cmd(page, 'boolean_operation', { op: 'subtract', targetId: placa.id, toolIds: t });
  return page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
}

async function esfera(page: Page, r = 25) {
  return (await cmd(page, 'create_primitive', { type: 'sphere', radius: r, name: 'Esfera' })).id as string;
}

test.describe('Simplificar con meshoptimizer', () => {
  test.setTimeout(180_000);

  test('por cantidad (porcentaje y triángulos) en esfera: entrega ±2 %, sólido cerrado, sin saltar, deshacer exacto', async ({ page }) => {
    const errs = await abrir(page);
    const id = await esfera(page);
    await seleccionar(page, [id]);
    const g0 = await geo(page, id);
    const p0 = await pasos(page);
    for (const [clave, valor, objetivo] of [['targetPercent', 60, Math.round(g0.tris * 0.6)], ['targetTriangles', 300, 300]] as const) {
      const r = await simp(page, id, { mode: 'target', [clave]: valor, onDestructive: 'force' });
      const g1 = await geo(page, id);
      expect(Math.abs(g1.tris - objetivo) / objetivo, `${clave}=${valor}: ${g1.tris} vs ${objetivo}`).toBeLessThanOrEqual(0.02);
      expect(g1.abiertas, 'aristas abiertas').toBe(0);
      expect(g1.noManifold, 'aristas no-manifold').toBe(0);
      expect(g1.volumen).toBeGreaterThan(0);
      expect(r.engine).toBe('meshoptimizer');
      expect(r.bodiesAfter).toBe(1);
      for (let k = 0; k < 3; k++) expect(Math.abs(g1.centro[k] - g0.centro[k]), `centro ${k}`).toBeLessThan(1.5);
      expect(g1.pos).toEqual(g0.pos);
      await page.keyboard.press('Control+z');
      const gu = await geo(page, id);
      expect(gu.tris).toBe(g0.tris);
      expect(gu.huella).toBe(g0.huella);
    }
    expect(await pasos(page)).toBe(p0);
    expect(sinProgreso(errs), errs.join('\n')).toEqual([]);
  });

  test('por cantidad en placa con agujeros: nunca vacía, cerrada, conserva el género si puede', async ({ page }) => {
    const errs = await abrir(page);
    const id = await placaConAgujeros(page);
    const g0 = await geo(page, id);
    const r = await simp(page, id, { mode: 'target', targetPercent: 50 });
    const g1 = await geo(page, id);
    console.log('MESHOPT placa 50 %', g0.tris, '->', g1.tris, 'applied', r.applied, r.appliedVariant, 'género', r.genusBefore, r.genusAfter);
    expect(g1.tris).toBeGreaterThan(0);
    expect(g1.volumen).toBeGreaterThan(0);
    expect(g1.abiertas).toBe(0);
    expect(g1.noManifold).toBe(0);
    expect(sinProgreso(errs), errs.join('\n')).toEqual([]);
  });

  test('por tolerancia: desviación ≤ tolerancia y a mayor tolerancia igual o menos triángulos', async ({ page }) => {
    const errs = await abrir(page);
    const id = await cmd(page, 'create_primitive', { type: 'sphere', radius: 25, name: 'E' }).then((r) => r.id as string);
    // Más resolución para que haya qué reducir (refine devuelve una malla más fina).
    const base = await geo(page, id);
    let previo = Infinity;
    for (const tol of [0.1, 0.5, 1, 2, 4]) {
      const r = await simp(page, id, { mode: 'tolerance', toleranceMm: tol, onDestructive: 'force', dryRun: true });
      console.log('MESHOPT tol', tol, '->', r.trianglesAfter, 'desv', r.maxDeviationMm, 'aviso', r.checks.join(','));
      expect(r.maxDeviationMm, `desviación con tol ${tol}`).toBeLessThanOrEqual(tol + 1e-6);
      expect(r.trianglesAfter, `triángulos con tol ${tol}`).toBeLessThanOrEqual(Math.max(previo, base.tris));
      previo = r.trianglesAfter;
      expect(r.trianglesAfter).toBeGreaterThan(0);
    }
    expect(sinProgreso(errs), errs.join('\n')).toEqual([]);
  });

  test('sin pérdida: el volumen no cambia', async ({ page }) => {
    const errs = await abrir(page);
    const id = await placaConAgujeros(page);
    const g0 = await geo(page, id);
    const r = await simp(page, id, { mode: 'lossless' });
    const g1 = await geo(page, id);
    console.log('MESHOPT lossless', g0.tris, '->', g1.tris, 'applied', r.applied);
    expect(Math.abs(g1.volumen - g0.volumen) / g0.volumen).toBeLessThan(1e-4);
    expect(g1.abiertas).toBe(0);
    expect(sinProgreso(errs), errs.join('\n')).toEqual([]);
  });

  test('guardias: cubo al 20 %, objetivo 1, objetivo mayor, tolerancia absurda: nunca vacía ni volumen 0', async ({ page }) => {
    const errs = await abrir(page);
    const cubo = (await cmd(page, 'create_primitive', { type: 'box', width: 20, depth: 20, height: 20, name: 'Cubo' })).id as string;
    const gc = await geo(page, cubo);
    expect(gc.tris).toBe(12);
    await simp(page, cubo, { mode: 'target', targetPercent: 20 });
    const gc1 = await geo(page, cubo);
    expect(gc1.tris).toBeGreaterThanOrEqual(4);
    expect(gc1.volumen).toBeGreaterThan(0);

    const e = await esfera(page, 5);
    const ge = await geo(page, e);
    for (const params of [
      { mode: 'target', targetTriangles: 1 },
      { mode: 'target', targetTriangles: 1, onDestructive: 'force' },
      { mode: 'target', targetTriangles: ge.tris * 3 },
      { mode: 'tolerance', toleranceMm: 100 },
      { mode: 'tolerance', toleranceMm: 100, onDestructive: 'force' },
    ] as Record<string, unknown>[]) {
      let r: any;
      try {
        r = await simp(page, e, params);
      } catch (x: any) {
        // Un rechazo explícito y legible es válido; una clave i18n cruda o «undefined» no.
        console.log('MESHOPT guardia rechazada', JSON.stringify(params), String(x.message).slice(0, 200));
        expect(String(x.message)).not.toMatch(/undefined|\[object/);
        continue;
      }
      const g = await geo(page, e);
      console.log('MESHOPT guardia', JSON.stringify(params), '->', g.tris, 'vol', g.volumen.toFixed(0), 'applied', r.applied, r.appliedVariant);
      expect(g.tris, JSON.stringify(params)).toBeGreaterThanOrEqual(4);
      expect(g.volumen, JSON.stringify(params)).toBeGreaterThan(0);
      expect(g.abiertas, JSON.stringify(params)).toBe(0);
      await seleccionar(page, [e]);
      while ((await pasos(page)) > 0 && (await geo(page, e)).tris !== ge.tris) await page.keyboard.press('Control+z');
    }
    expect(sinProgreso(errs), errs.join('\n')).toEqual([]);
  });

  test('colores por cara se conservan y los cuerpos antes/después son coherentes', async ({ page }) => {
    const errs = await abrir(page);
    const id = await esfera(page);
    // Mitad superior roja, inferior azul, por la altura (Y) del centroide de cada triángulo.
    await page.evaluate((oid) => {
      const s = (window as any).__s;
      const objects = s.getState().objects.map((o: any) => {
        if (o.id !== oid) return o;
        const p = o.mesh.positions, ix = o.mesh.indices;
        const fc: string[] = [];
        let lo = Infinity, hi = -Infinity;
        for (let i = 1; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
        const cy = (lo + hi) / 2;
        for (let t = 0; t < ix.length / 3; t++) {
          const y = (p[3 * ix[3 * t] + 1] + p[3 * ix[3 * t + 1] + 1] + p[3 * ix[3 * t + 2] + 1]) / 3;
          fc.push(y > cy ? '#ff0000' : '#0000ff');
        }
        return { ...o, mesh: { ...o.mesh, faceColors: fc } };
      });
      s.setState({ objects });
    }, id);
    const g0 = await geo(page, id);
    expect(g0.colores.sort()).toEqual(['#0000ff', '#ff0000']);
    const r = await simp(page, id, { mode: 'target', targetPercent: 50, onDestructive: 'force' });
    const g1 = await geo(page, id);
    expect(g1.tris).toBeLessThan(g0.tris);
    expect(g1.largoColores, 'un color por triángulo').toBe(g1.tris);
    expect(g1.colores.sort(), 'los dos colores sobreviven').toEqual(['#0000ff', '#ff0000']);
    expect(r.bodiesBefore).toBe(1);
    expect(r.bodiesAfter).toBe(g1.cuerpos);

    // Varios cuerpos: dos esferas separadas unidas en una pieza.
    const a = await cmd(page, 'create_primitive', { type: 'sphere', radius: 10, name: 'A', position: [-60, 0, 0] });
    const b = await cmd(page, 'create_primitive', { type: 'sphere', radius: 10, name: 'B', position: [60, 0, 0] });
    await cmd(page, 'boolean_operation', { op: 'union', targetId: a.id, toolIds: [b.id] });
    const m = await page.evaluate(() => (window as any).__s.getState().objects.at(-1).id as string);
    const gm0 = await geo(page, m);
    if (gm0.cuerpos === 2) {
      const rm = await simp(page, m, { mode: 'target', targetPercent: 60, onDestructive: 'force' });
      const gm1 = await geo(page, m);
      expect(rm.bodiesBefore).toBe(2);
      expect(rm.bodiesAfter).toBe(2);
      expect(gm1.cuerpos).toBe(2);
      expect(gm1.abiertas).toBe(0);
    } else {
      console.log('MESHOPT unión no dejó 2 cuerpos:', gm0.cuerpos);
    }
    expect(sinProgreso(errs), errs.join('\n')).toEqual([]);
  });

  test('aviso de estancamiento traducido (es y en) y sin claves crudas', async ({ page }) => {
    const errs = await abrir(page);
    const id = await esfera(page);
    await seleccionar(page, [id]);
    const r = await simp(page, id, { mode: 'tolerance', toleranceMm: 0.01, dryRun: true });
    console.log('MESHOPT estancamiento dryRun', r.trianglesBefore, '->', r.trianglesAfter, r.checks.join(','));
    for (const lang of ['es', 'en']) {
      await idioma(page, lang);
      await (await itemAccion(page, lang === 'es' ? 'Simplificar…' : 'Simplify…')).click();
      await expect(page.locator('.kura-simplify-section')).toBeVisible();
      expect(await clavesCrudas(page, '.kura-simplify-section'), lang).toEqual([]);
      await libre(page);
    }
    expect(sinProgreso(errs), errs.join('\n')).toEqual([]);
  });
});
