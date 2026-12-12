/**
 * @file src/engine/split/__tests__/splitShellUnion.perf.test.ts
 * @description Tiempo de la detección y la unión de cáscaras que se cruzan antes de dividir (`uniteCrossedShells`), para
 * fijar `SHELL_UNION_LIMITS` (criterio 7 de `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`): dos esferas solapadas con
 * unos 100 mil, 500 mil, 2 y 4 millones de triángulos en total, 50 y 500 cáscaras chicas solapadas en cadena, y
 * rejillas de n × n barras cruzadas (de 400 a 40 000 pares de cajas). Mide
 * sin tope y deja la tabla en la consola (`--silent=false`); el tope va donde pasa de 10 s y los casos bajo él deben
 * quedar por debajo. Solo corre con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { describe, expect, it } from 'vitest';
import { initManifoldEngine, meshDataToManifold } from '../../manifoldKernel';
import { SHELL_UNION_LIMITS } from '../../operationLimits';
import { uniteCrossedShells } from '../splitShellUnion';
import { barGrid, meshOfShells } from './crossedShellsFixtures';

const NO_LIMIT = { maxShells: Number.MAX_SAFE_INTEGER, maxTriangles: Number.MAX_SAFE_INTEGER, maxPairs: Number.MAX_SAFE_INTEGER };

/** Segmentos de una esfera para que tenga unos `tris` triángulos. */
function sphereWith(w: ManifoldToplevel, tris: number, at: [number, number, number]): Manifold {
  let n = Math.round(Math.sqrt(tris / 2));
  let s = w.Manifold.sphere(30, n);
  while (s.numTri() < tris * 0.9 && n < 4000) {
    s.delete();
    n = Math.round(n * 1.1);
    s = w.Manifold.sphere(30, n);
  }
  return s.translate(at);
}

/** Detección + unión de `shells` (una malla), en ms, con el número de triángulos y el aviso. */
function measure(w: ManifoldToplevel, shells: Manifold[], limits = NO_LIMIT) {
  const mesh = meshOfShells(shells.map((solid) => ({ solid })));
  for (const s of shells) s.delete();
  const source = meshDataToManifold(w, mesh);
  const tris = source.numTri();
  const t0 = performance.now();
  const r = uniteCrossedShells(w, source, { limits });
  const ms = performance.now() - t0;
  if (r.solid !== source) r.solid.delete();
  source.delete();
  return { tris, ms, code: r.warning?.code, reason: r.warning?.params.reason };
}

describe('Unión de cáscaras: tiempos para fijar el tope', () => {
  it('2 cáscaras de 100 mil a 4 millones de triángulos, 50 y 500 cáscaras chicas y rejillas de barras', async () => {
    const w = await initManifoldEngine();
    const rows: Array<{ caso: string; shells: number; pairs?: number; tris: number; ms: number; code?: string }> = [];
    for (const total of [100_000, 500_000, 2_000_000, 4_000_000]) {
      const r = measure(w, [sphereWith(w, total / 2, [0, 0, 0]), sphereWith(w, total / 2, [22, 12, 8])]);
      rows.push({ caso: `2 esferas, ~${total / 1000} mil`, shells: 2, ...r });
    }
    for (const n of [50, 500]) {
      const chain: Manifold[] = [];
      for (let i = 0; i < n; i++) chain.push(w.Manifold.sphere(5, 24).translate([(i % 50) * 8, Math.floor(i / 50) * 8, (i % 5) * 2]));
      rows.push({ caso: `${n} esferas chicas en cadena`, shells: n, ...measure(w, chain) });
    }
    // Rejillas de n barras en X cruzadas por n en Y: n² pares de cajas, cada uno una intersección exacta
    for (const n of [20, 50, 100, 150, 200]) {
      const grid = barGrid(w, n).map((s) => s.solid);
      rows.push({ caso: `rejilla ${n}×${n} barras (${n * n} pares)`, shells: 2 * n, pairs: n * n, ...measure(w, grid) });
    }
    console.info(`[unión de cáscaras] tiempos (detección + unión)\n${rows.map((r) => `  ${r.caso}: ${r.shells} cáscaras, ${r.tris} triángulos, `
      + `${Math.round(r.ms)} ms, ${r.code}`).join('\n')}`);
    // Bajo el tope vigente, cada caso se une en menos de 10 s
    for (const r of rows) {
      expect(r.code).toBe('SPLIT_SHELLS_UNITED');
      const under = r.shells <= SHELL_UNION_LIMITS.maxShells && r.tris <= SHELL_UNION_LIMITS.maxTriangles && (r.pairs ?? 1) <= SHELL_UNION_LIMITS.maxPairs;
      if (under) expect(r.ms).toBeLessThan(10_000);
    }
  }, 600_000);
});
