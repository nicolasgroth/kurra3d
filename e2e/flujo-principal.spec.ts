/**
 * @file e2e/flujo-principal.spec.ts
 * @description Flujo principal de punta a punta, por la interfaz y como lo haría una persona (clic, teclado, diálogos de
 * archivo), sin archivos fuera del repositorio ni lectura del estado interno de la app: corre igual contra el servidor de
 * desarrollo y contra la compilación de producción (`dist`), y es el recorrido que GitHub corre en cada cambio.
 *
 * 1. Pieza hueca: una caja cerrada de 400 × 400 × 60 mm (más grande que la cama) con dos cavidades cerradas (una que
 *    los cortes atraviesan y otra entera dentro de una pieza; 18 % del sólido) → importar → dividir según la cama con
 *    tarugos → comprobar encaje → repartir en placas → exportar (un 3MF con todas las placas y un ZIP con un 3MF por
 *    placa) → guardar el `.kura` → recargar y reabrirlo → exportar otra vez. Los 3MF se leen con el lector mínimo de
 *    `flujo-principal-helpers.ts` (no con el importador de la app): piezas cerradas, que caben en la cama, apoyadas en
 *    Z = 0 y sin pisarse en cada placa, la cavidad entera conservada y la suma de volúmenes igual al volumen neto.
 *    Diferencia de volumen medida: ver `TOPE_VOLUMEN` (se anota el valor medido junto a él).
 * 2. Proyecto multicolor: un 3MF de cuatro piezas de colores, una más larga que la cama → importar → dividir la larga
 *    (sus partes heredan el color) → repartir → exportar → guardar → recargar y reabrir → exportar; el color de cada
 *    pieza se lee del 3MF exportado antes y después de reabrir.
 *
 * Al final, pruebas aparte marcadas `test.fail` con los defectos del producto que el recorrido encontró (encaje de las
 * piezas en diagonal, «cuerpos separados» al importar una pieza hueca, piezas flotando tras repartir un corte en Z).
 *
 * Los archivos exportados y un `resumen.json` con el tiempo de cada paso quedan en `FLUJO_PRINCIPAL_SALIDA` (por defecto
 * `.eval-tmp/flujo-principal/`). Cero errores de consola en todo el recorrido. Ejecuta con
 * `KURA_URL=http://127.0.0.1:5241/ npx playwright test e2e/flujo-principal.spec.ts --project chromium`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  cajaConCavidades, cajaMaciza, cajasSePisan, componentes, escribir3mf, leer3mf, leerZip, medir, type Caja, type PiezaLeida,
} from './flujo-principal-helpers';

const SALIDA = process.env.FLUJO_PRINCIPAL_SALIDA ?? join(process.cwd(), '.eval-tmp', 'flujo-principal');

/**
 * Tope de la diferencia relativa entre la suma de volúmenes de las piezas exportadas y el volumen neto original. El
 * criterio pide menos de 0,5 %; medido el 8-dic-2026: 0,0073 % (7 855 427 mm³ contra 7 856 000 mm³: lo que se llevan
 * las holguras de los tarugos). El tope se aprieta a 0,05 %, unas siete veces lo medido.
 */
const TOPE_VOLUMEN = 0.0005;

// ——— Recorrido por la interfaz ———

/** Cronómetro de pasos para el resumen. */
class Pasos {
  readonly ms: Record<string, number> = {};
  async medir<T>(nombre: string, fn: () => Promise<T>): Promise<T> {
    const t0 = Date.now();
    try {
      return await fn();
    } finally {
      this.ms[nombre] = Date.now() - t0;
    }
  }
}

/** Abre la app limpia (sin borrador) y vigila la consola. El navegador no ofrece «Guardar como» nativo: guarda descargando. */
async function abrirApp(page: Page): Promise<string[]> {
  const errores: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  page.on('pageerror', (e) => errores.push(e.message));
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(process.env.KURA_URL!);
  await esperarMotor(page);
  return errores;
}

async function esperarMotor(page: Page): Promise<void> {
  await expect(page.getByRole('contentinfo').getByText('Manifold WASM Listo')).toBeVisible({ timeout: 90_000 });
}

