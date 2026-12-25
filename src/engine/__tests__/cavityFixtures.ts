/**
 * @file src/engine/__tests__/cavityFixtures.ts
 * @description Mallas con muchos huecos para probar el reparto (`../cavityAssignment.ts`): dos esferas encimadas sin unir.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../../types/kura';
import { concat } from '../split/__tests__/crossedShellsFixtures';

const BALL_RADIUS = 40;

/** Dos esferas de `segments` lados, corridas 0,7 mm, con cubos huecos de `sizeMm` centrados en `at` (relativo a cada una). */
function twoBalls(w: ManifoldToplevel, segments: number, sizeMm: number, at: Vec3[]): MeshData {
  const own: Manifold[] = [];
  const placed = (m: Manifold, by: Vec3): Manifold => {
    const moved = m.translate(by);
    own.push(m, moved);
    return moved;
  };
  try {
    return concat([0, 0.7].flatMap((dx) => [
      { m: placed(w.Manifold.sphere(BALL_RADIUS, segments), [dx, 0, 0]) },
      ...at.map(([x, y, z]) => ({ m: placed(w.Manifold.cube([sizeMm, sizeMm, sizeMm], true), [x + dx, y, z]), flip: true })),
    ]));
  } finally {
    for (const m of own) m.delete();
  }
}

/** Cada esfera con `perBall` huecos dentro (hasta 32); los de una se cruzan con los de la otra. */
export const ballsWithHoles = (w: ManifoldToplevel, segments: number, perBall: number): MeshData =>
  twoBalls(w, segments, 6, Array.from({ length: perBall }, (_, k): Vec3 => [9 * ((k % 4) - 1.5), 9 * (((k >> 2) % 4) - 1.5), 9 * ((k >> 4) - 0.5)]));

/** `count` huecos en total sobre la superficie: una esquina dentro de las dos esferas y el resto afuera. */
export const surfacePockets = (w: ManifoldToplevel, segments: number, count: number): MeshData =>
  twoBalls(w, segments, 3, Array.from({ length: count / 2 }, (_, k): Vec3 => {
    const turn = Math.PI / 4 + ((k % 6) - 2.5) * 0.12, up = Math.PI / 5 + (Math.floor(k / 6) - 2.5) * 0.12;
    return [Math.cos(up) * Math.cos(turn), Math.cos(up) * Math.sin(turn), Math.sin(up)].map((c) => c * (BALL_RADIUS + 0.5)) as Vec3;
  }));
