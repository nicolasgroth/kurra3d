/**
 * @file e2e/qa37-recorridos-1024.spec.ts
 * @description Recorridos del lote X a 1024 px: en Repartir en placas (1024×700 y 1024×768) todos los controles se ven o se
 * alcanzan con teclado y con la rueda, y los botones de acción están siempre a la vista; en Cortar, el control con foco no
 * queda tapado aunque el resultado de la comprobación llegue después; al cerrar un aviso con el equipo lento el foco vuelve
 * a donde estaba; deshacer Ahuecar cierra la vista de interior y devuelve la cámara; «Enderezar» un OBJ que llegó acostado.
 * Ejecuta con la app en el puerto 5189: `npx playwright test qa37-recorridos-1024 --workers=1 --headed --trace=off`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { multiPart3mf } from '../src/engine/__tests__/pieceFixture3mf';
import { cmd, libre, seleccionar } from './qa25a-helpers';
import { abrirWeb, importarArchivos, medidasEscena, nObjetos, pasosAtras } from './qa26-helpers';
import { abrir1024, conPiezas, problemaDeDisposicion, sinRuido28 } from './qa28-helpers';
import { camaraQuieta, enlazarVisor } from './visor-helpers';

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());

/** Parte de un control que se ve de verdad: dentro de la ventana y del cuerpo desplazable que lo contiene. */
const seVeEntero = (control: Locator) => control.evaluate((e) => {
  // Una casilla o un botón de opción se lee con su texto: cuenta la etiqueta que lo envuelve.
  const caja = (e.closest('label') ?? e).getBoundingClientRect();
  let [arriba, abajo] = [0, innerHeight];
  for (let p = e.parentElement; p; p = p.parentElement) {
    if (!/auto|scroll|hidden/.test(getComputedStyle(p).overflowY)) continue;
    const r = p.getBoundingClientRect();
    [arriba, abajo] = [Math.max(arriba, r.top), Math.min(abajo, r.bottom)];
  }
  return caja.top >= arriba - 1 && caja.bottom <= abajo + 1;
});

for (const alto of [700, 768]) {
  test(`1.1: Repartir en placas a 1024×${alto}: todo se alcanza con teclado y con la rueda, y las acciones siempre se ven`, async ({ page }) => {
    const errs = await abrirWeb(page, { ancho: 1024, alto });
    await importarArchivos(page, [{ name: 'dos-colores.3mf', buffer: Buffer.from(multiPart3mf()) }]);
    await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(8);
    await libre(page);
    await page.keyboard.press('Control+K');
    await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Repartir en placas');
    await page.getByRole('option', { name: /Repartir en placas…/ }).first().click();
    const panel = page.getByRole('dialog', { name: 'Repartir en placas' });
    await panel.getByRole('radio', { name: /Una placa por color/ }).check();
    await expect(page.getByTestId('arrange-summary')).toContainText('placas', { timeout: 15_000 });
    const aplicar = page.getByTestId('arrange-apply');
    const casilla = panel.getByRole('checkbox', { name: /Mantener juntas las partes/ });
    const accionesALaVista = async () => {
      for (const b of [aplicar, page.getByRole('button', { name: 'Volver', exact: true })]) expect(await seVeEntero(b)).toBe(true);
    };

    // Teclado: cada parada de Tab dentro del cuadro queda entera a la vista, y la casilla es una de ellas.
    await panel.getByRole('radio', { name: /Una placa por color/ }).focus();
    const problemas: string[] = [];
    let pasoPorCasilla = false;
    for (let i = 0; i < 40; i++) {
      const activo = page.locator(':focus');
      if (!(await activo.count()) || !(await activo.evaluate((e) => Boolean(e.closest('.kura-op-panel-body, .kura-op-panel-footer'))))) break;
      const problema = await problemaDeDisposicion(page);
      if (problema) problemas.push(problema);
      if (!(await seVeEntero(activo))) problemas.push(`cortado: ${await activo.evaluate((e) => e.closest('label')?.textContent ?? e.textContent)}`);
      pasoPorCasilla ||= await casilla.evaluate((e) => e === document.activeElement);
      await accionesALaVista();
      await page.keyboard.press('Tab');
    }
    expect(problemas, problemas.join('\n')).toEqual([]);
    expect(pasoPorCasilla, 'Tab llega a la casilla').toBe(true);

    // Rueda: desde arriba, desplazando el contenido, cada control llega a verse entero sin que las acciones se vayan.
    const cuerpo = panel.locator('.kura-op-panel-body');
    const controles = panel.locator('.kura-op-panel-body').locator('input, select, button, summary').filter({ visible: true });
    const vistos = new Set<number>();
    await cuerpo.evaluate((e) => { e.scrollTop = 0; });
    const total = await controles.count();
    const centro = (await cuerpo.boundingBox())!;
    await page.mouse.move(centro.x + centro.width / 2, centro.y + centro.height / 2);
    for (let i = 0; i < 25; i++) {
      for (let k = 0; k < total; k++) if (await seVeEntero(controles.nth(k))) vistos.add(k);
      await accionesALaVista();
      if (vistos.size === total) break;
      await page.mouse.wheel(0, 60);
      await page.waitForTimeout(120);
    }
    expect(vistos.size, `controles vistos de ${total}`).toBe(total);
    expect(sinRuido28(errs)).toEqual([]);
  });
}

