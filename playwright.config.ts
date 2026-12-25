/**
 * @file playwright.config.ts
 * @description Configuración mínima de las pruebas e2e (`npm run test:e2e`): Chromium, specs en `e2e/`.
 * Si viene `KURA_URL` usa esa web; si no, levanta Vite en 127.0.0.1:5290 y lo publica en `KURA_URL`
 * para los specs (que leen esa variable). Ventana 1280×720 (la de los specs, que usan coordenadas de pantalla).
 * Los recorridos de formas experimentales de Dividir y el de Detallar corren con su módulo encendido (`EXPERIMENTAL_SPECS`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { defineConfig, devices } from '@playwright/test';
import { modulesStorageState } from './e2e/modulesStorageState';

const PORT = 5290;
const external = Boolean(process.env.KURA_URL);
process.env.KURA_URL ??= `http://127.0.0.1:${PORT}/`;

/**
 * Recorridos de formas de Dividir que son módulos experimentales (apagados por defecto): corren en un proyecto propio
 * que abre la app con ese módulo encendido en la preferencia de este equipo (`kura3d-modules` en `localStorage`, como
 * lo deja Ajustes › Módulos), sin tocar el spec. El resto de los recorridos ve los valores por defecto.
 */
const EXPERIMENTAL_SPECS: Record<string, readonly string[]> = {
  'dividir-manual.spec.ts': ['kura.split-manual'],
  'dividir-partes.spec.ts': ['kura.split-natural'],
  'dividir-zonas.spec.ts': ['kura.split-zones'],
  'dividir-zonas-abiertas.spec.ts': ['kura.split-zones'],
  'detallar.spec.ts': ['kura.detail'],
  'qa33-defectos-reales.spec.ts': ['kura.detail'],
  'qa35-detalles-chicos.spec.ts': ['kura.split-zones'],
};

export default defineConfig({
  testDir: './e2e',
  // El generador de capturas de la documentación (e2e/docs/) tiene su propia config: `npm run docs:capturas`.
  testIgnore: ['docs/**'],
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: '.eval-tmp/playwright-results',
  use: {
    baseURL: process.env.KURA_URL,
    // Sin preferencia guardada la app sigue el idioma del navegador: los specs en español lo fijan aquí.
    locale: 'es-CL',
    trace: 'retain-on-failure',
  },
  projects: [
    // El `testIgnore` de un proyecto reemplaza al general: `docs/**` va también aquí.
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: ['docs/**', ...Object.keys(EXPERIMENTAL_SPECS)] },
    ...Object.entries(EXPERIMENTAL_SPECS).map(([spec, modules]) => ({
      name: `chromium:${spec.replace(/\.spec\.ts$/, '')}`,
      testMatch: spec,
      use: { ...devices['Desktop Chrome'], storageState: modulesStorageState(process.env.KURA_URL!, modules) },
    })),
  ],
  webServer: external
    ? undefined
    : {
        command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
        url: `http://127.0.0.1:${PORT}/`,
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
