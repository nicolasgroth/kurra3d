/**
 * @file scripts/brandVersionInHtml.ts
 * @description Plugin de Vite: pone el número de versión en el título de `index.html`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Plugin } from 'vite';
import { BRAND } from '../src/brand.ts';

/** El título de `index.html` (lo que se ve antes de cargar la app) lleva la versión de `src/brand.ts`, también en desarrollo. */
export const brandVersionInHtml = (): Plugin => ({
  name: 'kura-brand-version',
  transformIndexHtml: (html) => html.replaceAll('%KURA_VERSION%', BRAND.version),
});