for (const espera of [0, 200, 1500]) {
  test(`2.1: en Cortar ningún control con foco queda tapado, esperando ${espera} ms antes de tabular`, async ({ page }) => {
    const errs = await abrir1024(page);
    await conPiezas(page);
    await page.getByRole('button', { name: /^Cortar/ }).first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#cut-axis')).toBeFocused();
    await page.waitForTimeout(espera);
    const problemas: string[] = [];
    let paradas = 0;
    for (; paradas < 40; paradas++) {
      if (!(await page.evaluate(() => !!document.activeElement?.closest('.kura-op-panel')))) break;
      const problema = await problemaDeDisposicion(page);
      if (problema) problemas.push(problema);
      await page.keyboard.press('Tab');
    }
    expect(problemas, problemas.join('\n')).toEqual([]);
    expect(paradas, 'Tab recorrió el panel').toBeGreaterThan(8);

    // Con el foco quieto, que llegue el resultado de la comprobación no lo tapa.
    await page.locator('#cut-offset-number').fill('4');
    await page.getByLabel('Cantidad de conectores').first().focus();
    await expect(page.locator('#cut-count-max')).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => problemaDeDisposicion(page)).toBe('');
    expect(sinRuido28(errs)).toEqual([]);
  });
}

test('3.1: con el equipo lento, cerrar un aviso devuelve el foco al visor o al control anterior', async ({ page }) => {
  const errs = await abrir1024(page);
  await libre(page);
  const cdp = await page.context().newCDPSession(page);
  const visor = page.locator('canvas[role="application"]');
  const previo = page.locator('.kura-topbar button:not([disabled])').first();
  for (const rate of [4, 8, 20]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    for (const [antes, tecla] of [[visor, 'Enter'], [previo, 'Escape'], [visor, 'Escape'], [previo, 'Enter']] as const) {
      await antes.focus();
      await page.evaluate((t) => (window as any).__s.getState().addToast(t, 'error'), `Aviso ${rate} ${tecla}`);
      const cerrar = page.locator('.kura-toast').getByRole('button', { name: 'Cerrar' }).last();
      await cerrar.focus();
      await page.keyboard.press(tecla);
      await expect(page.locator('.kura-toast')).toHaveCount(0);
      await expect(antes, `×${rate}, ${tecla}`).toBeFocused();
      // Y ahí se queda: ninguna espera pendiente lo mueve después.
      await page.waitForTimeout(400);
      await expect(antes, `×${rate}, ${tecla}, después`).toBeFocused();
    }
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(sinRuido28(errs)).toEqual([]);
});

test('4.1: deshacer Ahuecar cierra la vista de interior y la cámara vuelve; rehacer no la reabre', async ({ page }) => {
  const errs = await abrir1024(page);
  await enlazarVisor(page);
  const camara = () => page.evaluate(() => (window as any).__r3f.getState().camera.position.toArray() as number[]);
  const lejos = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const pieza = await cmd(page, 'create_primitive', { type: 'box', width: 30, height: 30, depth: 30, name: 'Mirada', position: [-20, 0, 0] });
  await seleccionar(page, [pieza.id]);
  await camaraQuieta(page);
  const antes = await camara();
  const triangulos = () => S(page, (s) => s.objects[0].mesh.indices.length / 3);
  const macizo = await triangulos();

  await page.evaluate((id) => void (window as any).__s.getState().hollowObject(id, { enabled: true, wallThickness: 2, drainHole: false }), pieza.id);
  await expect.poll(() => S(page, (s) => Boolean(s.temporarySectionView)), { timeout: 60_000 }).toBe(true);
  await libre(page);
  await page.waitForTimeout(400);
  await camaraQuieta(page);
  expect(lejos(await camara(), antes), 'la vista por dentro encuadra la pieza').toBeGreaterThan(1);

  await page.locator('canvas[role="application"]').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(triangulos).toBe(macizo);
  const cerrada = async () => {
    await expect(page.getByTestId('section-view-panel')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Salir de la sección' })).toHaveCount(0);
    expect(await S(page, (s) => [Boolean(s.temporarySectionView), s.sectionPlane.enabled])).toEqual([false, false]);
  };
  await cerrada();
  await page.waitForTimeout(400);
  await camaraQuieta(page);
  expect(lejos(await camara(), antes), 'la cámara vuelve a donde estaba').toBeLessThan(0.5);

  await page.keyboard.press('Control+y');
  await expect.poll(triangulos).toBeGreaterThan(macizo);
  await cerrada();
  expect(await nObjetos(page)).toBe(1);
  expect(sinRuido28(errs)).toEqual([]);
});

/** Torre de dos piezas (10 de base y 25 encima) con Z arriba y sin decirlo. */
function torreObj(): string {
  const bloque = (nombre: string, z0: number, z1: number, desde: number) => [
    `o ${nombre}`, ...[z0, z1].flatMap((z) => [`v 0 0 ${z}`, `v 10 0 ${z}`, `v 10 10 ${z}`, `v 0 10 ${z}`]),
    ...['1 4 3 2', '5 6 7 8', '1 2 6 5', '2 3 7 6', '3 4 8 7', '4 1 5 8'].map((f) => `f ${f.split(' ').map((n) => Number(n) + desde).join(' ')}`),
  ];
  return [...bloque('base', 0, 10, 0), ...bloque('tapa', 10, 35, 8), ''].join('\n');
}

test('5.1: «Enderezar» para todo lo importado del OBJ sobre la cama, y un solo Deshacer lo devuelve', async ({ page }) => {
  const errs = await abrir1024(page);
  await importarArchivos(page, [{ name: 'torre.obj', buffer: Buffer.from(`mtllib torre.mtl\nusemtl rojo\n${torreObj()}`) }]);
  await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(2);
  await libre(page);
  // 6.1: el archivo nombra un `.mtl` que no venía.
  await expect(page.getByText(/torre\.obj: no venía su archivo de materiales \(torre\.mtl\)/).first()).toBeVisible();
  const alto = async () => {
    const m = await medidasEscena(page);
    return { min: Math.min(...m.map((x) => x.min[1])), max: Math.max(...m.map((x) => x.max[1])), tapa: m.find((x) => x.nombre === 'tapa')!.min[1] };
  };
  expect((await alto()).max).toBeCloseTo(10, 1);
  const pasos = await pasosAtras(page);
  const boton = page.locator('.kura-toast').getByRole('button', { name: 'Enderezar', exact: true });
  await expect(boton).toBeInViewport();
  await boton.click();
  await expect.poll(async () => (await alto()).max).toBeCloseTo(35, 1);
  const parada = await alto();
  expect(parada.min).toBeCloseTo(0, 2);
  expect(parada.tapa, 'la tapa sigue sobre la base').toBeCloseTo(10, 2);
  expect(await pasosAtras(page)).toBe(pasos + 1);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await alto()).max).toBeCloseTo(10, 1);
  expect(await nObjetos(page)).toBe(2);
  expect(sinRuido28(errs)).toEqual([]);
});

