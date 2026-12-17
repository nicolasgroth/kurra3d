/**
 * @file e2e/volumen-real-pausas.spec.ts
 * @description Medición del criterio 6 de `docs/diseno/VOLUMEN_REAL_INSPECTOR.md`: con un modelo de unos 2 millones
 * de triángulos cuyas partes se cruzan, el volumen real no debe trabar la pantalla más de 50 ms. Arma un STL con dos
 * esferas de ~1 M triángulos cada una metidas una en otra (o, con `KURA_PAUSAS_MODELO`, dos copias desplazadas de ese
 * STL en un mismo archivo), lo importa y mide los dos únicos momentos en que este cálculo usa el hilo principal: la
 * copia de la malla y el envío al Worker (cronometrados directo, con el pedido envuelto por `setRealVolumeRunner`) y
 * la llegada del resultado (la tarea larga que la contiene, del `PerformanceObserver` de `longtask`), hasta que aparece
 * la línea del inspector. La importación y el primer dibujo no cuentan: no son de este cálculo (el informe trae todas
 * las tareas largas para verlo). Deja el detalle en `.eval-tmp/volumen-real/pausas.json`.
 * Pesada: no corre en `npm run test:e2e` salvo con `KURA_PAUSAS=1`. Ejecuta con el equipo tranquilo:
 * `KURA_PAUSAS=1 KURA_URL=http://127.0.0.1:5196 npx playwright test e2e/volumen-real-pausas.spec.ts --workers=1`.
 * Variables: `KURA_PAUSAS_SEG` (segmentos por esfera, 1000 ≈ 1 M triángulos), `KURA_PAUSAS_MODELO` (ruta de un STL).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { sphereTris, stl } from './esferas-stl-helpers';
import { abrir } from './ux4-helpers';

const OUT = 'G:/proyectos/kura3d/.eval-tmp/volumen-real';
const LIMITE_MS = 50;

/** Dos copias del STL binario dado, la segunda desplazada `dx` en X, en un mismo archivo (sin unir). */
function twoCopies(file: string, dx: number): Buffer {
  const src = readFileSync(file);
  const n = src.readUInt32LE(80);
  const out = Buffer.alloc(84 + 2 * 50 * n);
  out.writeUInt32LE(2 * n, 80);
  src.copy(out, 84, 84, 84 + 50 * n);
  src.copy(out, 84 + 50 * n, 84, 84 + 50 * n);
  for (let i = 0; i < n; i++) {
    const o = 84 + 50 * (n + i);
    for (let k = 0; k < 3; k++) out.writeFloatLE(out.readFloatLE(o + 12 + 12 * k) + dx, o + 12 + 12 * k);
  }
  return out;
}

/** Ancho en X de un STL binario (para desplazar la copia a media pieza). */
function widthX(file: string): number {
  const b = readFileSync(file);
  const n = b.readUInt32LE(80);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const x = b.readFloatLE(84 + 50 * i + 12 + 12 * k);
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return hi - lo;
}

test.skip(!process.env.KURA_PAUSAS, 'Medición pesada: solo con KURA_PAUSAS=1');

test('volumen real con ~2 M triángulos que se cruzan: ninguna pausa del hilo principal sobre 50 ms', async ({ page }) => {
  test.setTimeout(600_000);
  const modelo = process.env.KURA_PAUSAS_MODELO;
  const seg = Number(process.env.KURA_PAUSAS_SEG ?? 1000);
  const buffer = modelo
    ? twoCopies(modelo, widthX(modelo) / 2)
    : stl([...sphereTris(30, [0, 0, 30], seg, seg / 2), ...sphereTris(30, [22, 12, 38], seg, seg / 2)]);

  // Antes de cargar la app: las tareas largas con su hora.
  await page.addInitScript(() => {
    const w = window as unknown as { __pausas: { long: Array<{ start: number; dur: number }> } };
    w.__pausas = { long: [] };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__pausas.long.push({ start: e.startTime, dur: e.duration });
    }).observe({ type: 'longtask', buffered: true });
  });
  const errs = await abrir(page, 1440, 900);
  // El pedido al Worker, cronometrado: la parte síncrona (copia de la malla y envío) se mide directo, y la llegada
  // del resultado se ubica en el tiempo para atribuirle la tarea larga que la contiene.
  await page.evaluate(async () => {
    const req = await import('/src/store/realVolumeRequest.ts');
    const { getEngineClient } = await import('/src/core/operations/engineClient.ts');
    const { measureEngineContext } = await import('/src/core/operations/measureOperations.ts');
    const w = window as any;
    w.__pausas.pedidos = [];
    req.setRealVolumeRunner((mesh: { positions: Float32Array; indices: Uint32Array }) => {
      const t0 = performance.now();
      const job = getEngineClient().run(measureEngineContext(), 'realVolume', { mesh: { positions: mesh.positions, indices: mesh.indices } });
      const rec: Record<string, number> = { t0, envioMs: performance.now() - t0, triangulos: mesh.indices.length / 3 };
      w.__pausas.pedidos.push(rec);
      const promise = job.promise.then((r: unknown) => {
        rec.tRespuesta = performance.now();
        return r;
      });
      return { promise, cancel: () => false };
    });
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  // Playwright no acepta un búfer de más de 50 MB: el STL va por archivo (2 M triángulos son ~100 MB).
  mkdirSync(OUT, { recursive: true });
  const stlPath = `${OUT}/volumen-real-pausas.stl`;
  writeFileSync(stlPath, buffer);
  await (await chooser).setFiles(stlPath);
  const nota = page.locator('#kura-inspector-panel').getByTestId('real-volume-note');
  await expect(nota).toBeVisible({ timeout: 540_000 });
  await page.waitForTimeout(1500);

  const datos = await page.evaluate(() => (window as any).__pausas);
  const pedido = datos.pedidos[0];
  expect(pedido, 'no se pidió el volumen real al Worker').toBeTruthy();
  const contiene = (t: number) => (l: { start: number; dur: number }) => l.start <= t && t <= l.start + l.dur;
  const alResponder = pedido.tRespuesta === undefined ? [] : datos.long.filter(contiene(pedido.tRespuesta));
  const peor = Math.max(pedido.envioMs, ...alResponder.map((l: { dur: number }) => l.dur));
  const informe = {
    modelo: modelo ?? `dos esferas, ${seg} segmentos`,
    triangulos: buffer.readUInt32LE(80),
    limiteMs: LIMITE_MS,
    peorAtribuidaMs: Math.round(peor),
    copiaYEnvioMs: Math.round(pedido.envioMs * 10) / 10,
    tareaLargaAlResponder: alResponder,
    calculoWorkerMs: pedido.tRespuesta === undefined ? null : Math.round(pedido.tRespuesta - pedido.t0),
    pedidos: datos.pedidos.length,
    nota: await nota.textContent(),
    todasLasLargas: datos.long,
  };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/pausas.json`, JSON.stringify(informe, null, 2));
  console.info(JSON.stringify({ ...informe, todasLasLargas: datos.long.length }, null, 2));
  expect(peor, JSON.stringify({ envio: pedido.envioMs, alResponder })).toBeLessThanOrEqual(LIMITE_MS);
  expect(errs, errs.join('\n')).toEqual([]);
});
