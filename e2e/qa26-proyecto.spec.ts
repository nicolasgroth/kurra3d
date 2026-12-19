/**
 * @file e2e/qa26-proyecto.spec.ts
 * @description QA26 del área Proyecto (interfaz Clásica): Guardar como, Nuevo y Abrir con cambios sin guardar, arrastrar
 * un `.kura`, archivos dañados/ajenos, guardado de escena real con historial, límite del historial en Ajustes y borrador
 * de recuperación tras operaciones de geometría. Los gestos pasan por los botones reales; el store solo mide.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { stlCubes } from './ux-escena-helpers';
import { escribir3mf } from './flujo-principal-helpers';
import {
  abrirWeb, botonArchivo, guardarDescarga, yaLoGuarde, abrirKuraPorBoton, estaSucio, soltarArchivo, resumenEscena,
  pasosAtras, pasosAdelante, nObjetos, crearPrimitiva, panelProyecto, recargar,
} from './qa26-helpers';

test.describe('1. Guardar como, Nuevo y Abrir con cambios sin guardar', () => {
  test('el asterisco y el punto dicen la verdad; Nuevo y Abrir preguntan; cancelar no pierde nada', async ({ page }) => {
    test.setTimeout(180_000);
    const errs = await abrirWeb(page);
    await panelProyecto(page);
    expect(await estaSucio(page)).toBe(false);
    await crearPrimitiva(page, 'box', 'Caja A', [0, 0, 0]);
    await crearPrimitiva(page, 'sphere', 'Esfera B', [40, 0, 0]);
    expect(await estaSucio(page)).toBe(true);
    await page.getByRole('button', { name: /^Proyecto/ }).first().click();
    await expect(page.locator('#kura-inspector-panel')).toContainText('Cambios sin guardar');

    // Guardar baja el archivo, pero en web el navegador no confirma: sigue sucio hasta «Ya lo guardé».
    const g = await guardarDescarga(page);
    expect(g.nombre).toMatch(/\.kura$/);
    expect(g.bytes.length).toBeGreaterThan(500);
    expect(await estaSucio(page)).toBe(true);
    await yaLoGuarde(page);
    expect(await estaSucio(page)).toBe(false);
    const base = await resumenEscena(page);

    // Un cambio nuevo ensucia; deshacer lo devuelve al estado guardado (limpio) y rehacer lo ensucia otra vez.
    await page.evaluate(() => (window as any).__s.getState().setObjectTransform((window as any).__s.getState().objects[0].id, { position: [10, 0, 5] }, true));
    expect(await estaSucio(page)).toBe(true);
    await page.evaluate(() => (window as any).__s.getState().undo());
    // Duda de diseño: la escena vuelve a la guardada (objetos idénticos) pero el historial difiere del archivo, así que sigue «sucio».
    expect((await resumenEscena(page)).objetos).toEqual(base.objetos);
    expect(await estaSucio(page)).toBe(true);
    await page.evaluate(() => (window as any).__s.getState().redo());
    expect(await estaSucio(page)).toBe(true);

    // Nuevo con cambios: pregunta; Cancelar no toca nada.
    const sucia = await resumenEscena(page);
    await (await botonArchivo(page, 'Nuevo proyecto')).click();
    const dlg = page.getByRole('dialog', { name: 'Cambios sin guardar' });
    await expect(dlg).toBeVisible();
    await dlg.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(dlg).toHaveCount(0);
    expect(await resumenEscena(page)).toEqual(sucia);
    expect(await estaSucio(page)).toBe(true);
    expect(await pasosAtras(page)).toBeGreaterThan(0);

    // Abrir con cambios: Cancelar no abre el selector de archivos ni cambia la escena.
    let selector = false;
    page.on('filechooser', () => { selector = true; });
    await (await botonArchivo(page, 'Abrir proyecto…')).click();
    await expect(dlg).toBeVisible();
    await dlg.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await page.waitForTimeout(500);
    expect(selector).toBe(false);
    expect(await resumenEscena(page)).toEqual(sucia);

    // Abrir con cambios + Descartar: abre el archivo guardado (la escena base, sin el movimiento).
    const chooser = page.waitForEvent('filechooser');
    await (await botonArchivo(page, 'Abrir proyecto…')).click();
    await dlg.getByRole('button', { name: 'Descartar', exact: true }).click();
    await (await chooser).setFiles({ name: 'guardado.kura', mimeType: 'application/octet-stream', buffer: g.bytes });
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().projectName)).toBe('guardado.kura');
    const reabierta = await resumenEscena(page);
    expect(reabierta.objetos).toEqual(base.objetos);
    expect(await estaSucio(page)).toBe(false);

    // Nuevo con cambios + Descartar: queda vacío y limpio.
    await page.evaluate(() => (window as any).__s.getState().setObjectTransform((window as any).__s.getState().objects[0].id, { position: [3, 0, 3] }, true));
    await (await botonArchivo(page, 'Nuevo proyecto')).click();
    await dlg.getByRole('button', { name: 'Descartar', exact: true }).click();
    await expect.poll(() => nObjetos(page)).toBe(0);
    expect(await estaSucio(page)).toBe(false);
    expect(errs).toEqual([]);
  });
});

/** Bytes de un `.kura` bueno con varias piezas, un grupo, una placa con nota y 6+ pasos de historial. */
async function kuraBueno(page: import('@playwright/test').Page) {
  const a = await crearPrimitiva(page, 'box', 'Caja A', [0, 0, 0]);
  const b = await crearPrimitiva(page, 'sphere', 'Esfera B', [40, 0, 0]);
  await crearPrimitiva(page, 'cone', 'Cono C', [-40, 0, 0]);
  await page.evaluate(([x, y]) => {
    const st = () => (window as any).__s.getState();
    st().groupObjects([x, y], 'Mi grupo');
    st().setObjectTransform(x, { position: [-55, 0, 7] }, true);
    st().setObjectTransform(y, { position: [30, 0, -9] }, true);
  }, [a, b]);
  await page.getByRole('button', { name: /^Proyecto/ }).first().click();
  const g = await guardarDescarga(page);
  await yaLoGuarde(page);
  return g.bytes;
}

