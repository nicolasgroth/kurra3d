/**
 * @file e2e/qa29-motor-chico.spec.ts
 * @description Lote L (motor, chico) en navegador, a 1024×768: cortador desde PNG transparente, piezas nuevas en un
 * lugar libre, la resta dice a qué afecta, detectar sub-partes no repite el cálculo y el aviso de parámetros. Clics
 * reales en lo que se prueba; el store solo prepara y lee.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import { abrir as abrirBase, cajas, importarStl, solapes, stlCubes } from './ux-escena-helpers';
import { agregarForma } from './agregar-helpers';

test.use({ locale: 'es-CL', viewport: { width: 1024, height: 768 } });

const SHOTS = 'G:/proyectos/kura3d/.eval-tmp/lote-l';

async function abrir(page: Page): Promise<string[]> {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(`console.error: ${m.text()}`); });
  await abrirBase(page, { preguntarParametros: true });
  return errs;
}

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__s.getState())`) as Promise<T>;

const libre = (page: Page) => expect.poll(() => S(page, (s) => Boolean(s.busyOperation)), { timeout: 90_000 }).toBe(false);

/** Ids de las piezas que la app da por fuera de la vista (se publican con 2 piezas elegidas o un negativo). */
const fueraDeVista = (page: Page) => page.evaluate(async () => {
  const { useOffscreenPieces } = await import('/src/store/offscreenPieces.ts');
  return [...useOffscreenPieces.getState().ids];
});

/** Forma desde «Agregar»; Texto 3D pide el texto en su diálogo y se confirma con «Crear texto». */
async function crear(page: Page, forma: string): Promise<void> {
  const antes = await S(page, (s) => s.objects.length);
  await agregarForma(page, forma);
  if (forma === 'Texto 3D') await page.getByRole('dialog').getByRole('button', { name: 'Crear texto' }).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(antes + 1);
  await libre(page);
}

const confirmacion = (page: Page) => page.locator('dialog.kura-dialog-confirm, .kura-dialog-confirm').first();

/** Estrella de 5 puntas que llena la imagen, sobre fondo transparente o blanco. */
async function estrellaPng(page: Page, fondo: 'transparente' | 'blanco'): Promise<Buffer> {
  const b64 = await page.evaluate((f) => {
    const c = document.createElement('canvas');
    c.width = 140;
    c.height = 140;
    const x = c.getContext('2d')!;
    if (f === 'blanco') { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 140, 140); }
    x.fillStyle = '#000000';
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 72 : 30;
      const px = 70 + r * Math.cos(a);
      const py = 76 + r * Math.sin(a);
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.fill();
    return c.toDataURL('image/png').split(',')[1];
  }, fondo);
  return Buffer.from(b64, 'base64');
}

/** Ícono 140×140 de esquinas redondeadas (radio 30) que llega a los cuatro bordes, oscuro sobre transparente. */
async function iconoPng(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 140;
    c.height = 140;
    const x = c.getContext('2d')!;
    x.fillStyle = '#202020';
    x.beginPath();
    x.roundRect(0, 0, 140, 140, 30);
    x.fill();
    return c.toDataURL('image/png').split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}

async function cortadorDesde(page: Page, nombre: string, png: Buffer): Promise<number[]> {
  const antes = await S(page, (s) => s.objects.length);
  await agregarForma(page, /Imagen/);
  const dlg = page.getByRole('dialog');
  const chooser = page.waitForEvent('filechooser');
  await dlg.getByRole('button', { name: /Elegir imagen/ }).click();
  await (await chooser).setFiles({ name: `${nombre}.png`, mimeType: 'image/png', buffer: png });
  await dlg.locator('#img-shape-mode').selectOption('cylindrical');
  await dlg.locator('#img-shape-mode').selectOption('cutter');
  await expect(dlg.getByRole('checkbox', { name: /Modo Litofanía/ })).not.toBeChecked();
  await dlg.getByRole('button', { name: /Generar Malla 3D/ }).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(antes + 1);
  await libre(page);
  const caja = (await cajas(page)).at(-1)!;
  return [caja.max[0] - caja.min[0], caja.max[2] - caja.min[2], caja.max[1] - caja.min[1]];
}

