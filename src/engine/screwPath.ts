/**
 * @file src/engine/screwPath.ts
 * @description Lo que hay que saber antes de creerle al enroscado medido: si el eje por el que se gira es el de la rosca, y si
 * hay algo del macho (una pared, un poste) en el espacio por el que gira la hembra. Las posiciones que se prueban son pocas:
 * las esquinas de una tuerca pueden pasar entre dos de ellas. Eje de la rosca: Z por el origen.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { aroundTurn, commonSpan, fitSmoothRing, isAround, levelsBetween, OFF_CENTER_MM, screwProfile, TOUCH_MM, type Span } from './screwProfile';
import { withWasmScope } from './wasmScope';

/** Alturas por avance con que se busca el centro del macho. */
const AXIS_LEVELS = 12;
/** Alturas donde se mide por fuera la hembra. */
const BODY_LEVELS = 9;
/** Lados del cilindro que recorre la hembra al girar. */
const PATH_SEGMENTS = 256;

/** Si las piezas se alcanzan en al menos medio avance a lo largo del eje y se cruzan a lo ancho. */
export function reachEachOther(male: Manifold, female: Manifold, leadMm: number): boolean {
  const [m, f] = [male.boundingBox(), female.boundingBox()];
  const common = (axis: 0 | 1 | 2) => Math.min(m.max[axis], f.max[axis]) - Math.max(m.min[axis], f.min[axis]);
  return common(2) >= leadMm / 2 && common(0) > 0 && common(1) > 0;
}

/** Si el macho está centrado en el eje a la altura de `span`: por su fondo o por su cresta, que en una rosca corta no da la vuelta. */
function isCentered(male: Manifold, female: Manifold, span: Span, leadMm: number): boolean {
  const step = leadMm / AXIS_LEVELS;
  const profile = screwProfile(male, female, levelsBetween(span, step));
  if (!isAround(profile, step, leadMm / 3)) return false;
  return [Math.min, Math.max].some((pick) => {
    const ring = fitSmoothRing(aroundTurn(profile, 'outer', pick), OFF_CENTER_MM);
    return ring !== null && ring.offsetSize <= OFF_CENTER_MM;
  });
}

/** Si el eje es el de una rosca de `male` rodeada por `female`: centrado al comienzo y al final del largo común. */
export function isThreadAxis(male: Manifold, female: Manifold, leadMm: number): boolean {
  const [from, to] = commonSpan(male, female);
  const size = Math.min(leadMm, to - from);
  return isCentered(male, female, [from, from + size], leadMm) && isCentered(male, female, [to - size, to], leadMm);
}

/**
 * Si no hay nada del macho en el cilindro que recorre la hembra por fuera (de su cara más angosta a `reachMm`, su punto más
 * lejano) mientras sube `travelMm`. Es un poco más de lo que ocupa de verdad: que haya algo no asegura un choque.
 */
export function isPathClear(wasm: ManifoldToplevel, male: Manifold, female: Manifold, reachMm: number, travelMm: number, toleranceMm3: number): boolean {
  const { min, max } = female.boundingBox();
  const [from, to] = [min[2] + TOUCH_MM, max[2] - TOUCH_MM];
  const levels = Array.from({ length: BODY_LEVELS }, (_, i) => from + ((to - from) * i) / (BODY_LEVELS - 1));
  const faces = screwProfile(male, female, levels).body.flat().filter(Number.isFinite);
  const narrowest = faces.reduce((a, b) => Math.min(a, b), Infinity);
  if (narrowest >= reachMm) return true;
  return withWasmScope((scope) => {
    const height = to + travelMm - from;
    const wide = scope.track(wasm.Manifold.cylinder(height, reachMm, reachMm, PATH_SEGMENTS));
    const narrow = scope.track(wasm.Manifold.cylinder(height, narrowest, narrowest, PATH_SEGMENTS));
    const path = scope.track(scope.track(wide.subtract(narrow)).translate([0, 0, from]));
    return scope.track(path.intersect(male)).volume() <= toleranceMm3;
  });
}
