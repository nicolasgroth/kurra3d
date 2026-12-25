/**
 * @file e2e/store-link.ts
 * @description Enlaza `window.__s` (y `window.__m` con `medicion`) con las instancias de los stores que usa la app.
 * Si Vite sirvió el módulo con `?t=…` (tras una recarga en caliente), un `import('/src/store/useKuraStore.ts')` sin
 * la marca crea un segundo store y los specs leerían un estado ajeno; aquí se importa la URL exacta que cargó la página.
 * Al enlazar apaga la pregunta «… quita los parámetros» (`askBeforeParamsLoss`): los recorridos preparan escenas llamando
 * acciones del store sobre primitivas y se quedarían esperando una respuesta. Con `{ preguntarParametros: true }` queda
 * encendida, como la ve el usuario: la usan los recorridos que prueban esa pregunta.
 * Antes de enlazar espera a que se vaya la portada de carga, que recibe los clics y se queda con la tecla Escape.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import type { Page } from '@playwright/test';
import { sinPortada } from './visor-helpers';

export async function enlazarStores(page: Page, opciones: { medicion?: boolean; preguntarParametros?: boolean } = {}): Promise<void> {
  await sinPortada(page);
  await page.evaluate(async ({ medicion, preguntar }) => {
    const w = window as any;
    const recursos = performance.getEntriesByType('resource').map((e) => e.name);
    const url = (patron: RegExp, respaldo: string) => {
      const hallados = recursos.filter((n) => patron.test(n));
      return hallados.length ? hallados[hallados.length - 1] : respaldo;
    };
    w.__s = (await import(/* @vite-ignore */ url(/\/useKuraStore\.ts/, '/src/store/useKuraStore.ts'))).useKuraStore;
    w.__s.setState({ askBeforeParamsLoss: preguntar });
    if (medicion) w.__m = (await import(/* @vite-ignore */ url(/\/measureStore\.ts/, '/src/store/measureStore.ts'))).useMeasureStore;
  }, { medicion: opciones.medicion === true, preguntar: opciones.preguntarParametros === true });
}
