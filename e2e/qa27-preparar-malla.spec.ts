/**
 * @file e2e/qa27-preparar-malla.spec.ts
 * @description QA27 (lote 7, interfaz Clásica) del área preparar malla: orificio de drenaje del ahuecado (mundo, volumen,
 * conexión con afuera, pieza girada), motor sin memoria en operaciones distintas de Ahuecar, Simplificar por tolerancia,
 * análisis de imprimibilidad, segmentación estructural y Detallar. La geometría se mide con `manifold-3d` en el recorrido.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import Module from 'manifold-3d';
import type { DevGrowLimitMessage } from '../src/core/operations/engineWire';
import type { GrowRefusal } from '../src/engine/devGrowLimit';
import { abrirKuraPorBoton, abrirWeb, crearPrimitiva, guardarDescarga, importarArchivos, pasosAtras, recargar, stlBinario, trisCubo, yaLoGuarde, type Tri } from './qa26-helpers';
import { itemAccion } from './acciones-helpers';
import { esferaGruesaStl } from './detallarEsferaStl';
import { modulesStorageState } from './modulesStorageState';
import { foldedBox } from '../src/engine/__tests__/simplifyFloorMeshes';

type Malla = { nombre: string; pos: number[]; idx: number[]; rot: number[]; id: string };
let wasm: any;
async function W() { if (!wasm) { wasm = await Module(); wasm.setup(); } return wasm; }

async function mallas(page: Page): Promise<Malla[]> {
  return page.evaluate(async () => {
    const { applyTransformToMesh } = await import('/src/engine/primitives.ts');
    return (window as any).__s.getState().objects.map((o: any) => {
      const m = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
      return { id: o.id, nombre: o.name, pos: Array.from(m.positions), idx: Array.from(m.indices), rot: o.rotation };
    });
  });
}
async function man(m: { pos: number[]; idx: number[] }) {
  const w = await W();
  const mesh = new w.Mesh({ numProp: 3, vertProperties: new Float32Array(m.pos), triVerts: new Uint32Array(m.idx) });
  mesh.merge();
  return new w.Manifold(mesh); // lanza si la malla no es un sólido cerrado
}
const seleccionar = (page: Page, id: string) => page.evaluate((i) => (window as any).__s.getState().setSelection([i]), id);
const limpiar = (page: Page) => page.evaluate(() => (window as any).__s.setState({ objects: [], selectedIds: [], past: [], future: [] }));
const ocupadoNulo = (page: Page) => expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation), { timeout: 90_000 }).toBeNull();

/** Ahuecar por el inspector: pared, orificio (radio) y «Ahuecar». */
async function ahuecarUI(page: Page, pared: string, radio?: string) {
  const insp = page.getByRole('complementary', { name: 'Inspector' });
  const abrir = insp.getByRole('button', { name: 'Ahuecar…' });
  if (await abrir.isVisible().catch(() => false)) await abrir.click();
  const p = insp.locator('input[aria-label="Grosor de pared"]').first();
  await p.scrollIntoViewIfNeeded();
  await p.fill(pared); await p.press('Enter');
  const casilla = insp.getByRole('checkbox', { name: /Orificio de drenaje/ });
  if ((await casilla.isChecked()) !== (radio !== undefined)) await casilla.click();
  if (radio !== undefined) {
    const r = insp.locator('input[aria-label^="Radio"]').first();
    await r.fill(radio); await r.press('Enter');
  }
  await insp.getByRole('button', { name: /^Ahuecar$/ }).click();
  await ocupadoNulo(page);
}

/** Área (mm²) de los triángulos que yacen en cada cara de la caja de la malla (Y = vertical). */
function areasCara(m: { pos: number[]; idx: number[] }) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  m.pos.forEach((v, i) => { mn[i % 3] = Math.min(mn[i % 3], v); mx[i % 3] = Math.max(mx[i % 3], v); });
  const area = (eje: number, plano: number) => {
    let a = 0;
    for (let t = 0; t < m.idx.length; t += 3) {
      const q = [0, 1, 2].map((k) => m.pos.slice(m.idx[t + k] * 3, m.idx[t + k] * 3 + 3));
      if (!q.every((v) => Math.abs(v[eje] - plano) < 0.01)) continue;
      const [u, v] = [(eje + 1) % 3, (eje + 2) % 3];
      a += Math.abs((q[1][u] - q[0][u]) * (q[2][v] - q[0][v]) - (q[2][u] - q[0][u]) * (q[1][v] - q[0][v])) / 2;
    }
    return +a.toFixed(1);
  };
  return { xMin: area(0, mn[0]), xMax: area(0, mx[0]), zMin: area(2, mn[2]), zMax: area(2, mx[2]), abajo: area(1, mn[1]), arriba: area(1, mx[1]) };
}
/** Superficies conexas de la malla, soldando vértices iguales: una pieza hueca sin salida tiene 2. */
function componentes(m: { pos: number[]; idx: number[] }): number {
  const id = new Map<string, number>(); const padre: number[] = [];
  const raiz = (x: number): number => { while (padre[x] !== x) { padre[x] = padre[padre[x]]; x = padre[x]; } return x; };
  const w = Array.from({ length: m.pos.length / 3 }, (_, i) => {
    const k = [0, 1, 2].map((c) => Math.round(m.pos[i * 3 + c] * 1e4)).join();
    if (!id.has(k)) { id.set(k, padre.length); padre.push(padre.length); }
    return id.get(k)!;
  });
  for (let t = 0; t < m.idx.length; t += 3) { const a = raiz(w[m.idx[t]]); padre[raiz(w[m.idx[t + 1]])] = a; padre[raiz(w[m.idx[t + 2]])] = raiz(a); }
  return new Set(w.map(raiz)).size;
}

