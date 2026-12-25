/**
 * @file e2e/qa34-obj-eje.spec.ts
 * @description Recorrido del lote T: al exportar OBJ se elige el eje hacia arriba (Z o Y) también con el teclado, el
 * archivo descargado lo dice en su cabecera y trae la caja que corresponde, la elección se recuerda tras recargar, el
 * archivo con Y vuelve a Kurra en el mismo lugar, y un OBJ de otro programa avisa con qué eje se leyó y cómo enderezarlo.
 * Ejecuta con la app en el puerto 5189: `npx playwright test qa34-obj-eje --workers=1 --headed --trace=off`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Download, type Page } from '@playwright/test';
import { abrirWeb, crearPrimitiva, importarArchivos, leerObj, medidasEscena, nObjetos, recargar } from './qa26-helpers';

const EVID = 'G:/proyectos/kura3d/.eval-tmp/lote-t';
mkdirSync(EVID, { recursive: true });

const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Exportar modelo' });
const eje = (page: Page) => dialogo(page).getByRole('group', { name: 'Eje hacia arriba' });

async function abrirExportar(page: Page, formato: RegExp) {
  await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
  await dialogo(page).getByRole('radio', { name: formato }).check();
}

/** Pulsa Exportar y devuelve el texto del OBJ y el del MTL descargados. */
async function descargarObj(page: Page): Promise<{ obj: string; mtl: string }> {
  const bajados: Download[] = [];
  const alBajar = (d: Download) => bajados.push(d);
  page.on('download', alBajar);
  await dialogo(page).getByRole('button', { name: /^Exportar \S+\.obj$/ }).click();
  await expect.poll(() => bajados.length, { timeout: 30_000 }).toBe(2);
  page.off('download', alBajar);
  const texto = async (ext: string) => readFileSync((await bajados.find((d) => d.suggestedFilename().endsWith(ext))!.path())!, 'utf8');
  return { obj: await texto('.obj'), mtl: await texto('.mtl') };
}

const cabecera = (obj: string) => obj.split('\n')[0].trim();
const cerca = (a: number[], b: number[]) => a.forEach((v, i) => expect(Math.abs(v - b[i]), `${a} vs ${b}`).toBeLessThan(0.01));

