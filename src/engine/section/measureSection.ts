/**
 * @file src/engine/section/measureSection.ts
 * @description Medición de la Vista de corte por pieza (lo que responden `measure_section` y
 * `kura_measure_section`, con o sin la app): área neta, perímetro, contornos, contornos abiertos, si la sección
 * cierra y si la malla tiene cuerpos solapados, más el plano en ejes del usuario. Solo lectura: no cambia ninguna
 * malla. Valores redondeados a 0,01.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { sectionAxisUser, sectionPlaneOf, type SectionOrientation, type SectionViewSpec } from './sectionPlane';
import { sectionNumbers } from './sectionAnalysis';
import { sectionContours } from './sectionContours';
import type { PlacedMesh } from './sliceMesh';

/** Pieza a medir: identidad y malla ubicada. */
export interface SectionTarget extends PlacedMesh {
  id: string;
  name: string;
}

export interface ObjectSectionReport {
  id: string;
  name: string;
  areaMm2: number;
  perimeterMm: number;
  contours: number;
  openContours: number;
  /** Hay sección y todos sus contornos cierran. */
  closed: boolean;
  /** La malla tiene cuerpos que se solapan: el área no es exacta (unir sus partes lo corrige). */
  overlapping: boolean;
}

export interface SectionMeasureReport {
  plane: { orientation: SectionOrientation; positionMm: number; tiltDeg: number; turnDeg: number; axis: Vec3 };
  /** Una entrada por pieza medida, en el orden recibido (las que el plano no toca traen 0 contornos). */
  objects: ObjectSectionReport[];
  totalAreaMm2: number;
}

const round2 = (v: number) => Math.round(v * 100) / 100 + 0;

/** Mide la sección de cada pieza con el plano pedido. */
export function measureSection(targets: readonly SectionTarget[], spec: SectionViewSpec): SectionMeasureReport {
  const plane = sectionPlaneOf(spec);
  const objects = targets.map((target): ObjectSectionReport => {
    const n = sectionNumbers(sectionContours(target, plane), plane);
    return {
      id: target.id,
      name: target.name,
      areaMm2: round2(n.areaMm2),
      perimeterMm: round2(n.perimeterMm),
      contours: n.contours,
      openContours: n.openContours,
      closed: n.closed,
      overlapping: n.overlapping,
    };
  });
  const axis = sectionAxisUser(spec.orientation, spec.tiltDeg, spec.turnDeg).map((v) => Math.round(v * 1e6) / 1e6 + 0) as Vec3;
  return {
    plane: { orientation: spec.orientation, positionMm: spec.positionMm, tiltDeg: spec.tiltDeg, turnDeg: spec.turnDeg, axis },
    objects,
    totalAreaMm2: round2(objects.reduce((sum, o) => sum + o.areaMm2, 0)),
  };
}