test('5.1 b: con dos OBJ y uno ya girado a mano, «Enderezar» solo gira el otro', async ({ page }) => {
  const errs = await abrir1024(page);
  const pilar = (nombre: string) => torreObj().split('\no tapa')[0].replace('o base', `o ${nombre}`).replace(/^v (\S+) (\S+) 10$/gm, 'v $1 $2 30');
  await importarArchivos(page, ['uno', 'dos'].map((n) => ({ name: `${n}.obj`, buffer: Buffer.from(pilar(n)) })));
  await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(2);
  await libre(page);
  const caja = async (nombre: string) => {
    const m = (await medidasEscena(page)).find((x) => x.nombre === nombre)!;
    return [...m.min, ...m.max].map((v) => Math.round(v * 100) / 100);
  };
  const alto = async (nombre: string) => {
    const c = await caja(nombre);
    return Math.round(c[4] - c[1]);
  };
  expect([await alto('uno'), await alto('dos')]).toEqual([10, 10]);
  // «uno» se corrige a mano, por el inspector y apoyándolo.
  await page.evaluate(() => {
    const s = (window as any).__s.getState();
    s.selectObject(s.objects.find((o: any) => o.name === 'uno').id);
  });
  const campo = page.getByRole('spinbutton', { name: 'Rotación (°) X' }).first();
  if (!(await campo.isVisible())) {
    await page.locator('canvas').first().hover();
    await page.keyboard.press('r');
  }
  await campo.fill('-90');
  await campo.press('Enter');
  await expect.poll(() => alto('uno')).toBe(30);
  await page.getByRole('button', { name: 'Apoyar en la cama' }).first().click();
  await expect.poll(async () => Math.abs((await caja('uno'))[1])).toBeLessThan(0.01);
  const corregida = await caja('uno');
  const pasos = await pasosAtras(page);
  await page.locator('.kura-toast').getByRole('button', { name: 'Enderezar', exact: true }).click();
  await expect.poll(() => alto('dos')).toBe(30);
  expect(await caja('uno'), 'el corregido a mano no se mueve').toEqual(corregida);
  await expect(page.getByText('Enderezado: girado −90° en X y apoyado en la cama.').first()).toBeVisible();
  expect(await pasosAtras(page)).toBe(pasos + 1);
  expect(sinRuido28(errs)).toEqual([]);
});