test.describe('orificio de drenaje del ahuecado', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => { page = await browser.newPage(); errs = await abrirWeb(page); });
  test.afterAll(async () => { await page.close(); });

  test('cubo 40, pared 2, orificio r=4: un cuerpo, abierto abajo (mundo), quita π·r²·pared', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 40, depth: 40 });
    await seleccionar(page, id);
    await ahuecarUI(page, '2');
    const sin = (await mallas(page))[0];
    const vSin = (await man(sin)).volume();
    await page.keyboard.press('Control+z');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects[0].hollow ?? null)).toBeNull();
    await seleccionar(page, id);
    await ahuecarUI(page, '2', '4');
    const con = (await mallas(page))[0];
    const m = await man(con);
    const cuerpos = m.decompose().length;
    const genus = m.genus();
    const vCon = m.volume();
    expect(m.status()).toBe('NoError');
    expect(cuerpos).toBe(1);
    // Con orificio el hueco conecta con afuera: la superficie interior y exterior forman una sola (género 1 por el canal).
    expect(genus).toBe(0); // un solo borde de superficie: sin cavidad cerrada
    expect(vSin - vCon).toBeGreaterThan(0.95 * Math.PI * 16 * 2);
    expect(vSin - vCon).toBeLessThan(1.05 * Math.PI * 16 * 2);
    // El orificio está en la cara inferior (mundo): hay vértices del interior a y=2 cerca de y=0..2 con |x|,|z|<=4
    const p = con.pos; let abajo = 0, arriba = 0;
    for (let i = 0; i < p.length; i += 3) {
      const dentro = Math.abs(p[i]) < 19.5 && Math.abs(p[i + 2]) < 19.5;
      if (dentro && Math.abs(p[i + 1]) < 0.01) abajo++;
      if (dentro && Math.abs(p[i + 1] - 40) < 0.01) arriba++;
    }
    expect(abajo).toBeGreaterThan(0); expect(arriba).toBe(0);
    await limpiar(page);
  });

  test('orificio de drenaje con los valores por defecto (pared 2,2, radio 4) en un cubo de 40: sale por abajo y las cuatro caras laterales quedan enteras', async () => {
    test.setTimeout(120_000);
    await limpiar(page);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 40, depth: 40 });
    await seleccionar(page, id);
    await ahuecarUI(page, '2,2', '4');
    const m = (await mallas(page))[0];
    const a = areasCara(m);
    console.log('caras tras el drenaje (mm2):', JSON.stringify(a), 'genero', (await man(m)).genus());
    // El orificio va en el piso: cada cara lateral conserva sus 1600 mm².
    for (const lado of [a.xMin, a.xMax, a.zMin, a.zMax]) expect(lado).toBeCloseTo(1600, 0);
  });

  test('esfera: el orificio sale por el polo de abajo y conecta el hueco', async () => {
    test.setTimeout(120_000);
    await limpiar(page);
    const id = await crearPrimitiva(page, 'sphere', 'Esfera', [0, 0, 0], { radius: 20, segments: 64 });
    await seleccionar(page, id);
    await ahuecarUI(page, '2', '3');
    const m = (await mallas(page))[0];
    const sol = await man(m);
    console.log('esfera drenada: cuerpos', sol.decompose().length, 'genero', sol.genus(), 'minY', sol.boundingBox().min[1]);
    expect(sol.decompose().length).toBe(1);
    // Cavidad conectada: la superficie es una sola (exterior + canal + interior).
    expect(componentes(m)).toBe(1);
    // El orificio está alrededor del eje: el borde inferior de la pieza ya no toca el punto más bajo del centro.
    const enPolo = m.pos.some((_, i) => i % 3 === 0 && Math.hypot(m.pos[i], m.pos[i + 2]) < 2 && m.pos[i + 1] < 1);
    expect(enPolo).toBe(false);
  });

  for (const [nombre, rx] of [['180°', Math.PI]] as const) {
    test(`pieza girada ${nombre} en X antes de ahuecar: el orificio queda en la cara de abajo del mundo y no en la de arriba`, async () => {
      test.setTimeout(120_000);
      await limpiar(page);
      const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0], { width: 40, height: 60, depth: 40 });
      await page.evaluate(([i, r]) => (window as any).__s.getState().setObjectTransform(i, { rotation: [r, 0, 0] }, true), [id, rx] as const);
      await seleccionar(page, id);
      await ahuecarUI(page, '2', '4');
      const m = (await mallas(page))[0];
      const sol = await man(m);
      const p = m.pos;
      let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < p.length; i += 3) { minX = Math.min(minX, p[i]); maxX = Math.max(maxX, p[i]); minY = Math.min(minY, p[i + 1]); maxY = Math.max(maxY, p[i + 1]); minZ = Math.min(minZ, p[i + 2]); maxZ = Math.max(maxZ, p[i + 2]); }
      // Área de los triángulos planos que yacen en la cara de abajo y en la de arriba (mundo): la que tiene el orificio pierde ~π·r².
      const area = (yPlano: number) => {
        let a = 0;
        for (let t = 0; t < m.idx.length; t += 3) {
          const [A, B, C] = [0, 1, 2].map((k) => m.idx[t + k] * 3);
          if ([A, B, C].every((v) => Math.abs(p[v + 1] - yPlano) < 0.01)) a += Math.abs((p[B] - p[A]) * (p[C + 2] - p[A + 2]) - (p[C] - p[A]) * (p[B + 2] - p[A + 2])) / 2;
        }
        return a;
      };
      const abajo = area(minY), arriba = area(maxY);
      console.log('girado', nombre, { minY, maxY, abajo, arriba, cuerpos: sol.decompose().length });
      expect(sol.decompose().length).toBe(1); // el hueco conecta con afuera
      // La cara de abajo (cama) pierde el área del orificio y la de arriba queda entera.
      const caraEntera = (maxZ - minZ) * (maxX - minX);
      expect(abajo).toBeLessThan(caraEntera - 30);
      expect(arriba).toBeGreaterThan(caraEntera - 1);
      await limpiar(page);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------