/** Conteo de objetos que muestra la barra de estado («N objs · …»). */
async function esperarObjetos(page: Page, n: number, timeout = 120_000): Promise<void> {
  await expect(page.getByRole('contentinfo').getByText(new RegExp(`^${n} objs\\b`))).toBeVisible({ timeout });
}

async function importar(page: Page, nombre: string, contenido: Buffer): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles({ name: nombre, mimeType: 'model/3mf', buffer: contenido });
}

/** Ejecuta un comando desde la paleta (Ctrl+K), como lo haría una persona. */
async function paleta(page: Page, buscar: string, opcion: RegExp): Promise<void> {
  await page.keyboard.press('Control+K');
  await page.getByRole('combobox', { name: 'Buscar comandos' }).fill(buscar);
  await page.getByRole('listbox', { name: 'Resultados' }).getByRole('option', { name: opcion }).first().click();
}

/** Panel «Dividir para imprimir» abierto sobre la selección: lee la cama, deja tarugos y divide. Devuelve la cama. */
async function dividir(page: Page, piezasEsperadas: number): Promise<[number, number, number]> {
  const panel = page.getByRole('dialog', { name: 'Dividir para imprimir' });
  await expect(panel).toBeVisible();
  const cama = (await Promise.all(['Ancho X (mm)', 'Fondo Y (mm)', 'Alto Z (mm)'].map((l) => panel.getByLabel(l, { exact: true }).inputValue())))
    .map(Number) as [number, number, number];
  await panel.getByLabel('Tipo de conector', { exact: true }).selectOption({ label: 'Tarugo cilíndrico' });
  const boton = panel.getByRole('button', { name: 'Dividir', exact: true });
  await expect(boton).toBeEnabled({ timeout: 60_000 });
  await expect(panel.getByTestId('split-piece-count')).toContainText(new RegExp(`^${piezasEsperadas}\\b`));
  await boton.click();
  return cama;
}

/** Repartir en placas desde la paleta, con todas las piezas; devuelve el resumen que muestra el panel. */
async function repartir(page: Page, piezas: number): Promise<string> {
  await paleta(page, 'Repartir en placas', /Repartir en placas…/);
  const panel = page.getByRole('dialog', { name: 'Repartir en placas' });
  await expect(panel).toBeVisible();
  await panel.getByTestId('arrange-scope-all').check();
  await expect(panel.getByTestId('arrange-preview')).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  const resumen = panel.getByTestId('arrange-summary');
  await expect(resumen).toContainText(`${piezas} piezas colocadas`);
  await expect(panel.getByTestId('arrange-unplaced')).toHaveCount(0);
  const texto = (await resumen.textContent()) ?? '';
  await panel.getByTestId('arrange-apply').click();
  await expect(panel).toHaveCount(0);
  return texto;
}

/** Exporta la escena completa en 3MF: un archivo con todas las placas o un ZIP con un 3MF por placa. */
async function exportar3mf(
  page: Page, modo: 'todas' | 'porPlaca', destino: string, variasPlacas = modo === 'porPlaca',
): Promise<{ bytes: Uint8Array; placasDialogo: number }> {
  await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
  const dlg = page.getByRole('dialog', { name: /Exportar/ });
  await expect(dlg).toBeVisible();
  await dlg.getByRole('radio', { name: /^3MF/ }).check();
  await dlg.getByRole('radio', { name: /Escena completa/ }).check();
  await expect(dlg.getByRole('radio', { name: /Escena completa/ })).toBeChecked();
  const leyenda = dlg.getByText(/^Piezas en \d+ placas$/);
  // Con dos placas o más (siempre en el ZIP por placa) la leyenda tiene que aparecer: se espera, no se lee al vuelo.
  if (variasPlacas) await expect(leyenda).toBeVisible();
  const placas = (await leyenda.count()) > 0 ? Number(/\d+/.exec(await textoDe(leyenda))?.[0]) : 0;
  // Con piezas en una sola placa el diálogo no ofrece elegir: es el 3MF de siempre.
  if (modo === 'porPlaca' || placas >= 2) {
    await dlg.getByRole('radio', { name: modo === 'todas' ? /Un 3MF con todas las placas/ : /Un archivo por placa/ }).check();
  }
  await expect(dlg.getByRole('button', { name: modo === 'todas' ? /\.3mf$/ : /\.zip$/ })).toBeVisible();
  await expect(dlg.getByRole('note')).toHaveCount(0); // ninguna pieza queda fuera por no tener placa
  const descarga = page.waitForEvent('download');
  await dlg.getByRole('button', { name: /^Exportar / }).click();
  await (await descarga).saveAs(destino);
  await expect(dlg).toHaveCount(0);
  return { bytes: new Uint8Array(readFileSync(destino)), placasDialogo: placas };
}