test('6.1 b: un OBJ con dos líneas `mtllib` dice cuál `.mtl` falta y que solo se perdió una parte del color', async ({ page }) => {
  const errs = await abrir1024(page);
  const obj = `mtllib rojo.mtl\nmtllib azul.mtl\nusemtl rojo\n${torreObj().replace('o tapa', 'usemtl azul\no tapa')}`;
  await importarArchivos(page, [
    { name: 'torre.obj', buffer: Buffer.from(obj) }, { name: 'rojo.mtl', buffer: Buffer.from('newmtl rojo\nKd 1 0 0\n') },
  ]);
  await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(2);
  await libre(page);
  await expect(page.getByText('torre.obj: no venía azul.mtl y una parte de los colores no se cargó.').first()).toBeVisible();
  expect(await page.evaluate(() => (window as any).__s.getState().objects.find((o: any) => o.name === 'base').color)).toBe('#ff0000');
  expect(sinRuido28(errs)).toEqual([]);
});

test('5.2: en la vista Armada no hay «Enderezar» y el aviso dice entero cómo girarlo a mano', async ({ page }) => {
  const errs = await abrir1024(page);
  await page.evaluate(() => (window as any).__s.getState().setLayout('assembly'));
  // También le falta su `.mtl`: el otro aviso no tapa este.
  await importarArchivos(page, [{ name: 'soporte_cable.obj', buffer: Buffer.from(`mtllib soporte.mtl\nusemtl rojo\n${torreObj()}`) }]);
  await expect.poll(() => nObjetos(page), { timeout: 30_000 }).toBe(2);
  const aviso = page.locator('.kura-toast').filter({ hasText: 'soporte_cable.obj: leído con Y hacia arriba' });
  await expect(aviso).toContainText('Aquí no hay botón Enderezar: gíralo −90° en X con Rotar (R).');
  await expect(aviso.getByRole('button', { name: 'Ver detalle' })).toHaveCount(0);
  await expect(page.locator('.kura-toast').getByRole('button', { name: 'Enderezar', exact: true })).toHaveCount(0);
  expect(sinRuido28(errs)).toEqual([]);
});
