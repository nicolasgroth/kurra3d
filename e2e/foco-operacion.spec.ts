/**
 * @file e2e/foco-operacion.spec.ts
 * @description Alterna de Foco a Clásico mientras el motor genera texto 3D y deshace solo esa creación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, test, type Page } from '@playwright/test';
import { abrir } from './ux-escena-helpers';

async function estado(page: Page) {
  return page.evaluate(() => {
    const s = (window as any).__s.getState();
    return {
      operacion: s.busyOperation,
      historial: s.past.length,
      piezas: s.objects.map((o: any) => ({ id: o.id, nombre: o.name, indices: o.mesh.indices.length })),
    };
  });
}

test('Pasar a Clásico mientras se crea texto conserva la operación y su único paso', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const Nativo = window.Worker;
    window.Worker = class extends Nativo {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (options?.name !== 'kura-engine') return;
        // El motor trabaja normalmente. Retenemos solo la entrega de la malla de texto a engineClient.
        const enviar = this.postMessage.bind(this);
        this.postMessage = (mensaje, opciones?: Transferable[] | StructuredSerializeOptions) => {
          if (mensaje.task === 'primitiveMesh' && mensaje.args.type === 'text') {
            const recibir = this.onmessage!;
            this.onmessage = (evento) => {
              if (evento.data.id !== mensaje.id || evento.data.type !== 'done') {
                recibir.call(this, evento);
                return;
              }
              this.onmessage = recibir;
              (window as any).__entregarTexto = () => recibir.call(this, evento);
            };
          }
          Reflect.apply(enviar, this, [mensaje, opciones]);
        };
      }
    };
  });

  await abrir(page);
  const alternar = page.getByTestId('layout-switch');
  if (!await page.locator('.foco-spaces').isVisible()) await alternar.click();
  await expect(alternar).toHaveText('Clásico');
  await page.evaluate(async () => {
    await (window as any).__s.getState().createPrimitive('box', undefined, { name: 'Base' });
  });
  const antes = await estado(page);
  expect(antes.piezas).toMatchObject([{ nombre: 'Base' }]);
  await page.evaluate(() => {
    void (window as any).__s.getState().createPrimitive('text', { text: 'AB', fontSize: 10, height: 2 },
      { name: 'Texto AB', placement: 'free' });
  });
  await page.waitForFunction(() => !!(window as any).__entregarTexto);
  const pendiente = { ...antes, operacion: 'text' };
  expect(await estado(page)).toEqual(pendiente);
  await alternar.click();
  await expect(alternar).toHaveText('Foco');
  expect(await estado(page)).toEqual(pendiente);

  await page.evaluate(() => (window as any).__entregarTexto());
  await expect.poll(() => estado(page)).toMatchObject({
    operacion: null,
    historial: antes.historial + 1,
    piezas: [antes.piezas[0], { nombre: 'Texto AB' }],
  });
  expect((await estado(page)).piezas[1].indices).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click();
  await expect.poll(() => estado(page)).toEqual(antes);
});