/** Guarda el proyecto desde el panel «Proyecto» (descarga el `.kura`). */
async function guardarProyecto(page: Page, destino: string): Promise<void> {
  await page.getByRole('button', { name: /^Proyecto/ }).first().click();
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Guardar proyecto', exact: true }).click();
  const d = await descarga;
  expect(d.suggestedFilename()).toMatch(/\.kura$/);
  await d.saveAs(destino);
  // Al guardar descargando, el navegador no confirma que el archivo quedó escrito: la persona lo confirma en el aviso.
  await page.getByRole('button', { name: 'Ya lo guardé', exact: true }).click();
  await expect(page.locator('#kura-inspector-panel')).not.toContainText('Cambios sin guardar');
}

/** Recarga la página, descarta el borrador local y abre el `.kura` guardado desde el panel «Proyecto». */
async function recargarYReabrir(page: Page, kura: string, objetos: number): Promise<void> {
  await page.reload({ timeout: 60_000 });
  await esperarMotor(page);
  const descartar = page.getByRole('button', { name: 'Descartar', exact: true });
  if (await descartar.first().isVisible().catch(() => false)) await descartar.first().click();
  await esperarObjetos(page, 0, 30_000);
  await page.getByRole('button', { name: /^Proyecto/ }).first().click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('panel-project-file').getByRole('button', { name: 'Abrir proyecto…', exact: true }).click();
  await (await chooser).setFiles(kura);
  await esperarObjetos(page, objetos);
}

// ——— Comprobaciones sobre los archivos ———

interface Resumen {
  nombre: string;
  color: string | null;
  placa: number | null;
  volumen: number;
  medidas: [number, number, number];
  min: [number, number, number];
}

const resumir = (p: PiezaLeida): Resumen => {
  const m = medir(p.malla);
  return {
    nombre: p.nombre, color: p.color, placa: p.placa, volumen: m.volumen,
    medidas: [0, 1, 2].map((k) => m.caja.max[k] - m.caja.min[k]) as [number, number, number],
    min: m.caja.min,
  };
};

/** Las piezas de un ZIP de 3MF por placa, con el nombre del archivo de su placa. */
function leerZipDePlacas(bytes: Uint8Array): Array<{ archivo: string; piezas: PiezaLeida[] }> {
  return Object.entries(leerZip(bytes))
    .filter(([n]) => /\.3mf$/i.test(n))
    .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }))
    .map(([archivo, b]) => ({ archivo, piezas: leer3mf(b) }));
}

/**
 * Cada placa del ZIP: piezas apoyadas en Z = 0, dentro de la cama y sin cajas que se pisen. El 3MF de una placa no declara
 * cama (no lleva la rejilla de placas del laminador): sus coordenadas son las de la cama de la app, con el origen al centro.
 */