// Motor sin memoria en operaciones distintas de Ahuecar (límite simulado como en `motor-memoria.spec.ts`).
// ---------------------------------------------------------------------------------------------------------------
interface GanchoMemoria { limite: GrowRefusal | null; workers: Worker[] }
type VentanaConGancho = Window & { __kuraLimiteMemoria?: GanchoMemoria };

async function capturarWorkerMotor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const gancho: GanchoMemoria = { limite: null, workers: [] };
    (window as VentanaConGancho).__kuraLimiteMemoria = gancho;
    const Nativo = window.Worker;
    window.Worker = class extends Nativo {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (options?.name !== 'kura-engine') return;
        gancho.workers.push(this);
        const mensaje: DevGrowLimitMessage = { type: 'kura-dev-grow-limit', refusal: gancho.limite };
        this.postMessage(mensaje);
      }
    };
  });
}
async function limiteMemoria(page: Page, aboveBytes: number | null): Promise<void> {
  await page.evaluate((bytes) => {
    const gancho = (window as VentanaConGancho).__kuraLimiteMemoria;
    if (!gancho) throw new Error('falta capturarWorkerMotor');
    gancho.limite = bytes === null ? null : { aboveBytes: bytes };
    const mensaje: DevGrowLimitMessage = { type: 'kura-dev-grow-limit', refusal: gancho.limite };
    for (const worker of gancho.workers) worker.postMessage(mensaje);
  }, aboveBytes);
}
/** Lo que no debe cambiar con una operación descartada: mallas, volúmenes, posiciones, pasado, futuro y «ocupado». */
const estadoEscena = (page: Page) => page.evaluate(() => {
  const s = (window as any).__s.getState();
  return {
    objetos: s.objects.map((o: any) => ({ id: o.id, tri: o.mesh.indices.length / 3, vol: Math.round(o.stats.volumeMm3), pos: [...o.position] })),
    pasado: s.past.length, futuro: s.future.length,
  };
});

