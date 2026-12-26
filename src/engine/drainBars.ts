/**
 * @file src/engine/drainBars.ts
 * @description Cuánta sección le queda a una barra acostada (el larguero de un trineo, un brazo) que el orificio cruza de lado:
 * se mide perpendicular a la barra, que es por donde se partiría. Las secciones horizontales (`drainSections.ts`) ven las
 * columnas y las patas, pero a una barra la miran a lo largo. Un orificio ancho en el piso de una caja se ve igual, así que
 * se distingue por la forma de lo que atraviesa.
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
/** Lo que atraviesa el orificio es una barra si mide al menos estas veces su ancho; más corto es el piso de la pieza. */
const BAR_LENGTH = 2.5;

/** `leftShare`: la parte de su sección que queda; 1 si no cruza ninguna barra o pierde poco. */
export interface BarEffect { leftShare: number; isFloor: boolean }

/** Lo que `bore`, sumado a los ya hechos (`earlier`), le deja a la barra que cruza. `body`: la pieza sin orificios. */
export function barLeft(wasm: ManifoldToplevel, body: Manifold, bore: DrainBore, earlier: readonly DrainBore[], bottomZ: number, wallMm: number): BarEffect {
  const aside = bore.radiusMm + wallMm;
  let least = 1, along = 0;
  for (let k = 0; k < DIRECTIONS; k++) {
    const angle = (Math.PI * k) / DIRECTIONS;
    const share = scopedHandles((own) => {
      // La dirección `k` queda como eje Z y la altura como −X: cortar en Z = d es cortar la barra a `d` del orificio.
      const centered = own(body.translate([-bore.at[0], -bore.at[1], 0]));
      const lying = own(own(centered.rotate([0, 0, (-180 * k) / DIRECTIONS])).rotate([0, -90, 0]));
      const cutAt = (d: number): SectionPart[] => {
        const parts = partsOf(own(lying.slice(d)), MIN_AREA_MM2);
        for (const { region } of parts) own(region);
        return parts;
      };
      const slots = [bore, ...earlier].flatMap((b) => {
        const x = b.at[0] - bore.at[0], y = b.at[1] - bore.at[1];
        const ahead = x * Math.cos(angle) + y * Math.sin(angle), side = y * Math.cos(angle) - x * Math.sin(angle);
        if (Math.abs(ahead) >= b.radiusMm) return [];
        const half = Math.sqrt(b.radiusMm ** 2 - ahead ** 2), from = Math.max(b.startZ, bottomZ - 1);
        return [own(own(wasm.CrossSection.square([b.topZ - from, 2 * half])).translate([-b.topZ, side - half]))];
      });
      let left = 1;
      for (const part of cutAt(0)) {
        const share = slots.reduce((rest, slot) => own(rest.subtract(slot)), part.region).area() / part.area;
        if (share >= Math.min(left, NOTICED_LEFT)) continue;
        const goesOn = (d: number) => cutAt(d).filter((s) => overlap(s, part)).reduce((sum, s) => sum + s.area, 0) >= SAME_BAR * part.area;
        if (goesOn(-aside) && goesOn(aside)) left = share;
      }
      return left;
    });
    if (share < least) [least, along] = [share, angle];
  }
  return { leftShare: least, isFloor: least < 1 && isFloorAt(wasm, body, bore, along, bottomZ) };
}

/** Si lo que atraviesa `bore` no es una barra en la dirección `along` (radianes), sino un piso. */
function isFloorAt(wasm: ManifoldToplevel, body: Manifold, bore: DrainBore, along: number, bottomZ: number): boolean {
  return scopedHandles((own) => {
    const z = (Math.max(bore.startZ, bottomZ) + bore.floorZ) / 2;
    const disc = own(own(wasm.CrossSection.circle(bore.radiusMm, 32)).translate(bore.at));
    const [x, y] = bore.at, r = bore.radiusMm;
    const parts = partsOf(own(body.slice(z)), MIN_AREA_MM2);
    for (const { region } of parts) own(region);
    return parts.filter((part) => overlap(part, { region: disc, min: [x - r, y - r], max: [x + r, y + r] })).every(({ region }) => {
      const { min, max } = own(region.rotate((-180 * along) / Math.PI)).bounds();
      return max[0] - min[0] < BAR_LENGTH * (max[1] - min[1]);
    });
  });
}