function comprobarPlacas(placas: ReturnType<typeof leerZipDePlacas>, cama: [number, number, number]): void {
  const lecho: Caja = { min: [-cama[0] / 2, -cama[1] / 2, 0], max: [cama[0] / 2, cama[1] / 2, cama[2]] };
  for (const { archivo, piezas } of placas) {
    expect(piezas.length, `${archivo} sin piezas`).toBeGreaterThan(0);
    const cajas = piezas.map((p) => ({ nombre: p.nombre, ...medir(p.malla) }));
    for (const c of cajas) {
      expect(c.cerrada, `${archivo}: ${c.nombre} abierta`).toBe(true);
      expect(Math.abs(c.caja.min[2]), `${archivo}: ${c.nombre} no apoya en Z = 0 (${c.caja.min[2]})`).toBeLessThanOrEqual(0.01);
      for (let k = 0; k < 3; k++) {
        expect(c.caja.min[k], `${archivo}: ${c.nombre} sale de la cama (eje ${k})`).toBeGreaterThanOrEqual(lecho.min[k] - 0.01);
        expect(c.caja.max[k], `${archivo}: ${c.nombre} sale de la cama (eje ${k})`).toBeLessThanOrEqual(lecho.max[k] + 0.01);
      }
    }
    for (let i = 0; i < cajas.length; i++)
      for (let j = i + 1; j < cajas.length; j++)
        expect(cajasSePisan(cajas[i].caja, cajas[j].caja), `${archivo}: ${cajas[i].nombre} pisa a ${cajas[j].nombre}`).toBe(false);
  }
}

/**
 * Misma exportación pieza por pieza (nombre, volumen, medidas de la caja, placa y color, tolerancia relativa 1e-4; y la
 * posición de la caja, tolerancia 0,001 mm, para que un reparto perdido al reabrir no pase). Las piezas se emparejan
 * por nombre y, si se repite, por la esquina de su caja: una clave estable, no el orden del archivo.
 */
function compararExportaciones(antes: Resumen[], despues: Resumen[]): void {
  const orden = (r: Resumen[]) => [...r].sort((a, b) => a.nombre.localeCompare(b.nombre) || a.min[0] - b.min[0] || a.min[1] - b.min[1] || a.min[2] - b.min[2]);
  const [a, d] = [orden(antes), orden(despues)];
  expect(d.map((p) => p.nombre)).toEqual(a.map((p) => p.nombre));
  const cerca = (x: number, y: number) => Math.abs(x - y) <= 1e-4 * Math.max(Math.abs(x), Math.abs(y), 1);
  a.forEach((p, i) => {
    const q = d[i];
    expect(q.color, `${p.nombre}: color`).toBe(p.color);
    expect(Number.isInteger(p.placa), `${p.nombre}: placa ${p.placa}`).toBe(true);
    expect(q.placa, `${p.nombre}: placa`).toBe(p.placa);
    for (let k = 0; k < 3; k++) expect(Math.abs(q.min[k] - p.min[k]), `${p.nombre}: posición ${k} ${p.min[k]} → ${q.min[k]}`).toBeLessThanOrEqual(1e-3);
    expect(cerca(q.volumen, p.volumen), `${p.nombre}: volumen ${p.volumen} → ${q.volumen}`).toBe(true);
    for (let k = 0; k < 3; k++) expect(cerca(q.medidas[k], p.medidas[k]), `${p.nombre}: medida ${k} ${p.medidas[k]} → ${q.medidas[k]}`).toBe(true);
  });
}

function guardarResumen(carpeta: string, datos: Record<string, unknown>): void {
  writeFileSync(join(carpeta, 'resumen.json'), `${JSON.stringify(datos, null, 2)}\n`);
}

const textoDe = async (l: Locator) => ((await l.textContent()) ?? '').trim();

// ——— La pieza hueca ———

/**
 * Caja de 400 × 400 × 60 mm (más grande que la cama de 256 mm): la cavidad A (200 × 200 × 40, al centro) la atraviesan
 * los cortes; la B (60 × 60 × 40, en una esquina) queda entera dentro de una pieza. Las cavidades son el 18 % del sólido.
 */
const HUECA = {
  modelo: cajaConCavidades({ min: [0, 0, 0], max: [400, 400, 60] }, [{ min: [100, 100, 10], max: [300, 300, 50] }, { min: [20, 20, 10], max: [80, 80, 50] }]),
  volumenB: 60 * 60 * 40,
};

/** Importa la pieza hueca y la divide según la cama con tarugos (4 piezas). Devuelve la cama del panel. */
async function prepararHueca(page: Page, pasos = new Pasos()): Promise<[number, number, number]> {
  await pasos.medir('importar', async () => {
    await importar(page, 'pieza-hueca.3mf', escribir3mf([{ nombre: 'Hueca', malla: HUECA.modelo.malla }]));
    await esperarObjetos(page, 1);
  });
  return pasos.medir('dividir', async () => {
    await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
    const cama = await dividir(page, 4);
    await esperarObjetos(page, 4);
    return cama;
  });
}

