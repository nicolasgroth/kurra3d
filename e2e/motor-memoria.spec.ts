/**
 * @file e2e/motor-memoria.spec.ts
 * @description Falla de memoria del WASM del motor, forzada en el navegador con el límite simulado solo de desarrollo
 * (`devGrowLimit`): antes de que cargue la app, un script de inicio captura el Worker del motor al crearse y le manda
 * `DevGrowLimitMessage` (`engineWire.ts`), así que el Worker rechaza todo crecimiento del heap sobre el límite; cada
 * Worker nuevo nace con el límite vigente. Ahuecar muestra el error de memoria en el centro de mensajes, la escena y el
 * historial quedan como estaban, y al quitar el límite Ahuecar funciona sin recargar (el Worker dañado se reemplazó).
 * Reutilizable con `KURA_URL` o el Vite que levanta Playwright; no corre contra un build (ahí el Worker ignora el
 * mensaje). Con 48 MB la esfera r30 de 96 segmentos dejaba el módulo en un bucle infinito: el Worker avisa en el primer
 * crecimiento fallido y el cliente lo termina sin esperar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { test, expect, type Page } from '@playwright/test';
import type { DevGrowLimitMessage } from '../src/core/operations/engineWire';
import type { GrowRefusal } from '../src/engine/devGrowLimit';
import type { MeshData } from '../src/types/kura';
import { abrir } from './ux-escena-helpers';

test.use({ viewport: { width: 1440, height: 900 } });

const MB16 = 16 * 1024 * 1024;

/** Lo que el script de inicio deja en la página: el límite vigente y los Workers del motor creados. */
interface GanchoMemoria {
  limite: GrowRefusal | null;
  workers: Worker[];
}
type VentanaConGancho = Window & { __kuraLimiteMemoria?: GanchoMemoria };

/** Lo que leen las pruebas del store de la app (`__s`, enlazado por `abrir`). */
interface EstadoApp {
  objects: Array<{ id: string; mesh: Pick<MeshData, 'positions' | 'indices'>; position: number[]; hollow?: unknown }>;
  past: unknown[];
  future: unknown[];
  createPrimitive(type: 'sphere', params: { radius: number; segments: number }): Promise<{ id: string }>;
  setSelection(ids: string[]): void;
}
type VentanaConStore = Window & { __s: { getState(): EstadoApp } };

/**
 * Antes de cargar la app: envuelve `Worker` para capturar el del motor (`name: 'kura-engine'`) y mandarle el límite
 * vigente en cuanto nace, antes que cualquier tarea (los mensajes de un mismo puerto llegan en orden).
 */
async function capturarWorkerMotor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const gancho: GanchoMemoria = { limite: null, workers: [] };
    (window as VentanaConGancho).__kuraLimiteMemoria = gancho;
    const Nativo = window.Worker;
    window.Worker = class extends Nativo {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (options?.name !== 'kura-engine') return;
        gancho.workers.push(this);
        const mensaje: DevGrowLimitMessage = { type: 'kura-dev-grow-limit', refusal: gancho.limite };
        this.postMessage(mensaje);
      }
    };
  });
}

/** Fija (o quita, con `null`) el límite simulado en el Worker del motor actual y en los que se creen después. */
async function limiteMemoria(page: Page, aboveBytes: number | null): Promise<void> {
  await page.evaluate((bytes) => {
    const gancho = (window as VentanaConGancho).__kuraLimiteMemoria;
    if (!gancho) throw new Error('falta capturarWorkerMotor antes de abrir la página');
    gancho.limite = bytes === null ? null : { aboveBytes: bytes };
    const mensaje: DevGrowLimitMessage = { type: 'kura-dev-grow-limit', refusal: gancho.limite };
    // Uno terminado ignora el mensaje; el vigente lo recibe antes que la próxima tarea.
    for (const worker of gancho.workers) worker.postMessage(mensaje);
  }, aboveBytes);
}

/** Estado que no debe cambiar con la operación fallida: mallas, volúmenes, posiciones e historial. */
async function estado(page: Page) {
  return page.evaluate(() => {
    const s = (window as unknown as VentanaConStore).__s.getState();
    return {
      objetos: s.objects.map((o) => {
        const P = o.mesh.positions, I = o.mesh.indices;
        let v = 0;
        for (let i = 0; i < I.length; i += 3) {
          const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
          v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
        }
        return { id: o.id, triangulos: I.length / 3, volumen: Math.round(v), posicion: [...o.position], hueco: Boolean(o.hollow) };
      }),
      pasado: s.past.length,
      futuro: s.future.length,
    };
  });
}

/** Crea una esfera y la deja seleccionada. */
async function esfera(page: Page, radius: number, segments: number): Promise<void> {
  await page.evaluate(async ({ radius, segments }) => {
    const s = (window as unknown as VentanaConStore).__s.getState();
    const obj = await s.createPrimitive('sphere', { radius, segments });
    s.setSelection([obj.id]);
  }, { radius, segments });
}

async function ahuecar(page: Page) {
  const insp = page.getByRole('complementary', { name: 'Inspector' });
  const abrirAhuecar = insp.getByRole('button', { name: 'Ahuecar…' });
  if (await abrirAhuecar.isVisible().catch(() => false)) await abrirAhuecar.click();
  const pared = insp.locator('input[aria-label="Grosor de pared"]').first();
  await pared.scrollIntoViewIfNeeded();
  await pared.fill('1.2');
  await pared.press('Enter');
  await insp.getByRole('button', { name: /Aplicar ahuecado/ }).click();
}

test('sin memoria para el WASM, Ahuecar avisa y no toca la escena; después funciona sin recargar', async ({ page }) => {
  await capturarWorkerMotor(page);
  await abrir(page);
  // Esfera r15 de 48 segmentos: su ahuecado necesita llevar el heap del Worker de 16 a ~27 MB.
  await esfera(page, 15, 48);
  const antes = await estado(page);
  expect(antes.objetos).toHaveLength(1);

  await limiteMemoria(page, MB16);
  await ahuecar(page);
  await expect(page.getByText(/se quedó sin memoria/).first()).toBeVisible({ timeout: 30_000 });
  // El aviso queda en el centro de mensajes como error.
  await expect(page.getByTestId('toast-center')).toBeVisible();
  expect(await estado(page)).toEqual(antes);

  await limiteMemoria(page, null);
  await ahuecar(page);
  await expect.poll(async () => (await estado(page)).objetos[0].hueco, { timeout: 30_000 }).toBe(true);
  const despues = await estado(page);
  expect(despues.objetos[0].volumen).toBeLessThan(antes.objetos[0].volumen / 2);
  expect(despues.pasado).toBe(antes.pasado + 1);
});

test('un ahuecado que con poca memoria se colgaba termina con el error de memoria sin esperar al cálculo', async ({ page }) => {
  await capturarWorkerMotor(page);
  await abrir(page);
  // Esfera r30 de 96 segmentos con el heap limitado a 48 MB: sin el aviso inmediato el Worker quedaba en un bucle
  // infinito (medido: más de 90 s sin respuesta); con el aviso, el error llega en cuanto falla el primer crecimiento.
  await esfera(page, 30, 96);
  const antes = await estado(page);
  await limiteMemoria(page, 48 * 1024 * 1024);
  await ahuecar(page);
  await expect(page.getByText(/se quedó sin memoria/).first()).toBeVisible({ timeout: 60_000 });
  expect(await estado(page)).toEqual(antes);
  await limiteMemoria(page, null);
});
