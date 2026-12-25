/**
 * @file e2e/visor-helpers.ts
 * @description Esperas comunes del visor 3D: enlaza `__r3f` (el estado de react-three-fiber) solo cuando el lienzo está
 * montado y sin la portada de carga encima, espera a que la cámara se detenga y la coloca sin que un encuadre en curso
 * la pise. Reemplazan a las pausas fijas: con el equipo cargado una pausa se queda corta y el clic cae en otro punto.
 * La dirección del módulo del visor se lee del código que sirve Vite y no de la lista de recursos del navegador, que
 * guarda 250 de los ~1700 pedidos de la carga: el módulo quedaba fuera al azar y «el visor no estaba montado».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, type Page } from '@playwright/test';

export type Punto = [number, number, number];

/** La portada de carga sigue encima cerca de un segundo después de que el motor está listo y recibe clics y Escape. */
export async function sinPortada(page: Page): Promise<void> {
  await expect(page.locator('.kura-splash-overlay')).toHaveCount(0, { timeout: 60_000 });
}

/** Deja en `window.__r3f` el estado del visor a la vista: con cámara, lienzo en la página, tamaño y controles. */
export async function enlazarVisor(page: Page): Promise<void> {
  await sinPortada(page);
  await expect.poll(() => page.evaluate(async () => {
    const w = window as any;
    const fuente = await (await fetch('/src/components/viewport/CameraController.tsx')).text();
    const url = fuente.match(/"([^"]*react-three_fiber[^"]*)"/)?.[1];
    if (!url) return 'sin el módulo de react-three-fiber';
    const { _roots } = await import(/* @vite-ignore */ url);
    for (const root of _roots.values()) {
      const st = root.store?.getState();
      if (st?.camera && st.controls && st.size.width > 0 && st.gl?.domElement?.isConnected) {
        w.__r3f = root.store;
        return 'montado';
      }
    }
    return 'sin montar';
  }), { message: 'el visor está montado', timeout: 30_000 }).toBe('montado');
}

/**
 * Espera a que la cámara se detenga: la misma vista durante 300 ms y 10 cuadros seguidos. Crear, importar o elegir una
 * vista la mueve con una animación que parte en el cuadro siguiente; mientras dura, un píxel calculado ya no vale.
 */
export async function camaraQuieta(page: Page): Promise<void> {
  const quieta = await page.evaluate(async () => {
    const lectura = () => {
      const { camera, size } = (window as any).__r3f.getState();
      return [...camera.position.toArray(), ...camera.quaternion.toArray(), camera.zoom, size.width, size.height]
        .map((n: number) => n.toFixed(4)).join();
    };
    const tope = performance.now() + 15_000;
    let previa = lectura();
    let desde = performance.now();
    let cuadros = 0;
    while (performance.now() < tope) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      const actual = lectura();
      if (actual !== previa) {
        previa = actual;
        desde = performance.now();
        cuadros = 0;
      } else cuadros += 1;
      if (cuadros >= 10 && performance.now() - desde >= 300) return true;
    }
    return false;
  });
  expect(quieta, 'la cámara se detiene').toBe(true);
}

/** Pone la cámara en `posicion` mirando a `mira` y vuelve cuando quedó ahí (con ningún encuadre pendiente que la mueva). */
export async function ponerCamara(page: Page, posicion: Punto, mira: Punto): Promise<void> {
  await camaraQuieta(page);
  // Los controles pueden corregir lo pedido (con la cama a la vista no se baja del horizonte): cuenta lo que dejaron.
  const puesta = await page.evaluate(([c, m]) => {
    const st = (window as any).__r3f.getState();
    st.camera.position.set(c[0], c[1], c[2]);
    st.controls.target.set(m[0], m[1], m[2]);
    st.camera.lookAt(m[0], m[1], m[2]);
    st.controls.update();
    st.camera.updateMatrixWorld();
    return st.camera.position.toArray() as number[];
  }, [posicion, mira] as const);
  await camaraQuieta(page);
  const lejos = await page.evaluate((c) => {
    const p = (window as any).__r3f.getState().camera.position;
    return Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]);
  }, puesta);
  expect(lejos, 'la cámara queda en la vista pedida').toBeLessThan(1);
}