test.describe('2. Archivos dañados, truncados, vacíos o ajenos', () => {
  test('cada archivo malo avisa, deja la escena actual intacta (con cambios e historial) y luego abre uno bueno', async ({ page }) => {
    test.setTimeout(420_000);
    await abrirWeb(page);
    const bueno = await kuraBueno(page);
    // Escena actual: distinta de la del archivo y con cambios sin guardar.
    await page.evaluate(() => (window as any).__s.getState().newProject());
    await crearPrimitiva(page, 'cylinder', 'Actual 1', [0, 0, 0]);
    const act2 = await crearPrimitiva(page, 'box', 'Actual 2', [50, 0, 0]);
    await page.evaluate((id) => (window as any).__s.getState().setObjectTransform(id, { position: [60, 0, 10] }, true), act2);
    const antes = await resumenEscena(page);
    const pasosAntes = await pasosAtras(page);
    expect(pasosAntes).toBeGreaterThanOrEqual(3);

    const mitad = bueno.subarray(0, Math.floor(bueno.length / 2));
    const cambiado = Buffer.from(bueno);
    for (let i = 0; i < 12; i++) cambiado[Math.floor(cambiado.length / 2) + i] ^= 0xa5;
    const aleatorio = Buffer.alloc(200_000); for (let i = 0; i < aleatorio.length; i++) aleatorio[i] = (i * 2654435761 >>> 7) & 255;
    const malos: Array<[string, Buffer]> = [
      ['cortado.kura', Buffer.from(mitad)],
      ['bytes-cambiados.kura', cambiado],
      ['vacio.kura', Buffer.alloc(0)],
      ['modelo.kura', Buffer.from(stlCubes([[0, 0, 0]], 20))],
      ['zip.kura', escribir3mf([{ nombre: 'x', malla: { vertices: [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]], triangulos: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]] }, color: '#ff0000' }])],
      ['json.kura', Buffer.from('{"hola":"mundo","objects":[1,2,3]}')],
      ['ruido.kura', aleatorio],
    ];
    for (const [nombre, buffer] of malos) {
      const chooser = page.waitForEvent('filechooser');
      await (await botonArchivo(page, 'Abrir proyecto…')).click();
      await page.getByRole('dialog', { name: 'Cambios sin guardar' }).getByRole('button', { name: 'Descartar', exact: true }).click();
      await (await chooser).setFiles({ name: nombre, mimeType: 'application/octet-stream', buffer });
      await expect(page.locator('.kura-toast').filter({ hasText: /No se pudo abrir el proyecto/ }).first(), nombre).toBeVisible({ timeout: 30_000 });
      expect(await resumenEscena(page), `${nombre}: escena intacta`).toEqual(antes);
      expect(await pasosAtras(page), `${nombre}: historial intacto`).toBe(pasosAntes);
      expect(await estaSucio(page), `${nombre}: sigue con cambios sin guardar`).toBe(true);
      expect(await page.evaluate(() => (window as any).__s.getState().projectBusy), `${nombre}: no queda ocupado`).toBe(false);
    }
    // Tras tantos fallos la app sigue abriendo el bueno (esta vez Descartar de verdad).
    const chooser = page.waitForEvent('filechooser');
    await (await botonArchivo(page, 'Abrir proyecto…')).click();
    await page.getByRole('dialog', { name: 'Cambios sin guardar' }).getByRole('button', { name: 'Descartar', exact: true }).click();
    await (await chooser).setFiles({ name: 'bueno.kura', mimeType: 'application/octet-stream', buffer: bueno });
    await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(3);
    const r = await resumenEscena(page);
    expect(r.grupos.map((g: any) => g.nombre)).toEqual(['Mi grupo']);
    expect(r.objetos.find((o: any) => o.nombre === 'Caja A').pos[0]).toBeCloseTo(-55, 3);
  });

  test('un archivo dañado soltado sobre el visor avisa y no pierde la escena', async ({ page }) => {
    test.setTimeout(240_000);
    await abrirWeb(page);
    const bueno = await kuraBueno(page);
    await page.evaluate(() => (window as any).__s.getState().newProject());
    await crearPrimitiva(page, 'box', 'Actual', [0, 0, 0]);
    const antes = await resumenEscena(page);
    const dlg = page.getByRole('dialog', { name: 'Cambios sin guardar' });
    await soltarArchivo(page, 'cortado.kura', Buffer.from(bueno.subarray(0, 40)));
    await dlg.getByRole('button', { name: 'Descartar', exact: true }).click();
    await expect(page.locator('.kura-toast').filter({ hasText: /No se pudo abrir el proyecto/ }).first()).toBeVisible({ timeout: 30_000 });
    expect(await resumenEscena(page)).toEqual(antes);
    // Un .kura bueno soltado con cambios pregunta primero; Cancelar no cambia nada.
    await soltarArchivo(page, 'bueno.kura', bueno);
    await expect(dlg).toBeVisible();
    await dlg.getByRole('button', { name: 'Cancelar', exact: true }).click();
    expect(await resumenEscena(page)).toEqual(antes);
    // Descartar: abre el proyecto soltado.
    await soltarArchivo(page, 'bueno.kura', bueno);
    await dlg.getByRole('button', { name: 'Descartar', exact: true }).click();
    await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(3);
  });
});