test('exportar OBJ con Z y con Y: cabecera, caja, teclado, recuerdo y vuelta al mismo lugar', async ({ page }) => {
  const errs = await abrirWeb(page, { ancho: 1024, alto: 768 });
  await crearPrimitiva(page, 'cone', 'Cono', [12, 0, -25], { radius: 8, height: 30 });
  const [escena] = await medidasEscena(page);

  // Con otro formato la opción no está; con OBJ parte en Z.
  await abrirExportar(page, /^STL/);
  await expect(eje(page)).toHaveCount(0);
  await dialogo(page).getByRole('radio', { name: /^OBJ/ }).check();
  await expect(eje(page).getByRole('radio', { name: 'Z hacia arriba' })).toBeChecked();
  await page.screenshot({ path: `${EVID}/1-dialogo-1024.png` });
  const z = await descargarObj(page);
  expect(cabecera(z.obj)).toMatch(/Wavefront OBJ Export \(Units: mm, Z-up\)$/);
  const conZ = leerObj(z.obj).objetos[0];
  cerca(conZ.min, [escena.min[0], -escena.max[2], escena.min[1]]);
  cerca(conZ.max, [escena.max[0], -escena.min[2], escena.max[1]]);

  // Y con el teclado: flecha abajo desde Z.
  await abrirExportar(page, /^OBJ/);
  await eje(page).getByRole('radio', { name: 'Z hacia arriba' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(eje(page).getByRole('radio', { name: 'Y hacia arriba' })).toBeChecked();
  const y = await descargarObj(page);
  expect(cabecera(y.obj)).toMatch(/Wavefront OBJ Export \(Units: mm, Y-up\)$/);
  const conY = leerObj(y.obj).objetos[0];
  cerca(conY.min, escena.min);
  cerca(conY.max, escena.max);
  expect(conY.vol).toBeGreaterThan(0);
  expect(Math.abs(conY.vol - conZ.vol)).toBeLessThan(1);

  // Se recuerda en este equipo, también tras recargar.
  await recargar(page, true);
  await abrirExportar(page, /^OBJ/);
  await expect(eje(page).getByRole('radio', { name: 'Y hacia arriba' })).toBeChecked();
  await page.keyboard.press('Escape');

  // De vuelta en Kurra, en su posición original: el mismo lugar y tamaño, y sin aviso de eje.
  await page.evaluate(() => {
    const s = (window as any).__s;
    s.setState({ objects: [], selectedIds: [], toastHistory: [] });
    s.getState().setImportPlacementMode('original');
  });
  await importarArchivos(page, [{ name: 'cono.obj', buffer: Buffer.from(y.obj) }, { name: 'cono.mtl', buffer: Buffer.from(y.mtl) }]);
  await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(1);
  const [vuelta] = await medidasEscena(page);
  cerca(vuelta.min, escena.min);
  cerca(vuelta.max, escena.max);
  expect(Math.abs(vuelta.vol - escena.vol)).toBeLessThan(1);
  expect(await page.evaluate(() => (window as any).__s.getState().toastHistory.some((n: any) => n.text.includes('con Y hacia arriba')))).toBe(false);
  expect(errs, errs.join('\n')).toEqual([]);
});

test('un OBJ de otro programa avisa que se leyó con Y, y el mismo giro hecho a mano lo deja parado', async ({ page }) => {
  const errs = await abrirWeb(page, { ancho: 1024, alto: 768 });
  // Pirámide de 30 mm con la punta en +Z y sin decirlo.
  const piramide = ['v 0 0 0', 'v 10 0 0', 'v 10 20 0', 'v 0 20 0', 'v 5 10 30', 'f 1 4 3 2', 'f 1 2 5', 'f 2 3 5', 'f 3 4 5', 'f 4 1 5'].join('\n');
  await importarArchivos(page, [{ name: 'cad.obj', buffer: Buffer.from(piramide) }]);
  await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(1);
  await expect(page.getByText(/OBJ leído con Y hacia arriba\. ¿Quedó acostado\? Enderezar lo gira −90° en X y lo apoya en la cama/).first()).toBeVisible();
  // Entero a la vista: resumido se perdería la indicación.
  await expect(page.getByRole('button', { name: 'Ver detalle' })).toHaveCount(0);
  await page.screenshot({ path: `${EVID}/2-aviso-importar.png` });
  const [acostada] = await medidasEscena(page);
  expect(Math.round(acostada.max[1] - acostada.min[1])).toBe(20);

  await page.locator('canvas').first().hover();
  await page.keyboard.press('r');
  const campo = page.getByRole('spinbutton', { name: 'Rotación (°) X' }).first();
  await campo.fill('-90');
  await campo.press('Enter');
  await expect.poll(async () => {
    const [m] = await medidasEscena(page);
    return Math.round(m.max[1] - m.min[1]);
  }).toBe(30);
  // Girada a mano queda a medias bajo la cama, y «Apoyar en la cama» la deja sobre ella.
  await page.getByRole('button', { name: 'Apoyar en la cama' }).first().click();
  await expect.poll(async () => Math.abs((await medidasEscena(page))[0].min[1])).toBeLessThan(0.01);
  // Derecha y no de cabeza: exportada con Z, un solo vértice llega a la altura máxima.
  await abrirExportar(page, /^OBJ/);
  const { obj } = await descargarObj(page);
  const alturas = obj.split('\n').filter((l) => l.startsWith('v ')).map((l) => Number(l.split(' ')[3]));
  expect(alturas.filter((h) => h > Math.max(...alturas) - 0.01)).toHaveLength(1);
  await page.screenshot({ path: `${EVID}/3-enderezada.png` });
  expect(errs, errs.join('\n')).toEqual([]);
});
