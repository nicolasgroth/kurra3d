/**
 * @file src/engine/sectionParts.ts
 * @description Una sección plana de un sólido, separada en sus partes: cada pedazo que no toca a los demás, con su área y su
 * caja para descartar rápido lo que no se cruza.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CrossSection } from 'manifold-3d';
import type { Pt } from './drainSpot';
import { scopedHandles } from './scopedHandles';

export interface SectionPart {
  region: CrossSection;
  /** Área (mm²). */
  area: number;
  min: Pt;
  max: Pt;
}

type Box = Pick<SectionPart, 'min' | 'max'>;

export const boxesApart = (a: Box, b: Box): boolean =>
  a.max[0] <= b.min[0] || b.max[0] <= a.min[0] || a.max[1] <= b.min[1] || b.max[1] <= a.min[1];

/** Si dos partes comparten área. */
export const overlap = (a: Pick<SectionPart, 'region' | 'min' | 'max'>, b: Pick<SectionPart, 'region' | 'min' | 'max'>): boolean =>
  !boxesApart(a, b) && scopedHandles((own) => own(a.region.intersect(b.region)).area() > 0);

/** Las partes de `section` de al menos `minArea` mm². Son de quien las recibe; `section` sigue siendo de quien la dio. */
export function partsOf(section: CrossSection, minArea: number): SectionPart[] {
  return scopedHandles((own, hand) => {
    const out: SectionPart[] = [];
    const regions = section.decompose();
    const areas = regions.map((region) => region.area());
    regions.forEach((region, i) => (areas[i] < minArea ? own(region) : hand(region)));
    regions.forEach((region, i) => {
      if (areas[i] < minArea) return;
      const { min, max } = region.bounds();
      out.push({ region, area: areas[i], min: [min[0], min[1]], max: [max[0], max[1]] });
    });
    return out;
  });
}

export function releaseParts(parts: readonly SectionPart[]): void {
  for (const { region } of parts) region.delete();
}