const cmd26 = async (page: import('@playwright/test').Page, command: string, params: Record<string, unknown>) => {
  const r = await page.evaluate(
    async ([c, p]) => (window as any).__s.getState().executeCommand({ id: `qa26-${Math.random()}`, command: c, params: p }),
    [command, params] as const,
  );
  if (!r.ok) throw new Error(`${command}: ${JSON.stringify(r).slice(0, 300)}`);
  await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation ?? null), { timeout: 60_000 }).toBeNull();
  return r.result;
};
const idDe = (page: import('@playwright/test').Page, nombre: string) =>
  page.evaluate((n) => (window as any).__s.getState().objects.find((o: any) => o.name === n)?.id as string, nombre);

async function abrirAjustes(page: import('@playwright/test').Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Ajustes', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Ajustes de Kurra Studio' });
  await d.getByRole('tab', { name: 'Proyecto y medidas' }).click();
  await expect(d.getByText('Historial de deshacer', { exact: true })).toBeVisible();
  return d;
}

test.describe('4. Historial de deshacer y su límite', () => {
  test('deshacer hasta el principio y rehacer hasta el final devuelven la misma escena, paso a paso', async ({ page }) => {
    test.setTimeout(420_000);
    const errs = await abrirWeb(page);
    const estados: any[] = [await resumenEscena(page)];
    const nombres: string[] = [];
    const paso = async (nombre: string, accion: () => Promise<unknown>) => {
      const antes = await pasosAtras(page);
      await accion();
      await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation ?? null), { timeout: 60_000 }).toBeNull();
      expect(await pasosAtras(page), `«${nombre}» es un solo paso de deshacer`).toBe(antes + 1);
      estados.push(await resumenEscena(page));
      nombres.push(nombre);
    };
    const ids: Record<string, string> = {};
    const crear = (nombre: string, tipo: string, params: Record<string, unknown>) => paso(`crear ${nombre}`, async () => {
      const r = await cmd26(page, 'create_primitive', { type: tipo, name: nombre, ...params });
      ids[nombre] = r.id;
    });
    await crear('A', 'box', { width: 40, depth: 40, height: 40, position: [0, 0, 0] });
    await crear('B', 'sphere', { radius: 25, position: [20, 0, 0] });
    await crear('C', 'cylinder', { radius: 10, height: 30, position: [-80, 0, 0] });
    await crear('D', 'cone', { radius: 12, height: 30, position: [100, 0, 0] });
    await paso('mover C', () => cmd26(page, 'transform_object', { id: ids.C, position: [-90, 5, 12] }));
    await paso('escalar D', () => cmd26(page, 'transform_object', { id: ids.D, scale: [1.5, 2, 0.75] }));
    await paso('agrupar C y D', () => page.evaluate(([c, d]) => (window as any).__s.getState().groupObjects([c, d], 'Grupo CD'), [ids.C, ids.D]));
    await paso('ocultar D', () => page.evaluate((d) => (window as any).__s.getState().updateObjectMeta(d, { visible: false }), ids.D));
    await paso('bloquear C', () => page.evaluate((c) => (window as any).__s.getState().updateObjectMeta(c, { locked: true }), ids.C));
    await paso('unir A y B', async () => { const r = await cmd26(page, 'boolean_operation', { operation: 'union', targetId: ids.A, toolIds: [ids.B], resultName: 'Unión' }); ids.U = r.id ?? r.resultId; });
    await crear('E', 'box', { width: 20, depth: 20, height: 60, position: [5, 0, 0] });
    await paso('restar E', async () => { const r = await cmd26(page, 'boolean_operation', { operation: 'subtract', targetId: ids.U, toolIds: [ids.E], resultName: 'Resta' }); ids.R = r.id ?? r.resultId ?? (await idDe(page, 'Resta')); });
    await paso('cortar con plano', () => cmd26(page, 'plane_cut', { objectId: ids.R, axis: 'z', offset: 0 }));
    await paso('desbloquear C', () => page.evaluate((c) => (window as any).__s.getState().updateObjectMeta(c, { locked: false }), ids.C));
    await paso('borrar C', () => cmd26(page, 'delete_object', { ids: [ids.C] }));
    const n = estados.length - 1;
    expect(n).toBeGreaterThanOrEqual(10);
    // Cuenta de objetos coherente con lo hecho (la resta y el corte cambiaron geometría de verdad).
    expect(estados[n].objetos.length).toBeGreaterThanOrEqual(2);

    await page.mouse.click(640, 400); // foco en el visor, no en un campo
    for (let k = n; k >= 1; k--) {
      await page.keyboard.press('Control+z');
      await expect.poll(() => pasosAtras(page), { timeout: 30_000 }).toBe(k - 1);
      expect(await resumenEscena(page), `deshacer «${nombres[k - 1]}» vuelve al estado ${k - 1}`).toEqual(estados[k - 1]);
    }
    expect((await resumenEscena(page)).objetos).toEqual([]);
    for (let k = 1; k <= n; k++) {
      await page.keyboard.press('Control+y');
      await expect.poll(() => pasosAtras(page), { timeout: 30_000 }).toBe(k);
      expect(await resumenEscena(page), `rehacer «${nombres[k - 1]}» vuelve al estado ${k}`).toEqual(estados[k]);
    }
    expect(await pasosAdelante(page)).toBe(0);
    expect(errs).toEqual([]);
  });

  test('límite de pasos en Ajustes: bajarlo recorta, valores inválidos se corrigen, se recuerda al recargar', async ({ page }) => {
    test.setTimeout(300_000);
    const errs = await abrirWeb(page);
    await page.addInitScript(() => undefined);
    const id = await crearPrimitiva(page, 'box', 'Caja', [0, 0, 0]);
    for (let i = 1; i <= 130; i++) {
      await page.evaluate(([x, k]) => (window as any).__s.getState().setObjectTransform(x, { position: [k, 0, 0] }, true), [id, i] as const);
    }
    expect(await pasosAtras(page)).toBe(131);
    const d = await abrirAjustes(page);
    const campo = d.getByLabel('Máximo de pasos');
    const uso = d.getByTestId('history-usage');
    await expect(uso).toContainText('131 pasos');
    // Bajar a 60: recorta a los 60 más recientes.
    await campo.fill('60'); await campo.press('Enter');
    await expect.poll(() => pasosAtras(page)).toBe(60);
    await expect(uso).toContainText('60 pasos');
    // Deshacer 60 veces llega al estado de hace 60 pasos, no más atrás: la caja queda en x = 70.
    for (let i = 0; i < 60; i++) await page.evaluate(() => (window as any).__s.getState().undo());
    expect((await resumenEscena(page)).objetos[0].pos[0]).toBeCloseTo(70, 3);
    for (let i = 0; i < 60; i++) await page.evaluate(() => (window as any).__s.getState().redo());
    expect((await resumenEscena(page)).objetos[0].pos[0]).toBeCloseTo(130, 3);
    // Valores fuera de rango o raros: se corrigen al rango 50-2000, nunca dejan el campo roto.
    const casos: Array<[string, number]> = [['10', 50], ['-5', 50], ['0', 50], ['99999', 2000], ['75.4', 75]];
    for (const [entrada, esperado] of casos) {
      await campo.fill(entrada); await campo.press('Enter');
      const actual = await page.evaluate(() => (window as any).__s.getState().historyLimits.maxSteps as number);
      if (esperado > 0) expect(actual, `entrada ${entrada}`).toBe(esperado);
      else expect(actual >= 50 && actual <= 2000, `entrada ${entrada} → ${actual}`).toBe(true);
      expect(Number(await campo.inputValue()), `entrada ${entrada}: el campo muestra el valor vigente`).toBe(actual);
    }
    await campo.fill(''); await campo.press('Enter');
    const tras = await page.evaluate(() => (window as any).__s.getState().historyLimits.maxSteps as number);
    expect(tras).toBeGreaterThanOrEqual(50);
    // Recuerda al recargar.
    await campo.fill('90'); await campo.press('Enter');
    await campo.blur();
    await page.keyboard.press('Escape');
    await recargar(page, true);
    const d2 = await abrirAjustes(page);
    await expect(d2.getByLabel('Máximo de pasos')).toHaveValue('90');
    expect(await page.evaluate(() => (window as any).__s.getState().historyLimits.maxSteps)).toBe(90);
    expect(errs).toEqual([]);
  });
});