test('1. cortador: la estrella transparente, tras pasar por Cilíndrica, mide lo mismo que la opaca', async ({ page }) => {
  test.setTimeout(180_000);
  const errs = await abrir(page);
  const transparente = await cortadorDesde(page, 'estrella-alfa', await estrellaPng(page, 'transparente'));
  await page.screenshot({ path: `${SHOTS}/01-cortador-transparente.png` });
  const opaca = await cortadorDesde(page, 'estrella-blanca', await estrellaPng(page, 'blanco'));
  console.log('CORTADOR', JSON.stringify({ transparente, opaca }));
  for (let i = 0; i < 3; i++) expect(Math.abs(transparente[i] - opaca[i])).toBeLessThanOrEqual(1);
  expect(Math.min(transparente[0], transparente[1])).toBeLessThan(90);
  expect(errs).toEqual([]);
});

test('1b. cortador: un ícono transparente que llega a los bordes da su figura', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page);
  const [ancho, fondo, alto] = await cortadorDesde(page, 'icono', await iconoPng(page));
  await page.screenshot({ path: `${SHOTS}/01b-cortador-icono.png` });
  expect(Math.abs(ancho - fondo)).toBeLessThanOrEqual(1);
  expect(ancho).toBeGreaterThan(20);
  expect(alto).toBeGreaterThan(1);
  await expect(page.getByText('No se detectó ninguna figura')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('2. piezas nuevas en lugar libre y a la vista; el molde queda a un lado, a 15 mm o más', async ({ page }) => {
  test.setTimeout(240_000);
  const errs = await abrir(page);
  const sinCruces = async () => {
    await libre(page);
    await page.waitForTimeout(900); // transición de cámara
    const todas = await cajas(page);
    expect(solapes(todas), solapes(todas).join(' | ')).toEqual([]);
    // La última creada queda a la vista (se eligen dos piezas para que la app publique las que no lo están).
    if (todas.length >= 2) {
      const ids = todas.map((c) => c.id);
      await page.evaluate((i) => (window as any).__s.setState({ selectedIds: i }), ids);
      await page.waitForTimeout(250);
      expect(await fueraDeVista(page)).not.toContain(ids.at(-1));
      await page.evaluate((i) => (window as any).__s.setState({ selectedIds: [i] }), ids.at(-1)!);
    }
  };
  for (const forma of ['Texto 3D', 'Cilindro', 'Esfera']) {
    await crear(page, forma);
    await sinCruces();
  }
  await importarStl(page, 'cubo.stl', stlCubes([[0, 0, 0]], 30));
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(4);
  await sinCruces();
  await page.screenshot({ path: `${SHOTS}/02-fila.png` });

  const previas = await cajas(page);
  await page.keyboard.press('Shift+M');
  const dlg = page.getByRole('dialog');
  await expect(dlg.locator('#mold-mode')).toHaveValue('direct_2part');
  await dlg.getByRole('button', { name: 'Generar molde' }).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 90_000 }).toBeGreaterThan(4);
  await libre(page);
  await page.waitForTimeout(900);
  const despues = await cajas(page);
  const mitades = despues.filter((c) => !previas.some((p) => p.id === c.id));
  expect(mitades.length).toBeGreaterThanOrEqual(2);
  expect(solapes(despues), solapes(despues).join(' | ')).toEqual([]);
  const separacion = (a: typeof mitades[number], b: typeof mitades[number]) =>
    Math.max(...[0, 2].map((k) => Math.max(a.min[k] - b.max[k], b.min[k] - a.max[k])));
  const huecos = mitades.flatMap((m) => previas.map((p) => separacion(m, p)));
  console.log('MOLDE separación mínima', Math.min(...huecos).toFixed(2));
  expect(Math.min(...huecos)).toBeGreaterThanOrEqual(14.99);
  await page.screenshot({ path: `${SHOTS}/02-molde.png` });
  expect(errs).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`3. la resta dice a qué afecta, avisa fuera de la vista y sin contacto (${scheme})`, async ({ page }) => {
    test.setTimeout(240_000);
    const errs = await abrir(page);
    await page.evaluate((c) => (window as any).__s.getState().setColorScheme(c), scheme);
    await crear(page, 'Texto 3D');
    await crear(page, 'Cilindro');
    await page.keyboard.press('h');
    await expect.poll(() => S(page, (s) => s.objects[1].role)).toBe('negative');
    await page.waitForTimeout(1200);

    const fab = page.locator('.kura-boolean-fab');
    await expect(fab).toHaveAccessibleName(/^Aplicar 1 resta/);
    await expect(fab).toHaveAccessibleDescription(/Restará Cilindro.* de Texto 3D.*\./);
    await expect(fab).not.toContainText('Fuera de la vista');
    expect(await fueraDeVista(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // El botón no tapa la barra de vista, la barra de herramientas ni el pie.
    const cruces = await page.evaluate(() => {
      const f = document.querySelector('.kura-boolean-fab')!.getBoundingClientRect();
      return ['.kura-hud-top-bar', '.kura-hud-bottom', '#kura-tool-rail', '.kura-sidebar-right', '.kura-sidebar-left'].filter((sel) => {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        return r && r.width > 0 && f.left < r.right - 1 && f.right > r.left + 1 && f.top < r.bottom - 1 && f.bottom > r.top + 1;
      });
    });
    expect(cruces).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/03-fab-${scheme}.png` });

    // Cámara corrida con el botón derecho: las piezas salen del encuadre.
    const lienzo = (await page.locator('canvas').first().boundingBox())!;
    for (let i = 0; i < 4; i++) {
      await page.mouse.move(lienzo.x + lienzo.width * 0.15, lienzo.y + lienzo.height * 0.6);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(lienzo.x + lienzo.width * 0.9, lienzo.y + lienzo.height * 0.6, { steps: 8 });
      await page.mouse.up({ button: 'right' });
    }
    await page.keyboard.press('Escape');
    await expect(fab).toContainText(/Fuera de la vista: .*Texto 3D/);
    await page.screenshot({ path: `${SHOTS}/03-fuera-${scheme}.png` });

    await page.evaluate(() => {
      const s = (window as any).__s.getState();
      const n = s.objects.find((o: any) => o.role === 'negative');
      s.setObjectTransform(n.id, { position: [n.position[0] + 150, n.position[1], n.position[2]] });
    });
    await expect(fab).toContainText(/Cilindro.* no toca ninguna pieza: no restará nada\./);
    await expect(fab).not.toContainText('Restará Cilindro');

    // Restar entre dos piezas elegidas: la frase va con el botón, en el inspector y en la barra del visor.
    await page.evaluate(() => {
      const s = (window as any).__s;
      const [a, b] = s.getState().objects;
      s.getState().setObjectTransform(b.id, { position: [a.position[0], a.position[1], a.position[2]] });
      s.getState().updateObjectMeta(b.id, { role: 'solid' });
      s.setState({ selectedIds: [a.id, b.id], selectionByUser: true });
    });
    const restar = page.getByRole('button', { name: 'Restar', exact: true });
    await expect(restar).toHaveAccessibleDescription(/Restar quitará Cilindro.* de Texto 3D.*\./);
    await page.getByTestId('subtract-scope').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/03-restar-inspector-${scheme}.png` });
    await page.evaluate(() => (window as any).__s.setState({ rightCollapsed: true }));
    const barra = page.locator('.kura-bool-bar');
    await expect(barra).toBeVisible();
    await expect(barra.getByRole('button', { name: 'Restar', exact: true })).toHaveAccessibleDescription(/Restar quitará/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/03-restar-barra-${scheme}.png` });
    expect(errs).toEqual([]);
  });
}

test('3b. un negativo en el hueco de un tubo: lo dice, no corta y conserva los parámetros; corrido a la pared, corta', async ({ page }) => {
  test.setTimeout(180_000);
  const errs = await abrir(page);
  await page.evaluate(async () => {
    const s = (window as any).__s.getState();
    await s.createPrimitive('tube', { outerRadius: 15, innerRadius: 10, height: 30 }, { position: [0, 0, 0], name: 'Tubo' });
    await s.createPrimitive('cylinder', { radius: 5.5, height: 40 }, { position: [0, 0, 0], name: 'Pasador', role: 'negative' });
    s.clearSelection();
  });
  await libre(page);
  const estado = () => S(page, (s) => ({ ids: s.objects.map((o: any) => o.id), pasos: s.past.length, volumen: s.objects[0].stats.volumeMm3 }));
  const fab = page.locator('.kura-boolean-fab');
  const antes = await estado();
  await expect(fab).toContainText('Pasador no toca ninguna pieza: no restará nada.');
  await expect(fab).not.toContainText('Restará');
  await page.screenshot({ path: `${SHOTS}/03b-tubo-sin-corte.png` });
  await fab.click();
  await expect(page.getByText('Las piezas no se tocan: la operación no cambiaría nada.').first()).toBeVisible();
  await expect(confirmacion(page)).toBeHidden();
  await expect(page.getByText('Resta completada')).toHaveCount(0);
  expect(await estado()).toEqual(antes);
  expect(await conParametros(page)).toBe(true);

  await page.evaluate(() => {
    const s = (window as any).__s.getState();
    s.setObjectTransform(s.objects[1].id, { position: [6, 0, 0] }, true);
  });
  await expect(fab).toContainText('Restará Pasador de Tubo.');
  await fab.click();
  await confirmacion(page).getByRole('button', { name: 'Aplicar restas igual', exact: true }).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  expect((await estado()).volumen).toBeLessThan(antes.volumen - 100);
  await page.screenshot({ path: `${SHOTS}/03b-tubo-cortado.png` });
  expect(errs).toEqual([]);
});

test('4. detectar sub-partes: el segundo clic no calcula; otra sensibilidad sí', async ({ page }) => {
  test.setTimeout(180_000);
  const errs = await abrir(page);
  await agregarForma(page, 'Cubo');
  await libre(page);
  await page.getByRole('button', { name: 'Detectar estructuras' }).first().click();
  const boton = page.getByRole('button', { name: 'Detectar sub-partes' });
  await expect(boton).toBeVisible();
  const yaDetectado = await page.locator('.kura-struct-results').count();
  if (!yaDetectado) await boton.click();
  await expect(page.locator('.kura-struct-results')).toBeVisible({ timeout: 60_000 });
  await libre(page);
  await page.evaluate(() => {
    const w = window as any;
    w.__tareas = [];
    w.__s.subscribe((s: any, prev: any) => { if (s.busyOperation && s.busyOperation !== prev.busyOperation) w.__tareas.push(s.busyOperation); });
  });
  await boton.click();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as any).__tareas)).toEqual([]);
  await page.getByRole('slider', { name: 'Sensibilidad' }).or(page.locator('.kura-struct-panel input[type=range]')).first().press('ArrowRight');
  await boton.click();
  await expect.poll(() => page.evaluate(() => (window as any).__tareas.length)).toBeGreaterThan(0);
  await page.screenshot({ path: `${SHOTS}/04-subpartes.png` });
  expect(errs).toEqual([]);
});

/** true si la pieza de ese índice se sigue editando por parámetros. */
const conParametros = (page: Page, i = 0) => page.evaluate(async (n) => {
  const { hasLiveParameters } = await import('/src/core/scene/parametersLost.ts');
  return hasLiveParameters((window as any).__s.getState().objects[n]);
}, i);

test('5. parámetros: aplicar restas dice todo en un solo cuadro; cancelar no cambia; deshacer los devuelve', async ({ page }) => {
  test.setTimeout(180_000);
  const errs = await abrir(page);
  await agregarForma(page, 'Cubo');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(1);
  await agregarForma(page, 'Cilindro');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  await libre(page);
  await page.keyboard.press('h');
  await expect.poll(() => S(page, (s) => s.objects[1].role)).toBe('negative');
  const fab = page.locator('.kura-boolean-fab');
  const cuadro = confirmacion(page);

  await fab.click();
  await expect(cuadro).toBeVisible();
  await expect(cuadro).toContainText(/Restará Cilindro.* de Cubo.*\. «Cubo.*» dejará de editarse/);
  await expect(cuadro.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await page.screenshot({ path: `${SHOTS}/05-resta-cuadro.png` });
  await cuadro.getByRole('button', { name: 'Cancelar' }).click();
  await expect(cuadro).toBeHidden();
  expect(await S(page, (s) => s.objects.length)).toBe(2);
  expect(await conParametros(page)).toBe(true);
  await expect(fab).toBeFocused();

  await fab.press('Enter');
  await cuadro.getByRole('button', { name: 'Aplicar restas igual', exact: true }).click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  expect(await conParametros(page)).toBe(false);
  await libre(page);
  await page.keyboard.press('Control+z');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  expect(await conParametros(page)).toBe(true);
  expect(errs).toEqual([]);
});

test('5b. parámetros: proyectar, ahuecar y cortar preguntan; el foco vuelve y «no volver a preguntar» vale', async ({ page }) => {
  test.setTimeout(240_000);
  const errs = await abrir(page);
  await agregarForma(page, 'Cubo');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(1);
  await libre(page);
  const cuadro = confirmacion(page);
  const cancelar = async (origen: ReturnType<Page['getByRole']>) => {
    await expect(cuadro).toBeVisible();
    await expect(cuadro.getByRole('button', { name: 'Cancelar' })).toBeFocused();
    await cuadro.getByRole('button', { name: 'Cancelar' }).click();
    await expect(cuadro).toBeHidden();
    await expect(origen).toBeFocused();
    expect(await conParametros(page)).toBe(true);
    expect(await S(page, (s) => s.objects.length)).toBe(1);
  };

  await page.getByRole('button', { name: 'Proyectar texto o SVG en la superficie' }).click();
  const proyectar = page.getByRole('button', { name: 'Proyectar', exact: true });
  await proyectar.click();
  await page.screenshot({ path: `${SHOTS}/05-proyectar.png` });
  await cancelar(proyectar);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Corte por plano + uniones' }).click();
  const tamano = page.getByRole('spinbutton', { name: 'Diámetro del conector Ø (mm)' })
    .or(page.getByRole('textbox', { name: 'Diámetro del conector Ø (mm)' })).first();
  // La recomendación llega después de abrir y prellena el tamaño: se escribe cuando ya está.
  await expect(page.locator('#cut-size-recommended')).toBeVisible({ timeout: 30_000 });
  await tamano.fill('4');
  await tamano.press('Tab');
  const ejecutar = page.getByRole('button', { name: 'Ejecutar Corte' });
  await ejecutar.click();
  await expect(cuadro).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/05-cortar.png` });
  await cancelar(ejecutar);
  await expect(tamano).toHaveValue('4');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Ahuecar…' }).click();
  const ahuecar = page.getByRole('button', { name: /^Ahuecar$/ });
  await ahuecar.click();
  await cancelar(ahuecar);
  await ahuecar.click();
  await cuadro.getByRole('button', { name: /igual y no volver a preguntar/ }).click();
  await expect.poll(() => conParametros(page), { timeout: 60_000 }).toBe(false);
  await libre(page);

  // La siguiente operación sobre otra pieza paramétrica ya no pregunta.
  await agregarForma(page, 'Cubo');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  await libre(page);
  await page.getByRole('button', { name: 'Proyectar texto o SVG en la superficie' }).click();
  await page.getByRole('button', { name: 'Proyectar', exact: true }).click();
  await expect.poll(() => conParametros(page, 1), { timeout: 60_000 }).toBe(false);
  await expect(cuadro).toBeHidden();
  expect(errs).toEqual([]);
});

test('Foco: la resta dice a qué afecta y el cuadro lleva la misma frase', async ({ page }) => {
  test.setTimeout(180_000);
  const errs = await abrir(page);
  await agregarForma(page, 'Cubo');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(1);
  await agregarForma(page, 'Cilindro');
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(2);
  await libre(page);
  await page.keyboard.press('h');
  await expect.poll(() => S(page, (s) => s.objects[1].role)).toBe('negative');
  await page.getByTestId('layout-switch').click();
  await expect(page.locator('.kura-app')).toHaveAttribute('data-foco', 'true');
  const fab = page.locator('.kura-boolean-fab');
  await expect(fab).toHaveAccessibleDescription(/Restará Cilindro.* de Cubo/);
  await page.screenshot({ path: `${SHOTS}/06-foco-fab.png` });
  await fab.click();
  await expect(confirmacion(page)).toContainText(/Restará Cilindro.* de Cubo.*dejará de editarse/);
  await page.screenshot({ path: `${SHOTS}/06-foco-cuadro.png` });
  await confirmacion(page).getByRole('button', { name: 'Cancelar' }).click();
  expect(errs).toEqual([]);
});
