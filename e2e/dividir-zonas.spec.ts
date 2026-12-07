/**
 * @file e2e/dividir-zonas.spec.ts
 * @description Recorrido principal de «Dividir por zonas» (lote 4, panel básico) con el módulo `kura.split-zones`
 * encendido por la configuración de Playwright: se importa un muñeco (STL propio generado por la prueba), Dividir ›
 * «Por zonas» › «Detectar» colorea la figura y lista las zonas; se marcan un brazo y el núcleo y «Unir»; «Cortar por
 * zonas» deja las piezas con el nombre de su zona; Ctrl+Z devuelve el original en un solo paso. A 1024 px el panel no
 * desborda. Detectar y cerrar el panel no cambian el color del objeto (la capa de colores del visor es una copia aparte; su
 * montaje solo con el panel abierto y sus etiquetas lo cubren las pruebas de componente). Con el objeto movido y girado antes
 * de «Detectar» la capa queda pintada; moverlo después olvida lo detectado. Con dos cuerpos sueltos (el muñeco y una base
 * aparte), «Detectar» deja la base entera con el aviso de cuerpos enteros y «Volver a dividir» la divide (consulta 18).
 * Evidencia en `.eval-tmp/dividir-zonas/`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import type { MeshData } from '../src/types/kura';
import { coarseMannequinMesh, concatMeshes, reliefBaseMesh } from '../src/engine/zones/__tests__/zoneFixtures';
import { itemAccion } from './acciones-helpers';
import { abrir, cmd } from './qa25a-helpers';
import { munecoStl } from './zonasMunecoStl';

const EV = 'G:/proyectos/kura3d/.eval-tmp/dividir-zonas';
const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());

test('por zonas: detectar, unir un brazo con el núcleo, cortar en 5 piezas con su zona y deshacer', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  const errs = await abrir(page);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'muneco.stl', mimeType: 'model/stl', buffer: await munecoStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  const original = await S(page, (s) => ({ id: s.objects[0].id as string, color: s.objects[0].color as string, past: s.past.length as number }));

  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  const panel = page.locator('.kura-split-panel');
  await panel.getByLabel('Cómo cortar').selectOption('zones');
  const editor = page.getByTestId('zones-editor');
  await expect(editor).toBeVisible();
  // Sin detectar, «Cortar por zonas» espera con su motivo visible.
  const cortar = page.getByRole('button', { name: 'Cortar por zonas' });
  await expect(cortar).toBeDisabled();
  await expect(editor).toContainText('Aún no hay zonas');

  await editor.getByRole('button', { name: 'Detectar' }).click();
  await expect(page.getByTestId('zones-summary')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('.kura-zones-row')).toHaveCount(6);
  // Cada zona con su casilla, color, nombre, tamaño y «Cabe»; cada frontera con su estado en texto.
  await expect(page.locator('.kura-zones-row').first()).toContainText('mm');
  await expect(page.getByTestId('zone-fit-z1')).toHaveText(/Cabe|No cabe/);
  expect(await page.getByTestId('zone-boundary').count()).toBe(5);
  await expect(page.getByTestId('zone-boundary').first()).toContainText(/Corte limpio|No es plana|Corte sucio|En ciclo/);
  // Detectar no cambia el color del objeto (la capa de colores del visor es una copia aparte).
  await expect.poll(() => S(page, (s) => ({ zonas: s.objects[0].color })), { timeout: 5_000 }).toEqual({ zonas: original.color });
  await page.screenshot({ path: `${EV}/01-detectado-1024.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Unir un brazo con el núcleo: el núcleo es la zona más grande (z1) y el brazo, un vecino suyo según las fronteras que
  // muestra el panel.
  const par = await page.evaluate(() => {
    const vecino = [...document.querySelectorAll('[data-testid="zone-boundary"]')]
      .map((li) => (li.getAttribute('data-zones') ?? '').split('|'))
      .find((zones) => zones.includes('z1'))!;
    return { nucleo: 'z1', brazo: vecino.find((id) => id !== 'z1')! };
  });
  const filas = page.locator('.kura-zones-row');
  const casilla = (id: string) => page.locator(`.kura-zones-row[data-zone-id="${id}"] input[type="checkbox"]`);
  const unir = async () => {
    await casilla(par.nucleo).check();
    await casilla(par.brazo).check();
    await editor.getByRole('button', { name: 'Unir', exact: true }).click();
    await expect(filas).toHaveCount(5, { timeout: 60_000 });
  };
  await unir();
  // «Deshacer edición» vuelve a las 6 zonas y se vuelve a unir.
  await editor.getByRole('button', { name: 'Deshacer edición' }).click();
  await expect(filas).toHaveCount(6, { timeout: 60_000 });
  await unir();
  await page.screenshot({ path: `${EV}/02-unido-1024.png` });
  // Tema oscuro: el editor sigue legible y sin desborde horizontal.
  await page.getByRole('button', { name: /tema (oscuro|claro)/i }).first().click();
  await expect(filas.first()).toBeVisible();
  await page.screenshot({ path: `${EV}/03-unido-oscuro-1024.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: /tema (oscuro|claro)/i }).first().click();

  // Cortar: el objeto se reemplaza por una pieza por zona, con el nombre de su zona.
  await expect(cortar).toBeEnabled({ timeout: 30_000 });
  await cortar.click();
  await expect.poll(() => S(page, (s) => s.objects.filter((o: any) => o.metadata?.split).length), { timeout: 240_000 }).toBe(5);
  const nombres = await S(page, (s) => s.objects.map((o: any) => o.name as string));
  expect(nombres).toHaveLength(5);
  for (const nombre of nombres) expect(nombre).toMatch(/ · /);
  expect(await S(page, (s) => s.past.length)).toBe(original.past + 1);
  // Ctrl+Z devuelve el original en un paso.
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
  await page.keyboard.press('Control+z');
  await expect.poll(() => S(page, (s) => s.objects.map((o: any) => o.id)), { timeout: 30_000 }).toEqual([original.id]);
  expect(await S(page, (s) => s.objects[0].color)).toBe(original.color);
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});

test('por zonas: volver a dividir un brazo y corte propio en una pierna desde el panel', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  const errs = await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'muneco.stl', mimeType: 'model/stl', buffer: await munecoStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  await page.locator('.kura-split-panel').getByLabel('Cómo cortar').selectOption('zones');
  const editor = page.getByTestId('zones-editor');
  await editor.getByRole('button', { name: 'Detectar' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 120_000 });

  // Un brazo (largo ~64 mm, delgado) y una pierna (~38 mm de alto), por el tamaño que muestra el panel (X × Y × Z).
  const ids = await page.evaluate(() => {
    const zonas = [...document.querySelectorAll('.kura-zones-row')].map((row) => {
      const [x, , z] = (row.querySelector('.kura-zones-size')?.textContent ?? '').match(/\d+(?:,\d+)?/g)!.slice(0, 3).map((n) => Number(n.replace(',', '.')));
      return { id: row.getAttribute('data-zone-id')!, x, z };
    }).filter((z) => z.x < 20);
    return { brazo: zonas.find((z) => z.z > 55)!.id, pierna: zonas.find((z) => z.z > 30 && z.z < 45)!.id };
  });
  const casilla = (id: string) => page.locator(`.kura-zones-row[data-zone-id="${id}"] input[type="checkbox"]`);

  // Volver a dividir el brazo: queda una zona más.
  await casilla(ids.brazo).check();
  await editor.getByRole('button', { name: 'Volver a dividir', exact: true }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(7, { timeout: 60_000 });
  // La frontera nueva (entre las dos mitades del brazo) cae en el codo: z 60, a ±3 mm.
  const codo = await page.locator(`[data-testid="zone-boundary"][data-zones^="${ids.brazo}."]`).evaluateAll((lis) =>
    lis.filter((li) => (li.getAttribute('data-zones') ?? '').split('|').every((z) => z.includes('.')))
      .map((li) => ({ z: Number(li.getAttribute('data-plane-offset')), nz: Number(li.getAttribute('data-plane-normal-z')) })));
  expect(codo).toHaveLength(1);
  expect(codo[0].nz).toBeGreaterThan(0.9);
  expect(Math.abs(codo[0].z - 60)).toBeLessThanOrEqual(3);
  await editor.getByRole('button', { name: 'Deshacer edición' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 60_000 });

  // Corte propio en la pierna a z = 20: queda una zona más y la frontera usa ese plano exacto.
  await casilla(ids.pierna).check();
  await editor.getByRole('button', { name: 'Corte propio', exact: true }).click();
  const form = page.getByTestId('zone-cut-own');
  await expect(form).toBeVisible();
  const posicion = form.getByRole('spinbutton', { name: 'Posición (mm)', exact: true });
  await posicion.fill('20');
  await posicion.press('Enter');
  await form.getByRole('button', { name: 'Aplicar corte' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(7, { timeout: 60_000 });
  // La frontera del corte propio es el plano pedido (z = 20), sin ajuste: así lo muestra el panel.
  const propio = page.locator('[data-testid="zone-boundary"][data-plane-source="cut"]');
  await expect(propio).toHaveCount(1);
  expect(Number(await propio.getAttribute('data-plane-normal-z'))).toBeCloseTo(1, 3);
  expect(Number(await propio.getAttribute('data-plane-offset'))).toBeCloseTo(20, 2);
  await expect(page.getByTestId('zone-boundary')).toHaveCount(6);
  await page.screenshot({ path: `${EV}/04-corte-propio-1024.png` });
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});

/** Malla de la capa de colores de zonas en la escena del visor (vía la raíz de react-three-fiber), o `null`. */
async function capaZonas(page: Page): Promise<{ triangulos: number; pintada: boolean } | null> {
  return page.evaluate(async () => {
    const w = window as any;
    if (!w.__r3fZonas) {
      const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /react-three_fiber/.test(n));
      for (const u of urls) {
        const m = await import(/* @vite-ignore */ u);
        if (m._roots) w.__r3fZonas = [...m._roots.values()][0].store;
      }
    }
    const capa = w.__r3fZonas?.getState().scene.getObjectByName('split-zones-layer');
    const mesh = capa?.children.find((c: any) => c.isMesh);
    if (!mesh) return null;
    const color = mesh.geometry.getAttribute('color');
    let pintada = false;
    for (let i = 0; i < color.array.length && !pintada; i += 1) pintada = color.array[i] > 0;
    return { triangulos: mesh.geometry.getAttribute('position').count / 3, pintada };
  });
}