/** «Comprobar encaje» desde la paleta sobre lo seleccionado; devuelve lo que muestra el informe. */
async function comprobarEncaje(page: Page) {
  await paleta(page, 'Comprobar encaje', /Comprobar encaje…/);
  const panel = page.locator('#kura-inspector-panel');
  await expect(panel.getByRole('heading', { name: 'Comprobar encaje' })).toBeVisible();
  await panel.getByRole('button', { name: 'Comprobar', exact: true }).click();
  await expect(panel.getByTestId('fit-check-result')).toBeVisible({ timeout: 120_000 });
  const pares = panel.getByRole('listbox', { name: /^Pares/ }).getByRole('option');
  return {
    pares: await textoDe(panel.getByTestId('fit-check-count-pairs')),
    choques: await textoDe(panel.getByTestId('fit-check-count-clashes')),
    justos: await textoDe(panel.getByTestId('fit-check-count-tight')),
    limpio: (await panel.getByTestId('fit-check-clean').count()) > 0 ? await textoDe(panel.getByTestId('fit-check-clean')) : null,
    detalle: (await pares.allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim()),
  };
}

// ——— Pruebas ———

test.use({ viewport: { width: 1440, height: 900 } });

test('lector mínimo: mide volumen, cascos y cierre de los modelos generados, y detecta una malla abierta o mal orientada', () => {
  const modelo = cajaConCavidades({ min: [0, 0, 0], max: [100, 100, 50] }, [{ min: [10, 10, 10], max: [40, 40, 40] }, { min: [60, 60, 10], max: [90, 90, 20] }]);
  const [leida] = leer3mf(escribir3mf([{ nombre: 'Prueba', malla: modelo.malla, color: '#12ab34' }]));
  expect(leida.nombre).toBe('Prueba');
  expect(leida.color).toBe('#12AB34');
  const m = medir(leida.malla);
  expect(m.cerrada).toBe(true);
  expect(m.volumen).toBeCloseTo(modelo.volumenNeto, 6);
  const cascos = componentes(leida.malla).sort((a, b) => a - b);
  [-27_000, -9_000, 500_000].forEach((v, i) => expect(cascos[i]).toBeCloseTo(v, 6));
  expect(cascos).toHaveLength(3);
  const abierta = { ...leida.malla, triangulos: leida.malla.triangulos.slice(1) };
  expect(medir(abierta).cerrada).toBe(false);
  const [a, b, c] = leida.malla.triangulos[0];
  const volteada = { ...leida.malla, triangulos: [[a, c, b] as [number, number, number], ...leida.malla.triangulos.slice(1)] };
  expect(medir(volteada).cerrada).toBe(false);
});