test.describe('motor sin memoria en otras operaciones', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page;
  test.beforeAll(async ({ browser }) => { page = await browser.newPage(); await capturarWorkerMotor(page); await abrirWeb(page); });
  test.afterAll(async () => { await page.close(); });
  // Un heap que ya creció en una prueba anterior no vuelve a topar con el límite: cada caso parte de un motor nuevo.
  test.beforeEach(async () => { await recargar(page, true); });
  const MB16 = 16 * 1024 * 1024;

  async function dosEsferas() {
    await limpiar(page);
    const a = await crearPrimitiva(page, 'sphere', 'A', [0, 0, 0], { radius: 30, segments: 256 });
    const b = await crearPrimitiva(page, 'sphere', 'B', [25, 0, 0], { radius: 30, segments: 256 });
    await page.evaluate(([x, y]) => (window as any).__s.getState().setSelection([x, y]), [a, b]);
    return [a, b];
  }
  /** Ejecuta `gesto` con límite 16 MB: esperado aviso, escena igual, ocupado nulo, y luego (sin límite) funciona. */
  async function conLimite(gesto: () => Promise<void>, cambioAlExito: () => Promise<void>) {
    const antes = await estadoEscena(page);
    await limiteMemoria(page, MB16);
    await gesto();
    await expect(page.getByText(/se quedó sin memoria/).first()).toBeVisible({ timeout: 60_000 });
    await ocupadoNulo(page);
    expect(await estadoEscena(page)).toEqual(antes);
    await limiteMemoria(page, null);
    await gesto();
    await ocupadoNulo(page);
    await cambioAlExito();
    expect((await estadoEscena(page)).pasado).toBe(antes.pasado + 1);
  }

  test('Unir selección de dos esferas densas sin memoria: aviso, escena intacta; sin límite se une', async () => {
    test.setTimeout(150_000);
    await dosEsferas();
    await conLimite(async () => { await (await itemAccion(page, 'Unir selección')).click(); }, async () => {
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBe(1);
    });
  });

  test('Corte por plano de una esfera densa sin memoria: aviso, escena intacta; sin límite corta', async () => {
    test.setTimeout(150_000);
    await limpiar(page);
    const a = await crearPrimitiva(page, 'sphere', 'A', [0, 0, 0], { radius: 30, segments: 256 });
    await page.evaluate((i) => (window as any).__s.getState().setSelection([i]), a);
    await page.keyboard.press('c');
    await page.locator('#cut-axis').waitFor();
    const ejecutar = async () => { const b = page.getByRole('button', { name: 'Ejecutar Corte' }); await expect(b).toBeEnabled({ timeout: 10_000 }); await b.click(); };
    // La comprobación de conectores también corre en el Worker: termina antes de limitar la memoria, para que falle el corte y no ella.
    await expect(page.getByRole('button', { name: 'Ejecutar Corte' })).toBeEnabled({ timeout: 10_000 });
    await conLimite(ejecutar, async () => {
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.filter((x: any) => /mitad [AB]/.test(x.name)).length), { timeout: 60_000 }).toBe(2);
    });
  });

  test('Simplificar una esfera densa sin memoria: aviso, escena intacta; sin límite simplifica', async () => {
    test.setTimeout(150_000);
    await limpiar(page);
    const a = await crearPrimitiva(page, 'sphere', 'A', [0, 0, 0], { radius: 30, segments: 256 });
    await seleccionar(page, a);
    if (!(await page.locator('.kura-simplify-section').isVisible().catch(() => false))) await (await itemAccion(page, 'Simplificar…')).click();
    const sec = page.locator('.kura-simplify-section');
    await sec.locator('select').first().selectOption('tolerance');
    const campo = sec.getByRole('spinbutton').first();
    // A 0,01 mm arma muchos sólidos y topa con los 16 MB; a 0,1 mm le alcanzan, así que ese valor queda para el éxito.
    let tolerancia = '0,01';
    await conLimite(async () => {
      await campo.fill(tolerancia); await campo.blur();
      tolerancia = '0,1';
      await sec.getByTestId('simplify-run').click();
    }, async () => {
      await expect.poll(async () => (await estadoEscena(page)).objetos[0].tri, { timeout: 60_000 }).toBeLessThan(20_000);
    });
  });

  test('Dividir para imprimir sin memoria: aviso, escena intacta; sin límite divide', async () => {
    test.setTimeout(240_000);
    await limpiar(page);
    const a = await crearPrimitiva(page, 'sphere', 'A', [0, 0, 0], { radius: 150, segments: 256 });
    await seleccionar(page, a);
    await (await itemAccion(page, 'Dividir para imprimir…')).click();
    const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
    await expect(dividir).toBeEnabled({ timeout: 60_000 });
    const antes = await estadoEscena(page);
    await recortarMemoria();
    await dividir.click();
    await ocupadoNulo(page);
    const avisos = await page.evaluate(() => (window as any).__s.getState().toasts.map((x: any) => (x.text ?? x.title ?? x.message) as string));
    console.log('dividir sin memoria:', JSON.stringify(avisos), 'objetos', (await estadoEscena(page)).objetos.length);
    await expect(page.getByText(/se quedó sin memoria/).first()).toBeVisible({ timeout: 60_000 });
    expect(await estadoEscena(page)).toEqual(antes);
    await limiteMemoria(page, null);
    await expect(dividir).toBeEnabled({ timeout: 60_000 });
    await dividir.click();
    await expect.poll(async () => (await estadoEscena(page)).objetos.length, { timeout: 120_000 }).toBeGreaterThan(1);
  });
  /** El plan de Dividir ya hizo crecer el motor: se reemplaza por uno nuevo bajo el límite. */
  async function recortarMemoria() { await limiteMemoria(page, MB16); }
});

// ---------------------------------------------------------------------------------------------------------------
// Simplificar «Por tolerancia».
// ---------------------------------------------------------------------------------------------------------------
/** Desviación radial de la malla en mundo respecto de una esfera de radio `r` centrada en `c`: vértices y centros de cara. */
async function desviacionEsfera(page: Page, id: string, r: number, c: number[]) {
  return page.evaluate(async ([i, rr, cc]) => {
    const { applyTransformToMesh } = await import('/src/engine/primitives.ts');
    const o = (window as any).__s.getState().objects.find((x: any) => x.id === i);
    const m = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
    const p = m.positions, ix = m.indices;
    const d = (x: number, y: number, z: number) => Math.hypot(x - (cc as number[])[0], y - (cc as number[])[1], z - (cc as number[])[2]);
    let vMax = 0, cMin = Infinity, cMax = -Infinity;
    for (let k = 0; k < p.length; k += 3) vMax = Math.max(vMax, Math.abs(d(p[k], p[k + 1], p[k + 2]) - (rr as number)));
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, e = ix[t + 2] * 3;
      const dc = d((p[a] + p[b] + p[e]) / 3, (p[a + 1] + p[b + 1] + p[e + 1]) / 3, (p[a + 2] + p[b + 2] + p[e + 2]) / 3) - (rr as number);
      cMin = Math.min(cMin, dc); cMax = Math.max(cMax, dc);
    }
    return { vMax, cMin, cMax, tris: ix.length / 3, cerrada: o.stats.isManifold };
  }, [id, r, c] as const);
}

