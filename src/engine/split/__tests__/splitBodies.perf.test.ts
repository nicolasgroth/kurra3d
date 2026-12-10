/**
 * @file src/engine/split/__tests__/splitBodies.perf.test.ts
 * @description Tiempo de `buildBodies` con un modelo generado con muchos fragmentos: rejilla de 4 × 2 celdas de 40 mm
 * con mallas refinadas (~19 000 triángulos por cuerpo principal) y, en cada celda par, hasta 6 placas que se funden en la
 * vecina, 6 cubos metidos en el cuerpo de su celda (se unen con él) y 6 astillas que se descartan. Comprueba el
 * resultado (8 piezas, sin fragmentos sueltos) y que tarde menos de `LIMIT_MS`. Solo corre con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/kura';
import type { EngineWarning } from '../../engineErrors';
import { initManifoldEngine } from '../../manifoldKernel';
import { buildBodies, type Cell } from '../splitBodies';

/** Holgado: en un equipo de desarrollo tarda del orden de un segundo. */
const LIMIT_MS = 15_000;
const S = 40;

describe('buildBodies: rendimiento con muchos fragmentos', () => {
  it(`8 celdas, 66 fragmentos: menos de ${LIMIT_MS} ms`, async () => {
    const w = await initManifoldEngine();
    const box = (min: Vec3, max: Vec3, refine = 1) => {
      const c = w.Manifold.cube([max[0] - min[0], max[1] - min[1], max[2] - min[2]], false);
      const r = refine > 1 ? c.refine(refine) : c;
      if (r !== c) c.delete();
      const t = r.translate(min);
      r.delete();
      return t;
    };
    /** Una malla con varias cáscaras sin unir (pueden solaparse). Libera `parts`. */
    const shells = (parts: Manifold[]) => {
      const pos: number[] = [];
      const tri: number[] = [];
      for (const p of parts) {
        const g = p.getMesh();
        const n0 = pos.length / 3;
        for (let v = 0; v < g.vertProperties.length; v += g.numProp) pos.push(g.vertProperties[v], g.vertProperties[v + 1], g.vertProperties[v + 2]);
        for (const t of g.triVerts) tri.push(t + n0);
        p.delete();
      }
      return new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: Float32Array.from(pos), triVerts: Uint32Array.from(tri) }));
    };
    const cells: Array<{ cell: Cell; m: Manifold }> = [];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 2; j++) {
        const x0 = i * S;
        const y0 = j * S;
        const parts: Manifold[] = [];
        if (i % 2 === 1) {
          // Celda impar: cubo lleno (recibe las placas de sus vecinas)
          parts.push(box([x0, y0, 0], [x0 + S, y0 + S, S], 40));
        } else {
          // Celda par: cuerpo con un borde libre de 2 mm en Y para las placas, que tocan las caras en X
          parts.push(box([x0, y0 + 2, 0], [x0 + S, y0 + S, S], 40));
          for (let k = 0; k < 6; k++) {
            const z = 2 + 6 * k;
            const xf = k % 2 === 0 ? x0 + S - 4 : x0;
            if (xf === 0) continue;
            parts.push(box([xf, y0 + 0.5, z], [xf + 4, y0 + 1.5, z + 4]));
          }
          for (let k = 0; k < 6; k++) parts.push(box([x0 + 5 + 5 * k, y0 + 10, 10], [x0 + 8 + 5 * k, y0 + 13, 13]));
          for (let k = 0; k < 6; k++) parts.push(box([x0 + 5 + 5 * k, y0 + 0.6, 30], [x0 + 5.5 + 5 * k, y0 + 1.1, 30.5]));
        }
        cells.push({ cell: [i, j, 0], m: shells(parts) });
      }
    }
    const bounds = [[0, S, 2 * S, 3 * S, 4 * S], [0, S, 2 * S], [0, S]];
    const warnings: EngineWarning[] = [];
    const t0 = performance.now();
    const { bodies, cache } = buildBodies(w, cells, bounds, { minFragmentMm3: 2000, usable: [300, 300, 300], codeOf: (c) => c.join('') }, warnings);
    const ms = performance.now() - t0;
    try {
      (globalThis as unknown as { process: { stdout: { write(s: string): void } } }).process.stdout.write(`buildBodies: ${ms.toFixed(0)} ms, ${bodies.size} piezas\n`);
      expect(bodies.size).toBe(8);
      expect(warnings.some((x) => x.code === 'SPLIT_FRAGMENT_KEPT')).toBe(false);
      expect(warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params.count).toBe(24);
      expect(warnings.filter((x) => x.code === 'SPLIT_FRAGMENT_MERGED').length).toBeGreaterThan(0);
      expect(ms).toBeLessThan(LIMIT_MS);
    } finally {
      cache.dispose();
      for (const b of bodies.values()) b.m.delete();
    }
  }, 120_000);
});