test('pieza hueca: importar, dividir con tarugos, comprobar encaje, repartir, exportar, guardar, reabrir y exportar igual', async ({ page }) => {
  test.setTimeout(300_000);
  const carpeta = join(SALIDA, 'pieza-hueca');
  mkdirSync(carpeta, { recursive: true });
  const pasos = new Pasos();
  const errores = await abrirApp(page);

  const { modelo, volumenB } = HUECA;
  expect(modelo.volumenCavidades / (400 * 400 * 60)).toBeGreaterThanOrEqual(0.15);
  const cama = await prepararHueca(page, pasos);
  // Las uniones llevan conector (el inspector las resume tras dividir).
  await expect(page.locator('#kura-inspector-panel')).toContainText(/\d+ uniones: \d+ firmes?/);
  expect(cama[0]).toBeLessThan(400);

  // Sin choques. Que el informe diga «Todo calza» lo exige la prueba aparte marcada `test.fail` (defecto de los pares
  // en diagonal), para que este recorrido siga hasta el final y pruebe el resto del flujo.
  const encaje = await pasos.medir('comprobar encaje', () => comprobarEncaje(page));
  expect(encaje.choques).toBe('0');
  await page.locator('#kura-inspector-panel').getByRole('button', { name: 'Volver', exact: true }).click();

  const reparto = await pasos.medir('repartir', () => repartir(page, 4));

  const antesTodas = await pasos.medir('exportar', () => exportar3mf(page, 'todas', join(carpeta, 'antes-todas-las-placas.3mf'), true));
  const antesZip = await exportar3mf(page, 'porPlaca', join(carpeta, 'antes-por-placa.zip'));
  expect(antesTodas.placasDialogo).toBeGreaterThanOrEqual(2);

  const kura = join(carpeta, 'pieza-hueca.kura');
  await pasos.medir('guardar', () => guardarProyecto(page, kura));
  await pasos.medir('reabrir', () => recargarYReabrir(page, kura, 4));

  const despuesTodas = await exportar3mf(page, 'todas', join(carpeta, 'despues-todas-las-placas.3mf'), true);
  const despuesZip = await exportar3mf(page, 'porPlaca', join(carpeta, 'despues-por-placa.zip'));

  // ——— Archivos ———
  const piezas = leer3mf(antesTodas.bytes);
  expect(piezas).toHaveLength(4);
  const medidas = piezas.map((p) => ({ p, m: medir(p.malla) }));
  for (const { p, m } of medidas) {
    expect(m.cerrada, `${p.nombre} abierta`).toBe(true);
    const lados = [0, 1, 2].map((k) => m.caja.max[k] - m.caja.min[k]);
    lados.forEach((l, k) => expect(l, `${p.nombre} no cabe en la cama (eje ${k})`).toBeLessThanOrEqual(cama[k] + 0.01));
  }
  const suma = medidas.reduce((s, x) => s + x.m.volumen, 0);
  const diferencia = Math.abs(suma - modelo.volumenNeto) / modelo.volumenNeto;
  console.log(`flujo-principal: volumen neto ${modelo.volumenNeto} mm³, suma de piezas ${suma.toFixed(1)} mm³, diferencia ${(diferencia * 100).toFixed(4)} %`);
  expect(diferencia).toBeLessThan(TOPE_VOLUMEN);
  // La cavidad B sigue entera (un casco interior cerrado de su volumen) en una sola pieza; ninguna otra pieza tiene cascos
  // interiores (la cavidad A quedó abierta por los cortes y su volumen ya cuenta en la suma).
  const interiores = medidas.map(({ p }) => componentes(p.malla).filter((v) => v < 0));
  expect(interiores.filter((c) => c.length > 0)).toHaveLength(1);
  const conB = interiores.find((c) => c.length > 0)!;
  expect(conB).toHaveLength(1);
  expect(Math.abs(-conB[0] - volumenB) / volumenB).toBeLessThan(1e-3);

  const placasAntes = leerZipDePlacas(antesZip.bytes);
  expect(placasAntes.length).toBeGreaterThanOrEqual(2);
  expect(placasAntes.length).toBe(antesTodas.placasDialogo);
  expect(placasAntes.reduce((s, p) => s + p.piezas.length, 0)).toBe(piezas.length);
  comprobarPlacas(placasAntes, cama);

  // Guardar y reabrir no pierde nada: las exportaciones de después coinciden con las de antes.
  compararExportaciones(piezas.map(resumir), leer3mf(despuesTodas.bytes).map(resumir));
  const placasDespues = leerZipDePlacas(despuesZip.bytes);
  expect(placasDespues.map((p) => p.archivo)).toEqual(placasAntes.map((p) => p.archivo));
  comprobarPlacas(placasDespues, cama);
  placasAntes.forEach((p, i) => compararExportaciones(p.piezas.map(resumir), placasDespues[i].piezas.map(resumir)));

  guardarResumen(carpeta, {
    prueba: 'pieza hueca', url: process.env.KURA_URL, fecha: new Date().toISOString(), tiemposMs: pasos.ms,
    cama, encaje, reparto, placas: placasAntes.length,
    volumen: { neto: modelo.volumenNeto, sumaPiezas: suma, diferenciaRelativa: diferencia },
    piezas: piezas.map(resumir).map(({ nombre, color, placa, volumen, medidas: m }) => ({ nombre, color, placa, volumen, medidas: m })),
  });
  expect(errores, errores.join('\n')).toEqual([]);
});