test('por zonas: con el objeto movido y girado la figura se colorea; moverlo después olvida lo detectado', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  const errs = await abrir(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'muneco.stl', mimeType: 'model/stl', buffer: await munecoStl() });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  const id = await S(page, (s) => s.objects[0].id as string);
  // Fuera del origen y girado sobre la cama antes de detectar.
  await cmd(page, 'transform_object', { id, position: [37, -22, 0], rotation: [0, 0, 35] });

  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  await page.locator('.kura-split-panel').getByLabel('Cómo cortar').selectOption('zones');
  const editor = page.getByTestId('zones-editor');
  await editor.getByRole('button', { name: 'Detectar' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 120_000 });
  const triangulos = await S(page, (s) => s.objects[0].mesh.indices.length / 3);
  await expect.poll(() => capaZonas(page), { timeout: 10_000 }).toEqual({ triangulos, pintada: true });
  await page.screenshot({ path: `${EV}/05-movido-girado-pintado-1024.png` });

  // Moverlo después de detectar: lo detectado ya no es de esa figura, se olvida y el panel pide detectar de nuevo.
  await cmd(page, 'transform_object', { id, position: [10, 10, 0] });
  await expect(page.locator('.kura-zones-row')).toHaveCount(0);
  await expect(editor).toContainText('Aún no hay zonas');
  expect(await capaZonas(page)).toBeNull();
  await editor.getByRole('button', { name: 'Detectar' }).click();
  await expect(page.locator('.kura-zones-row')).toHaveCount(6, { timeout: 120_000 });
  await expect.poll(() => capaZonas(page), { timeout: 10_000 }).toEqual({ triangulos, pintada: true });
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});

