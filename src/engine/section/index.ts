/**
 * @file src/engine/section/index.ts
 * @description Vista de corte, camino B (contorno calculado): sección de una pieza ubicada con un plano, con sus
 * números (área neta, perímetro, contornos, si cierra), el relleno (null si no cierra) y el borde. Función pura, sin
 * store ni interfaz: la usan la capa de la tapa del visor, el comando `measure_section` del bus y el servidor MCP sin
 * la app. Ejes internos y mm.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { sectionFill, sectionNumbers, sectionOutline, type SectionNumbers } from './sectionAnalysis';
import type { SectionPlane } from './sectionPlane';
import { sliceMesh, type PlacedMesh } from './sliceMesh';

export * from './sectionPlane';
export type { PlacedMesh, SectionContour } from './sliceMesh';
export type { SectionNumbers } from './sectionAnalysis';

export interface ObjectSection extends SectionNumbers {
  /** Triángulos del relleno sobre el plano (x, y, z internos), o null si no hay sección o no cierra. */
  fill: Float32Array | null;
  /** Bordes de todos los contornos, en pares de puntos. */
  outline: Float32Array;
}

/** Sección de una pieza ubicada (posición, giro y escala aplicados) con el plano. */
export function sectionOfObject(obj: PlacedMesh, plane: SectionPlane): ObjectSection {
  const contours = sliceMesh(obj, plane);
  return { ...sectionNumbers(contours, plane), fill: sectionFill(contours, plane), outline: sectionOutline(contours) };
}
export { measureSection, type ObjectSectionReport, type SectionMeasureReport, type SectionTarget } from './measureSection';
