/**
 * @file e2e/qa33-defectos-reales.spec.ts
 * @description Recorrido del lote S: en una placa delgada, el diámetro escrito mientras se busca el conector no impide que
 * la profundidad reciba la recomendada; con la pieza elegida bloqueada, un agregado no cae en otra y dice por qué; tras una
 * reparación que no cerró la malla nadie vuelve a ofrecerla; reflejar y repetir no dan nombres iguales; y un clic sobre el
 * cuerpo de un aviso llega al visor, mientras «Deshacer» y la × siguen funcionando.
 * Ejecuta con `KURA_URL=http://127.0.0.1:5189/ npx playwright test qa33-defectos-reales --workers=1 --headed`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { itemAccion } from './acciones-helpers';
import { agregarForma } from './agregar-helpers';
import { medidas } from './qa12-helpers';
import { abrir, cmd, libre, seleccionar } from './qa25a-helpers';
import { enlazarStores } from './store-link';
import { exponerR3f } from './ux7-helpers';

const EVID = 'G:/proyectos/kura3d/.eval-tmp/lote-s';

test.use({ viewport: { width: 1280, height: 800 } });

const S = <T,>(page: Page, fn: (s: any) => T): Promise<T> =>
  page.evaluate((src) => (0, eval)(`(${src})`)((window as any).__s.getState()), fn.toString());
const nombres = (page: Page) => S(page, (s) => s.objects.map((o: any) => o.name as string).sort());
const caja = (page: Page, name: string, position: [number, number, number], [width, depth, height]: [number, number, number] = [40, 40, 40]) =>
  cmd(page, 'create_primitive', { type: 'box', width, height, depth, name, position });
const reparar = (page: Page) => page.getByRole('button', { name: 'Reparar malla' });

test('1.2: en una placa de 5 mm, el Ø3 escrito durante la búsqueda se respeta y la profundidad recibe la recomendada', async ({ page }) => {
  const errs = await abrir(page);
  const placa = await caja(page, 'Placa', [0, 0, 0], [80, 60, 5]);
  await seleccionar(page, [placa.id]);
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  await page.locator('#cut-size').fill('3');
  await page.keyboard.press('Tab');
  const ejecutar = page.getByRole('button', { name: 'Ejecutar Corte' });
  await expect(ejecutar).toBeEnabled({ timeout: 30_000 });
  await expect(page.locator('#cut-size')).toHaveValue('3');
  await expect(page.getByTestId('cut-check-reason')).toHaveCount(0);
  await page.screenshot({ path: `${EVID}/1-placa-5mm.png` });
  await ejecutar.click();
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 30_000 }).toBeGreaterThan(1);
  expect(errs).toEqual([]);
});

test('3.1: con la pieza elegida bloqueada el agregado no se crea en ninguna y el aviso dice qué hacer', async ({ page }) => {
  const errs = await abrir(page);
  const uno = await caja(page, 'Uno', [-60, 0, 0]);
  await caja(page, 'Dos', [60, 0, 0]);
  await page.evaluate((id) => {
    const w = (window as any).__s;
    w.setState({ selectedIds: [id], objects: w.getState().objects.map((o: any) => (o.id === id ? { ...o, locked: true } : o)) });
  }, uno.id);
  await page.getByRole('button', { name: 'Insertar', exact: true }).first().click();
  await page.getByRole('menuitem', { name: /^Alojamiento de imán/ }).click();
  await page.getByTestId('magnet-face-place').click();
  await page.waitForTimeout(600);
  const anfitriones = await S(page, (s) => s.objects.filter((o: any) => o.metadata?.addon)
    .map((o: any) => s.objects.find((h: any) => h.id === o.metadata.addon.hostId)?.name ?? '¿?'));
  expect(anfitriones, 'piezas que recibieron el agregado').toEqual([]);
  await expect(page.locator('.kura-toast', { hasText: '«Uno» está bloqueada' })).toBeVisible();
  await page.screenshot({ path: `${EVID}/3-pieza-bloqueada.png` });
  expect(errs).toEqual([]);
});

test('4.1: tras una reparación que no cerró la malla, ni el aviso ni Corte, Simplificar o Detallar la vuelven a ofrecer', async ({ page }) => {
  await abrir(page);
  const facet = 'facet normal 0 0 0\nouter loop\nvertex 0 0 0\nvertex 40 0 0\nvertex 0 40 20\nendloop\nendfacet';
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles({ name: 'triangulo.stl', mimeType: 'model/stl', buffer: Buffer.from(`solid t\n${facet}\nendsolid t`) });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  await libre(page);
  await seleccionar(page, [await S(page, (s) => s.objects[0].id)]);
  const aviso = page.locator('.kura-toast').filter({ has: reparar(page) });
  await expect(aviso).toHaveCount(1);
  await aviso.getByRole('button', { name: 'Reparar malla' }).click();
  await expect(page.getByTestId('mesh-status-notes')).toContainText('no pudo cerrarla', { timeout: 30_000 });
  await libre(page);
  await expect(reparar(page), 'aviso e inspector').toHaveCount(0);
  await page.screenshot({ path: `${EVID}/4-aviso-e-inspector.png` });
  // En Mensajes el botón queda apagado con el motivo verdadero, no con «Ya se aplicó».
  await page.getByTestId('toast-center').getByRole('button', { name: /advertencia/ }).click();
  await expect(page.getByText('Ya se probó y no pudo cerrar la malla')).toBeVisible();
  await expect(page.getByText('Ya se aplicó')).toHaveCount(0);
  await page.screenshot({ path: `${EVID}/4-mensajes.png` });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  await expect(page.getByTestId('cut-check-reason')).toContainText('no pudo cerrar esta pieza', { timeout: 30_000 });
  await expect(reparar(page), 'Corte').toHaveCount(0);
  await page.screenshot({ path: `${EVID}/4-corte.png` });
  await page.keyboard.press('Escape');
  await expect(page.locator('#cut-axis')).toHaveCount(0);
  for (const [accion, texto] of [['Simplificar…', 'simplify-open-mesh-text'], ['Detallar', 'detail-open-mesh']]) {
    await (await itemAccion(page, accion)).click();
    await expect(page.getByTestId(texto)).toContainText('no pudo cerrarla');
    await expect(reparar(page), accion).toHaveCount(0);
    await page.screenshot({ path: `${EVID}/4-${texto}.png` });
  }
});

test('4.1: si la reparación se pide desde Corte, el aviso que ya estaba a la vista también deja de ofrecerla', async ({ page }) => {
  await abrir(page);
  const facet = 'facet normal 0 0 0\nouter loop\nvertex 0 0 0\nvertex 40 0 0\nvertex 0 40 20\nendloop\nendfacet';
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar', exact: true }).first().click();
  await (await chooser).setFiles({ name: 'triangulo.stl', mimeType: 'model/stl', buffer: Buffer.from(`solid t\n${facet}\nendsolid t`) });
  await expect.poll(() => S(page, (s) => s.objects.length), { timeout: 60_000 }).toBe(1);
  await libre(page);
  await seleccionar(page, [await S(page, (s) => s.objects[0].id)]);
  const aviso = page.locator('.kura-toast').filter({ has: reparar(page) });
  await expect(aviso).toHaveCount(1);
  await page.getByRole('button', { name: 'Corte por plano + uniones' }).first().click();
  const corte = page.locator('.kura-panel, [role="dialog"], section').filter({ has: page.getByTestId('cut-check-reason') }).last();
  await corte.getByRole('button', { name: 'Reparar malla' }).click();
  await expect(page.getByTestId('cut-check-reason')).toContainText('no pudo cerrar esta pieza', { timeout: 30_000 });
  await expect(page.getByTestId('toast-repair-failed'), 'el aviso sigue a la vista y lo dice').toBeVisible();
  await expect(reparar(page), 'ni el aviso ni el panel').toHaveCount(0);
  await page.screenshot({ path: `${EVID}/4-reparar-desde-corte.png` });
});

test('5.1: reflejar dos veces y repetir en fila no dejan nombres iguales', async ({ page }) => {
  const errs = await abrir(page);
  const cubo = await caja(page, 'Cubo 1', [40, 0, 0], [20, 20, 20]);
  const patron = async (tipo: 'mirror' | 'linear') => {
    await seleccionar(page, [cubo.id]);
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Buscar comandos' }).fill('Patrón');
    await page.getByRole('option', { name: /Patrón…/ }).first().click();
    await page.getByTestId(`pattern-kind-${tipo}`).click();
    await page.getByTestId('pattern-apply').click();
    await expect(page.getByRole('dialog', { name: 'Patrón' })).toBeHidden();
  };
  await patron('mirror');
  await patron('mirror');
  await patron('linear');
  await patron('linear');
  expect(await nombres(page)).toEqual(['Cubo 1', 'Cubo 1 (copia 2)', 'Cubo 1 (copia 3)', 'Cubo 1 (copia 4)', 'Cubo 1 (copia)', 'Cubo 1 (espejo 2)', 'Cubo 1 (espejo)']);
  await page.screenshot({ path: `${EVID}/5-nombres.png` });
  expect(errs).toEqual([]);
});

test('7: con «Creado: …» a la vista, Medir marca los puntos que caen sobre su cuerpo; «Deshacer» y la × funcionan', async ({ page }) => {
  const errs = await abrir(page);
  await agregarForma(page, /^Cubo$/);
  const aviso = page.locator('.kura-toast', { hasText: 'Creado' });
  await expect(aviso).toBeVisible();
  await expect(aviso).toHaveAttribute('role', 'status');
  await page.keyboard.press('d');
  await expect.poll(() => S(page, (s) => s.activeTool)).toBe('measure');
  await enlazarStores(page, { medicion: true });
  await exponerR3f(page);
  // El encuadre automático de la pieza nueva termina antes de mover la cámara.
  await page.waitForTimeout(1200);
  // La cámara mira de cerca una cara del cubo: el aviso queda delante de ella.
  await page.evaluate(() => {
    const r = (window as any).__r3f.getState();
    const o = (window as any).__s.getState().objects[0];
    r.camera.position.set(o.position[0], 10, o.position[2] + 30);
    r.camera.lookAt(o.position[0], 10, o.position[2]);
    r.camera.updateMatrixWorld();
    r.controls?.target?.set?.(o.position[0], 10, o.position[2]);
    r.controls?.update?.();
  });
  await page.waitForTimeout(300);
  const b = (await aviso.boundingBox())!;
  for (const x of [b.x + 12, b.x + 90]) {
    await page.mouse.move(x - 3, b.y + b.height / 2 - 2);
    await page.mouse.move(x, b.y + b.height / 2, { steps: 3 });
    await page.waitForTimeout(100);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(150);
  }
  await expect(aviso, 'el clic no cierra el aviso').toBeVisible();
  await page.screenshot({ path: `${EVID}/7-medir-bajo-el-aviso.png` });
  expect((await medidas(page)).length).toBe(1);
  // Con ratón: «Deshacer» quita el cubo.
  await aviso.getByRole('button', { name: 'Deshacer' }).click();
  await expect.poll(() => S(page, (s) => s.objects.length)).toBe(0);
  // Con ratón y con teclado: la × lo cierra.
  await agregarForma(page, /^Cubo$/);
  await aviso.getByRole('button', { name: 'Cerrar' }).click();
  await expect(aviso).toHaveCount(0);
  await agregarForma(page, /^Cubo$/);
  await aviso.getByRole('button', { name: 'Cerrar' }).focus();
  await page.keyboard.press('Enter');
  await expect(aviso).toHaveCount(0);
  expect(errs).toEqual([]);
});