/** STL binario de una malla en ejes internos (Y arriba), escrito en ejes del usuario (Z arriba). */
function stlOf({ positions, indices }: MeshData): Buffer {
  const triangles = indices.length / 3;
  const out = Buffer.alloc(84 + triangles * 50);
  out.writeUInt32LE(triangles, 80);
  const user = (i: number): number[] => [positions[i * 3], -positions[i * 3 + 2], positions[i * 3 + 1]];
  for (let t = 0; t < triangles; t += 1) {
    const [a, b, c] = [user(indices[t * 3]), user(indices[t * 3 + 1]), user(indices[t * 3 + 2])];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    let o = 84 + t * 50;
    for (const f of [n[0] / len, n[1] / len, n[2] / len, ...a, ...b, ...c]) {
      out.writeFloatLE(f, o);
      o += 4;
    }
  }
  return out;
}

test('por zonas con dos cuerpos sueltos: la base queda entera con aviso y «Volver a dividir» la divide', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  const errs = await abrir(page);
  const stl = stlOf(concatMeshes(await coarseMannequinMesh(), await reliefBaseMesh()));
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  (await chooser).setFiles({ name: 'muneco-con-base.stl', mimeType: 'model/stl', buffer: stl });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);

  await (await itemAccion(page, 'Dividir para imprimir…')).click();
  await page.locator('.kura-split-panel').getByLabel('Cómo cortar').selectOption('zones');
  const editor = page.getByTestId('zones-editor');
  await editor.getByRole('button', { name: 'Detectar' }).click();
  const filas = page.locator('.kura-zones-row');
  // El muñeco en sus 6 zonas y la base entera.
  await expect(filas).toHaveCount(7, { timeout: 120_000 });
  const aviso = editor.getByText(/1 cuerpo suelto quedó entero/);
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText('Volver a dividir');
  await page.screenshot({ path: `${EV}/cuerpos-01-base-entera-1024.png` });

  // La base es la única zona de 60 mm de ancho y menos de 25 mm de alto (tamaño X × Y × Z que muestra el panel).
  const base = await page.evaluate(() => [...document.querySelectorAll('.kura-zones-row')].map((row) => {
    const [x, , z] = (row.querySelector('.kura-zones-size')?.textContent ?? '').match(/\d+(?:,\d+)?/g)!.slice(0, 3).map((n) => Number(n.replace(',', '.')));
    return { id: row.getAttribute('data-zone-id')!, x, z };
  }).filter((r) => r.x > 55 && r.z < 25).map((r) => r.id));
  expect(base).toHaveLength(1);
  await page.locator(`.kura-zones-row[data-zone-id="${base[0]}"] input[type="checkbox"]`).check();
  await editor.getByRole('button', { name: 'Volver a dividir', exact: true }).click();
  await expect.poll(() => filas.count(), { timeout: 60_000 }).toBeGreaterThan(7);
  await expect(editor.getByText(/cuerpos? sueltos? (quedó|quedaron) enteros?/)).toHaveCount(0);
  await page.screenshot({ path: `${EV}/cuerpos-02-base-dividida-1024.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errs.filter((e) => !/favicon|WebGL|GPU|GL_/i.test(e))).toEqual([]);
});