test('proyecto multicolor: los colores de cada pieza (y de las partes de la que se divide) sobreviven a exportar, guardar y reabrir', async ({ page }) => {
  test.setTimeout(300_000);
  const carpeta = join(SALIDA, 'multicolor');
  mkdirSync(carpeta, { recursive: true });
  const pasos = new Pasos();
  const errores = await abrirApp(page);

  const colores = { Roja: '#E53935', Verde: '#43A047', Azul: '#1E88E5', Barra: '#FDD835' } as const;
  const entrada = [
    { nombre: 'Roja', malla: cajaMaciza({ min: [0, 0, 0], max: [40, 40, 40] }), color: colores.Roja },
    { nombre: 'Verde', malla: cajaMaciza({ min: [60, 0, 0], max: [100, 40, 30] }), color: colores.Verde },
    { nombre: 'Azul', malla: cajaMaciza({ min: [120, 0, 0], max: [150, 50, 20] }), color: colores.Azul },
    // Más larga que la cama (256 mm): se divide en dos y sus partes deben seguir amarillas.
    { nombre: 'Barra', malla: cajaMaciza({ min: [0, 80, 0], max: [400, 120, 20] }), color: colores.Barra },
  ];

  await pasos.medir('importar', async () => {
    await importar(page, 'multicolor.3mf', escribir3mf(entrada));
    await esperarObjetos(page, 4);
  });

  await pasos.medir('dividir', async () => {
    await page.getByRole('complementary', { name: 'Escena' }).getByText('Barra', { exact: true }).click();
    await paleta(page, 'Dividir para imprimir', /Dividir para imprimir/);
    await dividir(page, 2);
    await esperarObjetos(page, 5);
  });

  const reparto = await pasos.medir('repartir', () => repartir(page, 5));
  const antes = await pasos.medir('exportar', () => exportar3mf(page, 'todas', join(carpeta, 'antes-todas-las-placas.3mf')));
  const kura = join(carpeta, 'multicolor.kura');
  await pasos.medir('guardar', () => guardarProyecto(page, kura));
  await pasos.medir('reabrir', () => recargarYReabrir(page, kura, 5));
  const despues = await exportar3mf(page, 'todas', join(carpeta, 'despues-todas-las-placas.3mf'));

  const piezasAntes = leer3mf(antes.bytes);
  expect(piezasAntes).toHaveLength(5);
  const esperado = (nombre: string) => {
    const base = Object.keys(colores).find((k) => nombre === k || nombre.endsWith(`· ${k}`) || nombre.startsWith(`${k} `));
    return base ? colores[base as keyof typeof colores] : undefined;
  };
  for (const p of piezasAntes) {
    expect(medir(p.malla).cerrada, `${p.nombre} abierta`).toBe(true);
    expect(esperado(p.nombre), `pieza sin origen reconocible: ${p.nombre}`).toBeDefined();
    expect(p.color, `${p.nombre}: color`).toBe(esperado(p.nombre));
  }
  expect(piezasAntes.filter((p) => p.color === colores.Barra)).toHaveLength(2);
  // Todas las piezas quedaron en una placa (el 3MF las declara en las placas del laminador).
  for (const p of piezasAntes) expect(Number.isInteger(p.placa), `${p.nombre}: sin placa (${p.placa})`).toBe(true);
  compararExportaciones(piezasAntes.map(resumir), leer3mf(despues.bytes).map(resumir));

  guardarResumen(carpeta, {
    prueba: 'proyecto multicolor', url: process.env.KURA_URL, fecha: new Date().toISOString(), tiemposMs: pasos.ms, reparto,
    placas: new Set(piezasAntes.map((p) => p.placa)).size,
    piezas: piezasAntes.map(resumir).map(({ nombre, color, placa, volumen }) => ({ nombre, color, placa, volumen })),
  });
  expect(errores, errores.join('\n')).toEqual([]);
});

// ——— Defectos del producto encontrados por el recorrido (marcados `test.fail` hasta que se arreglen) ———