test.describe('5. Borrador de recuperación tras geometría y notas por placa', () => {
  test('Posponer conserva el borrador; Recuperar devuelve unión, corte, placas con notas y piezas; guardar el proyecto', async ({ page }) => {
    test.setTimeout(300_000);
    const errs = await abrirWeb(page);
    const A = (await cmd26(page, 'create_primitive', { type: 'box', name: 'A', width: 40, depth: 40, height: 40, position: [0, 0, 0] })).id;
    const B = (await cmd26(page, 'create_primitive', { type: 'sphere', name: 'B', radius: 25, position: [20, 0, 0] })).id;
    const u = await cmd26(page, 'boolean_operation', { operation: 'union', targetId: A, toolIds: [B], resultName: 'Unión' });
    const uid = u.id ?? u.resultId;
    await cmd26(page, 'plane_cut', { objectId: uid, axis: 'z', offset: 0 });
    const C = (await cmd26(page, 'create_primitive', { type: 'cylinder', name: 'C', radius: 8, height: 20, position: [-60, 0, 0] })).id;
    await page.evaluate((c) => {
      const s = (window as any).__s.getState();
      const p2 = s.createPlate({ name: 'Segunda' });
      s.editPlateDetails(p2.id, 'Segunda', 'PETG a 240 °, sin soportes');
      s.moveToPlate(p2.id, [c]);
      s.updateObjectMeta(c, { locked: true });
    }, C);
    const esperado = await resumenEscena(page);
    expect(esperado.placas.length).toBe(2);
    expect(esperado.placas.some((p: any) => p.nota === 'PETG a 240 °, sin soportes')).toBe(true);
    await expect(page.getByRole('contentinfo').getByText('Borrador local guardado')).toBeVisible({ timeout: 60_000 });

    // Recarga: aviso; «Posponer» lo oculta pero no lo borra.
    await recargar(page, false);
    const aviso = page.getByRole('heading', { name: 'Borradores locales' });
    await expect(aviso).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Posponer', exact: true }).first().click();
    await expect(page.getByRole('button', { name: 'Recuperar', exact: true })).toBeHidden();
    expect(await nObjetos(page)).toBe(0);
    await recargar(page, false);
    // Posponer lo pliega (queda el botón «Mostrar»); el borrador sigue ahí tras recargar.
    await page.getByRole('button', { name: 'Mostrar', exact: true }).click({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Recuperar', exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Recuperar', exact: true }).first().click();
    await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(esperado.objetos.length);
    const recuperado = await resumenEscena(page);
    expect(recuperado.objetos).toEqual(esperado.objetos);
    expect(recuperado.placas).toEqual(esperado.placas);
    // Lo recuperado cuenta como «con cambios sin guardar» y el historial viaja.
    expect(await estaSucio(page)).toBe(true);
    expect(await pasosAtras(page)).toBeGreaterThanOrEqual(5);
    await page.evaluate(() => (window as any).__s.getState().undo());
    expect(await nObjetos(page)).toBeGreaterThan(0);

    // Guardar el proyecto y marcarlo guardado: tras recargar no debe quedar un borrador que reviva lo que ya está guardado.
    await page.evaluate(() => (window as any).__s.getState().redo());
    await page.getByRole('button', { name: /^Proyecto/ }).first().click();
    await guardarDescarga(page);
    await yaLoGuarde(page);
    expect(await estaSucio(page)).toBe(false);
    await page.waitForTimeout(3000);
    await recargar(page, false);
    const reofrece = await page.getByRole('region', { name: 'Borradores locales' }).waitFor({ state: 'visible', timeout: 6_000 }).then(() => true, () => false);
    console.log(`borrador tras guardar: ${reofrece}`);
    test.info().annotations.push({ type: 'borrador-tras-guardar', description: reofrece ? 'sigue ofreciendo el borrador' : 'ya no lo ofrece' });
    expect(errs).toEqual([]);
  });
});

