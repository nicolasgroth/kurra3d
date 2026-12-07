/**
 * @file src/engine/__tests__/simplifyMeshoptTolerance.perf.test.ts
 * @description Variante pesada del caso «Por tolerancia» de `simplifyMeshopt.test.ts`: el mismo barrido compartido
 * (`expectToleranceSweep`, en `simplifyToleranceSweep.ts`) sobre un toro de 64 segmentos con seis tolerancias, incluidas
 * las finas 0,02 y 0,05 mm, que con 32 segmentos no reducen nada. Sale del `npm test` porque tardaba 25 s con la suite
 * completa (13 s aislado). Sin modelos externos.
 * Plazo del caso: 120 s, explícito en el `it` (el `testTimeout` global de 30 s cortaba antes que el umbral de tiempo).
 * Umbral de tiempo propio: 40 s, unas 3 veces lo medido aislado (13 s, 3 de dic de 2026); se mide con reloj de pared.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { expect, it } from 'vitest';
import { expectToleranceSweep } from './simplifyToleranceSweep';

/** Tiempo máximo del caso, en ms (unas 3 veces lo medido aislado, 13 s). */
const MAX_CASE_MS = 40_000;

it('Por tolerancia (toro de 64 segmentos): la desviación medida queda en o bajo la tolerancia, más tolerancia nunca deja más triángulos y el caso dura menos de 40 s', async () => {
  const t0 = performance.now();
  await expectToleranceSweep(64, [0.02, 0.05, 0.1, 0.2, 0.5, 1]);
  expect(performance.now() - t0).toBeLessThan(MAX_CASE_MS);
}, 120_000);