test('defecto: «Comprobar encaje» sobre las piezas recién divididas informa que todo calza', async ({ page }) => {
  test.fail(true, 'Las piezas en diagonal de una rejilla 2 × 2 se tocan solo en la arista donde se cruzan los cortes; '
    + 'como no son pareja de unión (engine/fitCheck/cutJoint.ts exige que se nombren en sus uniones), salen como «Justo, holgura 0 mm» '
    + 'con la recomendación de separarlas, en vez de contarse como contacto del corte.');
  test.setTimeout(180_000);
  await abrirApp(page);
  await prepararHueca(page);
  const encaje = await comprobarEncaje(page);
  console.log(`flujo-principal (defecto encaje): ${JSON.stringify(encaje)}`);
  expect(encaje.choques).toBe('0');
  expect(encaje.justos, encaje.detalle.join(' | ')).toBe('0');
  expect(encaje.limpio).toContain('Todo calza');
});

test('defecto: importar un sólido con cavidades cerradas no avisa de «cuerpos separados» ni ofrece separarlos', async ({ page }) => {
  test.fail(true, 'La cuenta de cuerpos al importar (engine/io/meshBodies.ts, countMeshBodies) cuenta cascos: cada cavidad '
    + 'cerrada sale como un cuerpo suelto, el aviso dice «3 cuerpos separados en una sola pieza» y ofrece «Separar cuerpos».');
  test.setTimeout(120_000);
  await abrirApp(page);
  await importar(page, 'pieza-hueca.3mf', escribir3mf([{ nombre: 'Hueca', malla: HUECA.modelo.malla }]));
  await esperarObjetos(page, 1);
  // Precondición: la pieza llegó a la escena. Con `test.fail` un fallo aquí también cuenta como «esperado»: la importación
  // la cubre el recorrido de la pieza hueca, que sí fallaría.
  await expect(page.getByRole('complementary', { name: 'Escena' }).getByText('Hueca', { exact: true })).toBeVisible();
  // El aviso sale junto con la pieza: durante 5 s no debe aparecer la oferta de separar cuerpos.
  const oferta = page.getByRole('button', { name: 'Separar cuerpos' });
  const vista = await oferta.first().waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false);
  expect(vista, 'la importación ofrece «Separar cuerpos» para un sólido con cavidades').toBe(false);
});

test('defecto: «Repartir en placas» con las opciones por defecto apoya en Z = 0 las piezas de un corte en Z', async ({ page }) => {
  test.fail(true, 'Con «Mantener orientación» (opción por defecto), el reparto conserva la altura de cada pieza '
    + '(src/core/scene/plateArrange.ts) y solo la baja a la cama si se elige orientar: la mitad de arriba de un modelo más '
    + 'alto que la cama queda flotando en el 3MF exportado (medido: la pieza de arriba en Z = 200 a 400, encima de la de abajo, en la '
    + 'misma placa y la misma posición en planta). Lo encontró eval-funcional el 8-dic-2026.');
  test.setTimeout(180_000);
  const errores = await abrirApp(page);
  // Pilar de 100 × 100 × 400 mm: más alto que la cama (256 mm), se divide en dos piezas una sobre otra.
  await importar(page, 'pilar.3mf', escribir3mf([{ nombre: 'Pilar', malla: cajaMaciza({ min: [0, 0, 0], max: [100, 100, 400] }) }]));
  await esperarObjetos(page, 1);
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  await dividir(page, 2);
  await esperarObjetos(page, 2);
  await repartir(page, 2);
  const carpeta = join(SALIDA, 'defecto-z');
  mkdirSync(carpeta, { recursive: true });
  const { bytes } = await exportar3mf(page, 'todas', join(carpeta, 'pilar.3mf'));
  const piezas = leer3mf(bytes);
  expect(piezas).toHaveLength(2);
  expect(errores, errores.join('\n')).toEqual([]);
  for (const p of piezas) {
    const z = medir(p.malla).caja.min[2];
    expect(Math.abs(z), `${p.nombre} no apoya en Z = 0 (${z})`).toBeLessThanOrEqual(0.01);
  }
});
