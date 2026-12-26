/**
 * @file src/engine/drainSplinters.ts
 * @description Astillas que deja el orificio de drenaje: al restar un cilindro de una malla con caras casi tangentes a él
 * quedan pedacitos sueltos, de centésimas de mm³. Se botan esos y solo esos: un cuerpo chico que la pieza ya traía sigue.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Box, Manifold } from 'manifold-3d';
import { scopedHandles } from './scopedHandles';

/** Cuánto puede salirse de su caja (mm) un cuerpo que ya estaba, al simplificar la malla. */
const SAME_BOX_MM = 0.01;

const holds = (outer: Box, inner: Box): boolean =>
  outer.min.every((v, k) => v - SAME_BOX_MM <= inner.min[k]) && outer.max.every((v, k) => v + SAME_BOX_MM >= inner.max[k]);

/**
 * Dice si un cuerpo de la pieza perforada es una astilla: material de menos de `limitMm3` que no viene de un cuerpo chico
 * de `closed` (la pieza sin perforar).
 */
export function splinterTest(closed: Manifold, limitMm3: number): (part: Manifold) => boolean {
  const isSmall = (part: Manifold) => part.volume() > 0 && part.volume() < limitMm3;
  const before = scopedHandles((own) => closed.decompose().map((p) => own(p)).filter(isSmall).map((p) => p.boundingBox()));
  return (part) => isSmall(part) && !before.some((box) => holds(box, part.boundingBox()));
}