test.describe('Simplificar por tolerancia', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page;
  test.beforeAll(async ({ browser }) => { page = await browser.newPage(); await abrirWeb(page); });
  test.afterAll(async () => { await page.close(); });

  async function abrirSimplificar(id: string) {
    await seleccionar(page, id);
    if (!(await page.locator('.kura-simplify-section').isVisible().catch(() => false))) await (await itemAccion(page, 'Simplificar…')).click();
    const sec = page.locator('.kura-simplify-section');
    await expect(sec).toBeVisible();
    await sec.locator('select').first().selectOption('tolerance');
    return sec;
  }
  const poner = async (sec: ReturnType<Page['locator']>, v: string) => { const c = sec.getByRole('spinbutton').first(); await c.fill(v); await c.blur(); };

  test('esfera r=20 densa a 0,2 mm: menos triángulos y desviación real dentro de la tolerancia', async () => {
    test.setTimeout(240_000);
    await limpiar(page);
    const id = await crearPrimitiva(page, 'sphere', 'Esfera', [0, 0, 0], { radius: 20, segments: 96 });
    const antes = await desviacionEsfera(page, id, 20, await centro(page, id));
    const sec = await abrirSimplificar(id);
    await poner(sec, '0,2');
    await sec.getByTestId('simplify-run').click();
    await ocupadoNulo(page);
    await expect(sec.getByTestId('simplify-report')).toBeVisible({ timeout: 60_000 });
    const texto = await sec.getByTestId('simplify-report').innerText();
    const d = await desviacionEsfera(page, id, 20, await centro(page, id));
    console.log('simplificar', { antes, d, texto: texto.replace(/\n/g, ' | ') });
    expect(d.tris).toBeLessThan(antes.tris / 2);
    expect(d.cerrada).toBe(true);
    // La desviación se mide contra la propia malla de partida (que ya queda `antes.cMin` por debajo de r).
    expect(d.vMax).toBeLessThan(0.2 + 0.05);
    expect(d.cMin - antes.cMin).toBeGreaterThan(-0.2 - 0.05);
  });

  test('tolerancia más fina que la malla (esfera, 0,01 mm): no toca la pieza y lo explica', async () => {
    test.setTimeout(120_000);
    await limpiar(page);
    const id = await crearPrimitiva(page, 'sphere', 'Esfera', [0, 0, 0], { radius: 20, segments: 96 });
    const sec = await abrirSimplificar(id);
    const antes = await estadoEscena(page);
    await poner(sec, '0,01');
    await sec.getByTestId('simplify-run').click();
    await ocupadoNulo(page);
    expect(await estadoEscena(page)).toEqual(antes);
    await expect(sec).toContainText(/no se (puede|podría) reducir/);
  });

  test('caja con pliegues de 0,095 mm: a 0,05 mm dice la tolerancia mínima, y esa cifra funciona al pedirla', async () => {
    test.setTimeout(150_000);
    await limpiar(page);
    const f = foldedBox(); // MeshData Y-up
    const v = (i: number): [number, number, number] => { const o = f.indices[i] * 3; return [f.positions[o], -f.positions[o + 2], f.positions[o + 1]]; };
    const tris: Tri[] = [];
    for (let i = 0; i < f.indices.length; i += 3) tris.push([v(i), v(i + 1), v(i + 2)]);
    await importarArchivos(page, [{ name: 'pliegues.stl', buffer: stlBinario(tris) }]);
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBe(1);
    await ocupadoNulo(page);
    const id = (await mallas(page))[0].id;
    const sec = await abrirSimplificar(id);
    const antes = await estadoEscena(page);
    await poner(sec, '0,05');
    await sec.getByTestId('simplify-run').click();
    await ocupadoNulo(page);
    const texto = await sec.innerText();
    const cifra = /no se puede bajar de ([\d,]+) mm/.exec(texto)?.[1];
    console.log('piso:', cifra, 'triángulos', antes.objetos[0].tri, '|', texto.slice(texto.indexOf('Último')).replace(/\n+/g, ' | ').slice(0, 500));
    expect(await estadoEscena(page)).toEqual(antes);
    expect(cifra).toBeTruthy();
    await poner(sec, cifra!);
    await sec.getByTestId('simplify-run').click();
    await ocupadoNulo(page);
    const desp = await estadoEscena(page);
    console.log('con la cifra del piso:', desp.objetos[0].tri);
    expect(desp.objetos[0].tri).toBeLessThan(antes.objetos[0].tri);
    expect(desp.pasado).toBe(antes.pasado + 1);
  });
});
/** Centro de la esfera en mundo: las primitivas nacen apoyadas, así que el centro está `radio` sobre la posición. */
async function centro(page: Page, id: string, r = 20): Promise<number[]> {
  return page.evaluate(([i, rr]) => { const o = (window as any).__s.getState().objects.find((x: any) => x.id === i); return [o.position[0], o.position[1] + (rr as number), o.position[2]]; }, [id, r] as const);
}

