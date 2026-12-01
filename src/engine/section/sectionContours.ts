/**
 * @file src/engine/section/sectionContours.ts
 * @description Contornos de la sección de una pieza con la regla del plano sobre una cara: la pieza incluye sus
 * caras, así que un plano que coincide con una cara (o que pasa justo por vértices) mide la sección que la incluye.
 * Si algún vértice queda sobre el plano se corta dos veces, contando esos vértices de un lado y del otro, y se queda
 * la sección que cierra y, entre las que cierran, la de mayor área: un cubo de 20 mm mide 400 mm² tanto en su base
 * como en su tapa. Sin vértices sobre el plano (lo común) se corta una sola vez.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { sectionNumbers } from './sectionAnalysis';
import type { SectionPlane } from './sectionPlane';
import { sliceMesh, type PlacedMesh, type SectionContour } from './sliceMesh';

/** Contornos de la sección (ejes internos, mm) con la regla del plano sobre una cara. */
export function sectionContours(obj: PlacedMesh, plane: SectionPlane): SectionContour[] {
  const above = sliceMesh(obj, plane, 1);
  if (!above.onPlane) return above.contours;
  const below = sliceMesh(obj, plane, -1);
  const a = sectionNumbers(above.contours, plane);
  const b = sectionNumbers(below.contours, plane);
  if (a.closed !== b.closed) return a.closed ? above.contours : below.contours;
  return b.areaMm2 > a.areaMm2 + 1e-9 ? below.contours : above.contours;
}
