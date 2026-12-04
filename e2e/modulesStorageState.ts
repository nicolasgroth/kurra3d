/**
 * @file e2e/modulesStorageState.ts
 * @description Estado inicial del navegador para correr un recorrido con módulos experimentales encendidos: la
 * preferencia `kura3d-modules` en el `localStorage` del origen de la app, igual que la deja Ajustes › Módulos. Lo usan
 * las configuraciones de Playwright (`playwright.config.ts` y `playwright.docs.config.ts`) para los recorridos de las
 * formas experimentales de Dividir, sin editar esos specs.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** `storageState` de Playwright con los módulos `modules` encendidos para la app servida en `url`. */
export function modulesStorageState(url: string, modules: readonly string[]) {
  return {
    cookies: [],
    origins: [{
      origin: new URL(url).origin,
      localStorage: [{ name: 'kura3d-modules', value: JSON.stringify(Object.fromEntries(modules.map((id) => [id, true]))) }],
    }],
  };
}