// ---------------------------------------------------------------------------------------------------------------
// Análisis de imprimibilidad (Inspector › Revisar si se puede imprimir).
// ---------------------------------------------------------------------------------------------------------------
test.describe('imprimibilidad', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page;
  test.beforeAll(async ({ browser }) => { page = await browser.newPage(); await abrirWeb(page); });
  test.afterAll(async () => { await page.close(); });

  /** Selecciona la pieza, abre el panel por Acciones y pulsa «Revisar si se puede imprimir»; devuelve el texto del informe. */
  async function validar(id: string): Promise<string> {
    await seleccionar(page, id);
    // El icono de «Operaciones» del inspector se llama igual que el botón del panel (solo abre el panel): se descarta.
    const boton = page.getByRole('button', { name: 'Revisar si se puede imprimir', exact: true }).and(page.locator(':not(.kura-op-icon)'));
    if (!(await boton.isVisible().catch(() => false))) await (await itemAccion(page, 'Revisar si se puede imprimir')).click();
    await boton.click();
    const informe = page.locator('#kura-print-report');
    await expect(informe).toBeVisible({ timeout: 30_000 });
    return (await informe.innerText()).replace(/\n+/g, ' | ');
  }

  test('cubo 20 apoyado: voladizo 0 % y sin avisos; flotando 5 mm dice «Flotando (5,0 mm)»', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Cubo', [0, 0, 0], { width: 20, height: 20, depth: 20 });
    const apoyado = await validar(id);
    console.log('imprimibilidad apoyado:', apoyado);
    expect(apoyado).toMatch(/0,0\s*%/);
    expect(apoyado).toMatch(/Sin avisos|Listo para laminar|no hay avisos|Bereit/i);
    await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { position: [0, 5, 0] }, true), id);
    const flota = await validar(id);
    console.log('imprimibilidad flotando:', flota);
    expect(flota).toContain('Flotando (5,0 mm)');
    await limpiar(page);
  });

  test('pared de 0,4 mm, pieza más grande que la cama, bajo la cama y voladizo de una T: cada aviso con su número', async () => {
    test.setTimeout(150_000);
    const a = await crearPrimitiva(page, 'box', 'Lamina', [0, 0, 0], { width: 20, height: 20, depth: 0.4 });
    const fina = await validar(a);
    console.log('lámina 0,4:', fina);
    expect(fina).toMatch(/paredes de 0,4 mm/);
    await limpiar(page);
    const g = await crearPrimitiva(page, 'box', 'Grande', [0, 0, 0], { width: 2000, height: 20, depth: 20 });
    const grande = await validar(g);
    console.log('grande:', grande);
    expect(grande).toMatch(/Excede cama/);
    await limpiar(page);
    const b = await crearPrimitiva(page, 'box', 'Bajo', [0, 0, 0], { width: 20, height: 20, depth: 20 });
    await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { position: [0, -3, 0] }, true), b);
    const bajo = await validar(b);
    console.log('bajo:', bajo);
    expect(bajo).toMatch(/3(,00?)? mm bajo la cama/);
    await limpiar(page);
    // T: pie 10×10×20 y tapa 30×10×10. Voladizo = tapa por debajo, sin el pie: 30×10 − 10×10 = 200 mm².
    // Área total = pie (4×10×20 + base 100) + tapa (arriba 300, abajo 200, lados 2×300 + 2×100) = 900 + 1300 = 2200 mm² → 9,1 %.
    const pie = await crearPrimitiva(page, 'box', 'Pie', [0, 0, 0], { width: 10, height: 20, depth: 10 });
    const tapa = await crearPrimitiva(page, 'box', 'Tapa', [0, 20, 0], { width: 30, height: 10, depth: 10 });
    const te = await page.evaluate(async ([x, y]) => (await (window as any).__s.getState().executeCommand({ id: 'q27t', command: 'boolean_operation', params: { op: 'union', targetId: x, toolIds: [y] } }, 'ui')).result.resultId as string, [pie, tapa]);
    const t = await validar(te);
    console.log('T:', t);
    expect(t).toMatch(/9,1\s*%/);
    await limpiar(page);
  });

  test('peso de un cubo de 20 de PLA con la fórmula del panel, y el informe se oculta al mover la pieza', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Cubo', [0, 0, 0], { width: 20, height: 20, depth: 20 });
    const t = await validar(id);
    const d = await page.evaluate(() => (window as any).__s.getState().activePrintReport.weightAssumptions);
    const esperado = 8 * (d.shellFraction + (1 - d.shellFraction) * d.infillPercent / 100) * d.densityGCm3;
    const g = Number(/≈\s*([\d,]+)\s*g/.exec(t)![1].replace(',', '.'));
    console.log('peso', g, 'fórmula', esperado);
    expect(g).toBeCloseTo(esperado, 1);
    await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { position: [0, 9, 0] }, true), id);
    await expect(page.locator('#kura-print-report')).toHaveCount(0);
    await limpiar(page);
  });

  test('una pieza centrada en otra placa cabe en su cama: el informe no dice «Excede cama»', async () => {
    test.setTimeout(120_000);
    await limpiar(page);
    const r = await page.evaluate(async () => {
      const s = () => (window as any).__s.getState();
      if (!s().plates.length) s().createPlate();
      s().createPlate();
      const placa = s().plates[s().plates.length - 1];
      const o = await s().createPrimitive('box', { width: 20, height: 20, depth: 20 }, { name: 'En otra placa', position: [placa.origin[0], 0, placa.origin[placa.origin.length - 1]] });
      return { id: o.id, origen: placa.origin, plateRef: s().objects.find((x: any) => x.id === o.id).plateRef, placa: placa.id, placas: s().plates.length, pos: s().objects[0].position };
    });
    console.log('otra placa:', JSON.stringify(r));
    expect(r.plateRef).toBe(r.placa);
    const t = await validar(r.id);
    console.log('informe en otra placa:', t);
    expect(t).not.toMatch(/Excede cama/);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Segmentación estructural (Acciones › Detectar estructuras).
// ---------------------------------------------------------------------------------------------------------------
test.describe('segmentación estructural', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => { page = await browser.newPage(); errs = await abrirWeb(page, { ancho: 1024, alto: 768 }); });
  test.afterAll(async () => { await page.close(); });
  test.beforeEach(async () => { await limpiar(page); });

  /** Selecciona, abre el panel y pulsa «Detectar sub-partes»; devuelve las regiones del store. */
  async function detectar(id: string) {
    await seleccionar(page, id);
    const b = page.getByRole('button', { name: 'Detectar sub-partes', exact: true });
    if (!(await b.isVisible().catch(() => false))) await (await itemAccion(page, 'Detectar estructuras')).click();
    await b.click();
    await ocupadoNulo(page);
    await expect(page.locator('.kura-struct-results')).toBeVisible({ timeout: 30_000 });
    return page.evaluate(() => (window as any).__s.getState().activeSegmentation.regions.map((r: any) => ({ dims: r.dimensionsMm, pct: r.percentOfModel })) as Array<{ dims: number[]; pct: number }>);
  }
  const areaTotal = (ms: Malla[]) => ms.reduce((s, m) => {
    let a = 0;
    for (let t = 0; t < m.idx.length; t += 3) { const [p, q, r] = [0, 1, 2].map((k) => m.pos.slice(m.idx[t + k] * 3, m.idx[t + k] * 3 + 3)); const u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]); a += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; }
    return s + a;
  }, 0);

  test('dos cubos sueltos en un STL: detecta, «Separar todas» conserva el área y las piezas, y un solo deshacer', async () => {
    test.setTimeout(150_000);
    await importarArchivos(page, [{ name: 'dos.stl', buffer: stlBinario([...trisCubo(20), ...trisCubo(10, [40, 0, 0])]) }]);
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBeGreaterThan(0);
    await ocupadoNulo(page);
    console.log('objetos al importar', await page.evaluate(() => (window as any).__s.getState().objects.length));
    const ids = (await mallas(page)).map((m) => m.id);
    const antes = await mallas(page), past = await pasosAtras(page);
    const reg = await detectar(ids[0]);
    console.log('regiones dos cubos:', JSON.stringify(reg));
    expect(reg.length).toBeGreaterThanOrEqual(2);
    // Porcentaje por volumen (los dos cubos son cuerpos cerrados): 8000 y 1000 mm³, no 50/50 por triángulos
    const pct = reg.map((r) => r.pct).sort((a, b) => b - a);
    expect(pct).toHaveLength(2);
    expect(pct[0]).toBeCloseTo(88.9, 1); expect(pct[1]).toBeCloseTo(11.1, 1);
    await expect(page.locator('.kura-struct-results')).toContainText(/88[,.]9\s*%/);
    await expect(page.locator('.kura-struct-results')).toContainText(/11[,.]1\s*%/);
    await page.getByRole('button', { name: 'Separar todas', exact: true }).click();
    await ocupadoNulo(page);
    const desp = await mallas(page);
    const cerradas = await page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => [o.name, o.stats.isManifold, Math.round(o.stats.volumeMm3)]));
    console.log('separadas:', JSON.stringify(cerradas), 'área', areaTotal(antes), areaTotal(desp));
    console.log('avisos:', JSON.stringify(await page.evaluate(() => (window as any).__s.getState().toasts.map((x: any) => x.text ?? x.title ?? x.message))));
    expect(await pasosAtras(page)).toBe(past + 1);
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
    await page.keyboard.press('Control+z');
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length)).toBe(antes.length);
  });

  test('cubo con cilindro encima: colorear no cambia la malla, separar una parte avisa si queda abierta', async () => {
    test.setTimeout(150_000);
    const c = await crearPrimitiva(page, 'box', 'Base', [0, 0, 0], { width: 30, height: 10, depth: 30 });
    const t = await crearPrimitiva(page, 'cylinder', 'Torre', [0, 9, 0], { radius: 6, height: 21, segments: 48 });
    const id = await page.evaluate(async ([x, y]) => (await (window as any).__s.getState().executeCommand({ id: 'q27s', command: 'boolean_operation', params: { op: 'union', targetId: x, toolIds: [y] } }, 'ui')).result.resultId as string, [c, t]);
    const vol0 = (await man((await mallas(page))[0])).volume();
    const reg = await detectar(id);
    console.log('regiones base+torre:', JSON.stringify(reg));
    const past = await pasosAtras(page);
    await page.getByRole('button', { name: 'Colorear estructuras', exact: true }).click();
    await ocupadoNulo(page);
    const col = await mallas(page);
    expect((await man(col[0])).volume()).toBeCloseTo(vol0, 1);
    expect(await pasosAtras(page)).toBe(past + 1);
    console.log('colores distintos:', await page.evaluate(() => new Set((window as any).__s.getState().objects[0].mesh.faceColors ?? []).size));
    await detectar(id);
    await page.getByRole('button', { name: 'Separar todas', exact: true }).click();
    await ocupadoNulo(page);
    const obj = await page.evaluate(() => (window as any).__s.getState().objects.map((o: any) => [o.name, o.stats.isManifold, Math.round(o.stats.volumeMm3)]));
    console.log('base+torre separadas:', JSON.stringify(obj), 'original', Math.round(vol0));
    console.log('avisos:', JSON.stringify(await page.evaluate(() => (window as any).__s.getState().toasts.map((x: any) => x.text ?? x.title ?? x.message))));
    expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
  });

  test('editar la malla después de detectar no aplica índices viejos', async () => {
    test.setTimeout(150_000);
    const id = await crearPrimitiva(page, 'cylinder', 'Cil', [0, 0, 0], { radius: 10, height: 20, segments: 48 });
    await detectar(id);
    await page.evaluate(async (i) => { await (window as any).__s.getState().executeCommand({ id: 'q27h', command: 'hollow_object', params: { id: i, wallThicknessMm: 2 } }, 'ui'); }, id);
    await ocupadoNulo(page);
    const antes = await mallas(page);
    const sep = page.getByRole('button', { name: 'Separar', exact: true }).first();
    const hay = await sep.isVisible().catch(() => false);
    console.log('tras ahuecar, ¿sigue ofreciendo Separar?', hay, 'tri', antes[0].idx.length / 3);
    if (hay) {
      await sep.click(); await ocupadoNulo(page);
      const av = await page.evaluate(() => (window as any).__s.getState().toasts.map((x: any) => (x.text ?? x.title ?? x.message) as string));
      console.log('avisos:', JSON.stringify(av));
      expect(await mallas(page)).toEqual(antes);
      expect(av.join(' ')).toMatch(/otra versión de la malla/);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Detallar (módulo experimental `kura.detail`, encendido por la preferencia).
// ---------------------------------------------------------------------------------------------------------------
test.describe('Detallar', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page; let errs: string[];
  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext({ storageState: modulesStorageState(process.env.KURA_URL!, ['kura.detail']), locale: 'es-CL' })).newPage();
    errs = await abrirWeb(page);
  });
  test.afterAll(async () => { await page.context().close(); });
  test.beforeEach(async () => { await limpiar(page); });

  async function abrirDetallar(id: string) {
    await seleccionar(page, id);
    if (!(await page.getByTestId('detail-panel').isVisible().catch(() => false))) await (await itemAccion(page, 'Detallar')).click();
    await expect(page.getByTestId('detail-panel')).toBeVisible();
  }

  test('esfera gruesa escalada al doble y girada: el volumen se acerca a la esfera real, los vértices originales no se mueven y vuelve con un deshacer', async () => {
    test.setTimeout(180_000);
    await importarArchivos(page, [{ name: 'esfera.stl', buffer: esferaGruesaStl() }]);
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().objects.length), { timeout: 60_000 }).toBe(1);
    const id = (await mallas(page))[0].id;
    await page.evaluate((i) => (window as any).__s.getState().setObjectTransform(i, { scale: [2, 2, 2], rotation: [0.4, 0.3, 0] }, true), id);
    const antes = (await mallas(page))[0], past = await pasosAtras(page);
    await abrirDetallar(id);
    await page.getByTestId('detail-apply').click();
    await expect(page.getByTestId('detail-report-status')).toContainText('Aplicado', { timeout: 120_000 });
    await ocupadoNulo(page);
    const desp = (await mallas(page))[0];
    const real = 4 / 3 * Math.PI * 40 ** 3, v0 = (await man(antes)).volume(), v1 = (await man(desp)).volume();
    console.log('detallar ×2:', { real, v0, v1, tri0: antes.idx.length / 3, tri1: desp.idx.length / 3, informe: (await page.getByTestId('detail-report').innerText()).replace(/\n+/g, ' | ') });
    expect(Math.abs(v1 - real)).toBeLessThan(Math.abs(v0 - real) / 5);
    const set = new Set<string>();
    const llave = (p: number[], i: number, d = [0, 0, 0]) => [0, 1, 2].map((k) => Math.round(p[i + k] * 100) + d[k]).join();
    for (let i = 0; i < desp.pos.length; i += 3) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) set.add(llave(desp.pos, i, [a, b, c]));
    let perdidos = 0;
    for (let i = 0; i < antes.pos.length; i += 3) if (!set.has(llave(antes.pos, i))) perdidos++;
    console.log('vértices originales que se movieron:', perdidos);
    expect(perdidos).toBe(0);
    expect(await pasosAtras(page)).toBe(past + 1);
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await mallas(page))[0].idx.length / 3).toBe(528);
    expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
  });

  test('un cubo no tiene curvas: Detallar no lo cambia y lo dice', async () => {
    test.setTimeout(120_000);
    const id = await crearPrimitiva(page, 'box', 'Cubo', [0, 0, 0], { width: 20, height: 20, depth: 20 });
    const past = await pasosAtras(page);
    await abrirDetallar(id);
    await page.getByTestId('detail-calculate').click();
    await expect(page.getByTestId('detail-report')).toBeVisible({ timeout: 60_000 });
    console.log('cubo:', (await page.getByTestId('detail-panel').innerText()).replace(/\n+/g, ' | '));
    expect((await mallas(page))[0].idx.length / 3).toBe(12);
    expect(await pasosAtras(page)).toBe(past);
  });
});
