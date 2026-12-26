/**
 * @file e2e/dividir-pintura.spec.ts
 * @description «Dividir conserva la pintura por cara» en la app (`docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`, criterios
 * 10 y 11): una esfera creada en la app se pinta con el pincel (rojo a la derecha, verde al frente), se divide por cama de
 * 40 × 40 × 40 mm y las piezas se ven pintadas en el visor (se cuentan los píxeles rojos y verdes de la vista, no el
 * estado interno). Deshacer vuelve a la esfera pintada; rehacer, a las piezas pintadas. Guardar el proyecto y reabrir el
 * archivo guardado conserva la pintura de las piezas (otra vez en los píxeles). Evidencia en `.eval-tmp/dividir-pintura/`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { abrir, cmd } from './qa25a-helpers';

const EV = 'G:/proyectos/kura3d/.eval-tmp/dividir-pintura/e2e';
const RED = '#ef4444';
const GREEN = '#22c55e';

/**
 * Fracción de rojo y de verde entre los píxeles del modelo en el visor (rojo, verde o celeste del color base), de una
 * captura decodificada en la página. Se compara la fracción y no la cuenta: el encuadre cambia tras dividir.
 */
async function colorPixels(page: Page, shot: string): Promise<{ red: number; green: number; model: number }> {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(600);
  await page.waitForTimeout(400);
  const png = await page.locator('canvas').first().screenshot({ path: `${EV}/${shot}.png` });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let red = 0, green = 0, base = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [r, gr, b] = [d[i], d[i + 1], d[i + 2]];
      if (r > 90 && r > 1.6 * gr && r > 1.6 * b) red++;
      else if (gr > 80 && gr > 1.4 * r && gr > 1.3 * b) green++;
      else if (b > 120 && b > 1.6 * r && gr > 1.2 * r) base++;
    }
    const model = red + green + base;
    return { red: red / model, green: green / model, model };
  }, png.toString('base64'));
}

const pieces = (page: Page) => page.evaluate(() => (window as any).__s.getState().objects.filter((o: any) => o.metadata?.split).length as number);

/** Colores por cara de cada pieza (para ubicar el fallo si los píxeles no alcanzan). */
const pieceColors = (page: Page) => page.evaluate(() => (window as any).__s.getState().objects
  .filter((o: any) => o.metadata?.split).map((o: any) => [...new Set<string>(o.mesh.faceColors ?? [o.color])].sort().join(',')));

test('dividir una esfera pintada por cama: las piezas se ven pintadas, deshacer, rehacer y reabrir el proyecto', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  // Sin selector de archivos: Guardar descarga el .kura (como en ux-escena-guardar)
  await page.addInitScript(() => {
    (window as any).showSaveFilePicker = undefined;
  });
  await abrir(page);
  const bola = await cmd(page, 'create_primitive', { type: 'sphere', radius: 30, name: 'Bola', position: [0, 0, 0], color: '#38bdf8' });

  // Pintar con el pincel: un trazo rojo a la derecha (+X) y uno verde al frente (−Y del usuario)
  const centro = await page.evaluate((id) => {
    const o = (window as any).__s.getState().objects.find((x: any) => x.id === id);
    const p = o.mesh.positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[i + a]); hi[a] = Math.max(hi[a], p[i + a]); }
    return [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
  }, bola.id);
  // Con el pincel de la app: el del comando `paint_object` mide siempre 5 mm. Coordenadas internas, Y arriba.
  await page.evaluate(({ id, strokes }) => {
    const s = (window as any).__s.getState();
    for (const [paintColor, point] of strokes) {
      s.setPaintSettings({ paintColor, paintRadiusMm: 22 });
      s.paintObjectSurface(id, point, null, 'brush');
    }
  }, { id: bola.id, strokes: [[RED, [centro[0] + 30, centro[1], centro[2]]], [GREEN, [centro[0], centro[1], centro[2] + 30]]] });
  const pintada = await page.evaluate((id) => [...new Set((window as any).__s.getState().objects.find((x: any) => x.id === id).mesh.faceColors ?? [])], bola.id);
  expect(pintada).toEqual(expect.arrayContaining([RED, GREEN]));
  await page.evaluate(() => (window as any).__s.getState().clearSelection());
  const antes = await colorPixels(page, 'antes');
  expect(antes.model).toBeGreaterThan(2000);
  expect(antes.red).toBeGreaterThan(0.05);
  expect(antes.green).toBeGreaterThan(0.02);

  // Dividir por cama de 40 mm
  await page.evaluate((id) => (window as any).__s.getState().setSelection([id]), bola.id);
  await page.getByRole('button', { name: 'Dividir para imprimir' }).first().click();
  for (const label of ['Ancho X (mm)', 'Fondo Y (mm)', 'Alto Z (mm)']) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill('40');
    await field.press('Enter');
  }
  const dividir = page.getByRole('button', { name: 'Dividir', exact: true });
  await expect(dividir).toBeEnabled({ timeout: 120_000 });
  await dividir.click();
  await expect.poll(() => pieces(page), { timeout: 180_000 }).toBeGreaterThan(1);
  const n = await pieces(page);
  await page.evaluate(() => (window as any).__s.getState().clearSelection());
  const despues = await colorPixels(page, 'piezas');
  const detalle = JSON.stringify(await pieceColors(page));
  // Las piezas armadas ocupan el mismo lugar: se ve casi la misma proporción de pintura (las tapas no se ven desde afuera)
  expect(despues.red, detalle).toBeGreaterThan(0.5 * antes.red);
  expect(despues.green, detalle).toBeGreaterThan(0.5 * antes.green);

  // Deshacer: la esfera pintada; rehacer: las piezas pintadas
  await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click();
  await expect.poll(() => pieces(page)).toBe(0);
  const deshecho = await colorPixels(page, 'deshacer');
  expect(deshecho.red).toBeGreaterThan(0.5 * antes.red);
  expect(deshecho.green).toBeGreaterThan(0.5 * antes.green);
  await page.getByRole('button', { name: 'Rehacer', exact: true }).first().click();
  await expect.poll(() => pieces(page)).toBe(n);
  const rehecho = await colorPixels(page, 'rehacer');
  expect(rehecho.red).toBeGreaterThan(0.5 * antes.red);
  expect(rehecho.green).toBeGreaterThan(0.5 * antes.green);

  // Guardar y reabrir el archivo guardado: las piezas siguen pintadas
  const descarga = page.waitForEvent('download');
  await page.evaluate(() => void (window as any).__s.getState().saveProject(true));
  const archivo = await descarga;
  await page.getByRole('button', { name: 'Ya lo guardé' }).click({ timeout: 5000 }).catch(() => undefined);
  const bytes = (await (await archivo.createReadStream())!.toArray()).map((c) => Array.from(c as Buffer)).flat();
  await page.evaluate(async (data) => {
    await (window as any).__s.getState().openProject(async () => ({ name: 'bola-pintada.kura', bytes: new Uint8Array(data) }));
  }, bytes);
  await expect.poll(() => pieces(page), { timeout: 60_000 }).toBe(n);
  await page.evaluate(() => (window as any).__s.getState().clearSelection());
  const reabierto = await colorPixels(page, 'reabierto');
  expect(reabierto.red, JSON.stringify(await pieceColors(page))).toBeGreaterThan(0.5 * antes.red);
  expect(reabierto.green).toBeGreaterThan(0.5 * antes.green);
});