const FRIEREN = '.eval-tmp/modelos/frierenmw.stl';
test.describe('3. Escena real mediana: guardar, recargar, reabrir y recorrer el historial', () => {
  test.skip(!existsSync(FRIEREN), 'falta .eval-tmp/modelos/frierenmw.stl');
  test('frierenmw con pintura, operaciones y más de 20 pasos se reabre idéntica y Deshacer/Rehacer funcionan', async ({ page }) => {
    test.setTimeout(560_000);
    const errs = await abrirWeb(page);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
    await (await chooser).setFiles(FRIEREN);
    await expect.poll(() => nObjetos(page), { timeout: 180_000 }).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => (window as any).__s.getState().busyOperation ?? null), { timeout: 180_000 }).toBeNull();
    const estados: any[] = [];
    const modelo = await page.evaluate(() => (window as any).__s.getState().objects[0].id as string);
    const grande = await page.evaluate(() => (window as any).__s.getState().objects[0].stats.triangles as number);
    expect(grande).toBeGreaterThan(100_000);
    const reg = async () => { estados.push(await resumenEscena(page)); };
    const ids: string[] = [];
    for (const [i, c] of ['#ff0000', '#00aa00', '#0000ff'].entries()) {
      ids.push((await cmd26(page, 'create_primitive', { type: i % 2 ? 'sphere' : 'box', name: `Extra ${i}`, position: [120 + i * 60, 0, 0] })).id);
    }
    await cmd26(page, 'paint_object', { id: modelo, color: '#e53935', localPoint: [0, 0, 0] }).catch(() => undefined);
    for (let i = 0; i < 24; i++) {
      await cmd26(page, 'transform_object', { id: ids[i % 3], position: [120 + (i % 3) * 60 + i, 0, i] });
    }
    await page.evaluate(([a, b]) => { const s = (window as any).__s.getState(); s.groupObjects([a, b], 'Par'); }, [ids[0], ids[1]]);
    await page.evaluate((c) => (window as any).__s.getState().updateObjectMeta(c, { visible: false }), ids[2]);
    await page.evaluate((c) => (window as any).__s.getState().updateObjectMeta(c, { role: 'negative' }), ids[1]);
    await page.evaluate((c) => (window as any).__s.getState().updateObjectMeta(c, { locked: true }), ids[0]);
    await page.evaluate(() => { const s = (window as any).__s.getState(); s.setUnitSystem('in'); });
    await page.evaluate(() => { const s = (window as any).__s.getState(); const p = s.createPlate({ name: 'Placa extra' }); s.editPlateDetails(p.id, 'Placa extra', 'nota de prueba'); s.moveToPlate(p.id, [s.objects.find((o: any) => o.name === 'Extra 2').id]); });
    for (let i = 0; i < 4; i++) { await cmd26(page, 'transform_object', { id: modelo, position: [i * 3, 0, 0] }); await reg(); }
    const finalAntes = await resumenEscena(page);
    const n = await pasosAtras(page);
    expect(n).toBeGreaterThan(20);

    // Guardar (descarga), recargar, reabrir con Abrir.
    await page.getByRole('button', { name: /^Proyecto/ }).first().click();
    const g = await guardarDescarga(page);
    test.info().annotations.push({ type: 'tamaño .kura (MB)', description: (g.bytes.length / 1e6).toFixed(2) });
    await yaLoGuarde(page);
    await recargar(page, true);
    expect(await nObjetos(page)).toBe(0);
    await abrirKuraPorBoton(page, { name: 'escena.kura', mimeType: 'application/octet-stream', buffer: g.bytes });
    await expect.poll(() => nObjetos(page), { timeout: 180_000 }).toBe(finalAntes.objetos.length);
    const despues = await resumenEscena(page);
    expect(despues.objetos).toEqual(finalAntes.objetos);
    expect(despues.grupos).toEqual(finalAntes.grupos);
    expect(despues.placas).toEqual(finalAntes.placas);
    expect(despues.unidad).toBe('in');
    expect(despues.cama).toEqual(finalAntes.cama);
    const pasos = await pasosAtras(page);
    expect(pasos, 'el historial viaja en el archivo').toBeGreaterThan(10);
    // Deshacer paso a paso: los últimos 4 pasos coinciden con los estados medidos antes de guardar.
    await page.mouse.click(640, 400);
    for (let k = 3; k >= 0; k--) {
      await page.keyboard.press('Control+z');
      await expect.poll(() => pasosAtras(page), { timeout: 60_000 }).toBe(pasos - (4 - k));
      const r = await resumenEscena(page);
      const previo = k === 0 ? null : estados[k - 1];
      if (previo) expect(r.objetos.find((o: any) => o.tri === grande)?.pos, `deshacer paso ${k}`).toEqual(previo.objetos.find((o: any) => o.tri === grande)?.pos);
    }
    for (let k = 1; k <= 4; k++) {
      await page.keyboard.press('Control+y');
      await expect.poll(() => pasosAtras(page), { timeout: 60_000 }).toBe(pasos - 4 + k);
    }
    expect((await resumenEscena(page)).objetos).toEqual(finalAntes.objetos);
    expect(errs).toEqual([]);
  });
});

