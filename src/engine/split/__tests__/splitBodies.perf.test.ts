/**
 * @file src/engine/split/__tests__/splitBodies.perf.test.ts
 * @description Tiempo de `buildBodies` con un modelo generado con muchos fragmentos: rejilla de 4 × 2 celdas de 40 mm
 * con mallas refinadas (~19 000 triángulos por cuerpo principal) y, en cada celda par, hasta 6 placas que se funden en la
 * vecina, 6 cubos metidos en el cuerpo de su celda (se unen con él) y 6 astillas que se descartan. Comprueba el
 * resultado (8 piezas, sin fragmentos sueltos) y que tarde menos de `LIMIT_MS`.
 * Segundo caso: un cuerpo de más de 500 000 triángulos (una esfera) con fragmentos y astillas dentro de su caja, que
 * obligan a intersecarlo de verdad (las cajas se tocan); tope `BIG_LIMIT_MS`, unas 3 veces lo medido.
 * Solo corre con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/kura';
import type { EngineWarning } from '../../engineErrors';
import { initManifoldEngine } from '../../manifoldKernel';
import { buildBodies, type Cell } from '../splitBodies';

/** Holgado: en un equipo de desarrollo tarda del orden de un segundo. */
const LIMIT_MS = 15_000;
const S = 40;
/** Medido: de 1,0 a 1,5 s en un equipo de desarrollo (Windows, 4 corridas); unas 3 veces eso. */
const BIG_LIMIT_MS = 4_000;

/** Una malla con varias cáscaras sin unir (pueden solaparse). Libera `parts`. */
function shells(w: ManifoldToplevel, parts: Manifold[]): Manifold {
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
}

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
        cells.push({ cell: [i, j, 0], m: shells(w, parts) });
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

  it(`una esfera de más de 500 000 triángulos con fragmentos en su caja: menos de ${BIG_LIMIT_MS} ms`, async () => {
    const w = await initManifoldEngine();
    const cube = (min: Vec3, size: number) => w.Manifold.cube([size, size, size], false).translate(min);
    // Celda (0,0): esfera de radio 19 centrada en la celda (524 288 triángulos) y, en las 4 esquinas de arriba, un
    // cubo de 2 mm (8 mm³, fragmento) pegado a la cara X = 40 o Y = 40 y una astilla de 0,5 mm (se descarta). Todos
    // caen dentro de la caja de la esfera. Celdas (1,0) y (0,1): cubos llenos que reciben los fragmentos.
    const sphere = w.Manifold.sphere(19, 1024).translate([20, 20, 20]);
    const parts: Manifold[] = [sphere];
    for (const [x, y] of [[38, 0], [38, 38], [0, 38], [38, 19]] as const) {
      parts.push(cube([x, y, 38], 2));
      parts.push(cube([x === 38 ? 34 : 4, y === 38 ? 34 : y === 19 ? 19 : 4, 37], 0.5));
    }
    const cell0 = shells(w, parts);
    expect(cell0.numTri()).toBeGreaterThan(500_000);
    const cells: Array<{ cell: Cell; m: Manifold }> = [
      { cell: [0, 0, 0], m: cell0 },
      { cell: [1, 0, 0], m: cube([S, 0, 0], S) },
      { cell: [0, 1, 0], m: cube([0, S, 0], S) },
    ];
    const bounds = [[0, S, 2 * S], [0, S, 2 * S], [0, S]];
    const warnings: EngineWarning[] = [];
    const t0 = performance.now();
    const { bodies, cache } = buildBodies(w, cells, bounds, { minFragmentMm3: 2000, usable: [300, 300, 300], codeOf: (c) => c.join('') }, warnings);
    const ms = performance.now() - t0;
    try {
      (globalThis as unknown as { process: { stdout: { write(s: string): void } } }).process.stdout.write(`buildBodies (esfera): ${ms.toFixed(0)} ms
`);
      // La esfera, y los dos cubos con los fragmentos fundidos; las 4 astillas, descartadas enteras (no tocan la esfera)
      expect(bodies.size).toBe(3);
      expect(warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params).toEqual({ count: 4, volume: 0.5 });
      expect(warnings.some((x) => x.code === 'SPLIT_FRAGMENT_KEPT' || x.code === 'SPLIT_PIECES_OVERLAP')).toBe(false);
      expect(ms).toBeLessThan(BIG_LIMIT_MS);
    } finally {
      cache.dispose();
      for (const b of bodies.values()) b.m.delete();
    }
  }, 120_000);
});
