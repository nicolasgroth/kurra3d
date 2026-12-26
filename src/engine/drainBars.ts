/**
 * @file src/engine/drainBars.ts
 * @description Cuánta sección le queda a una barra acostada (el larguero de un trineo, un brazo) que el orificio cruza de lado:
 * se mide perpendicular a la barra, que es por donde se partiría. Las secciones horizontales (`drainSections.ts`) ven las
 * columnas y las patas, pero a una barra la miran a lo largo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { DrainBore } from './drainSections';
import { scopedHandles } from './scopedHandles';
import { overlap, partsOf, type SectionPart } from './sectionParts';

/** Direcciones en que se busca la barra (en media vuelta). */
const DIRECTIONS = 8;
/** Con más que esto no se avisa: en una pieza chica el orificio siempre se lleva algo del contorno. */
const NOTICED_LEFT = 0.8;
/** Es una barra si a los dos lados del orificio sigue con al menos esta parte de su sección. */
const SAME_BAR = 0.6;
const MIN_AREA_MM2 = 0.05;

/** La parte de su sección que le queda a la barra que cruza `bore`; 1 si no cruza ninguna o pierde poco. */
export function barLeft(wasm: ManifoldToplevel, body: Manifold, bore: DrainBore, bottomZ: number, wallMm: number): number {
  const from = Math.max(bore.startZ, bottomZ - 1), r = bore.radiusMm;
  const aside = r + wallMm;
  let least = 1;
  for (let k = 0; k < DIRECTIONS; k++) {
    least = Math.min(least, scopedHandles((own) => {
      // La dirección `k` queda como eje Z y la altura como −X: cortar en Z = d es cortar la barra a `d` del orificio.
      const centered = own(body.translate([-bore.at[0], -bore.at[1], 0]));
      const lying = own(own(centered.rotate([0, 0, (-180 * k) / DIRECTIONS])).rotate([0, -90, 0]));
      const cutAt = (d: number): SectionPart[] => {
        const parts = partsOf(own(lying.slice(d)), MIN_AREA_MM2);
        for (const { region } of parts) own(region);
        return parts;
      };
      const slot = own(own(wasm.CrossSection.square([bore.topZ - from, 2 * r])).translate([-bore.topZ, -r]));
      let left = 1;
      for (const part of cutAt(0)) {
        const share = own(part.region.subtract(slot)).area() / part.area;
        if (share >= Math.min(left, NOTICED_LEFT)) continue;
        const goesOn = (d: number) => cutAt(d).filter((s) => overlap(s, part)).reduce((sum, s) => sum + s.area, 0) >= SAME_BAR * part.area;
        if (goesOn(-aside) && goesOn(aside)) left = share;
      }
      return left;
    }));
  }
  return least;
}