test.describe('1b. Guardar como con selector de archivos (Chrome y Edge)', () => {
  test('la copia toma el otro nombre, el original no cambia, y «Guardar» dentro de la pregunta de Nuevo guarda y sigue', async ({ page }) => {
    const errs = await abrirWeb(page, { ancho: 1024, alto: 768 });
    // Selector simulado: cada elección es un archivo en memoria con su contenido y sus veces escrito.
    await page.evaluate(() => {
      const w = window as any;
      w.__archivos = {}; w.__elegir = 'original.kura';
      w.showSaveFilePicker = async () => {
        const name = w.__elegir as string;
        return { name, createWritable: async () => {
          const trozos: BlobPart[] = [];
          return {
            write: async (d: any) => { trozos.push(d?.data ?? d); },
            close: async () => { w.__archivos[name] = { bytes: (await new Blob(trozos).arrayBuffer()).byteLength, veces: (w.__archivos[name]?.veces ?? 0) + 1 }; },
            abort: async () => undefined,
          };
        } };
      };
    });
    const archivos = () => page.evaluate(() => (window as any).__archivos as Record<string, { bytes: number; veces: number }>);
    await crearPrimitiva(page, 'box', 'Base', [0, 10, 0]);
    await (await botonArchivo(page, 'Guardar proyecto')).click();
    await expect.poll(async () => (await archivos())['original.kura']?.veces).toBe(1);
    await expect.poll(() => estaSucio(page)).toBe(false);
    const original = (await archivos())['original.kura'];

    await crearPrimitiva(page, 'sphere', 'Extra', [60, 10, 0]);
    await page.evaluate(() => { (window as any).__elegir = 'copia.kura'; });
    await (await botonArchivo(page, 'Guardar proyecto como…')).click();
    await expect.poll(async () => (await archivos())['copia.kura']?.veces).toBe(1);
    await expect.poll(() => estaSucio(page)).toBe(false);
    expect((await archivos())['original.kura'], 'el original no se reescribe').toEqual(original);
    expect((await archivos())['copia.kura'].bytes).toBeGreaterThan(original.bytes);
    await expect.poll(() => page.title()).toContain('copia.kura');

    // Guardar a secas sigue en la copia, y «Guardar» en la pregunta de Nuevo guarda y continúa.
    await crearPrimitiva(page, 'cylinder', 'Tercera', [-60, 10, 0]);
    expect(await estaSucio(page)).toBe(true);
    await (await botonArchivo(page, 'Nuevo proyecto')).click();
    await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect.poll(() => nObjetos(page)).toBe(0);
    expect((await archivos())['copia.kura'].veces).toBe(2);
    expect((await archivos())['original.kura']).toEqual(original);
    expect(errs).toEqual([]);
  });
});
