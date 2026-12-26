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

import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import type { DrainBore } from './drainSections';
import { scopedHandles } from './scopedHandles';
import { overlap, partsOf, type SectionPart } from './sectionParts';
import type { Pt } from './drainSpot';

/** Direcciones en que se busca la barra (en media vuelta). */
const DIRECTIONS = 8;
/** Con más que esto no se avisa: en una pieza chica el orificio siempre se lleva algo del contorno. */
const NOTICED_LEFT = 0.8;
/** Es una barra si a los dos lados del orificio sigue con al menos esta parte de su sección. */
const SAME_BAR = 0.6;
const MIN_AREA_MM2 = 0.05;
/** Lo que atraviesa el orificio es una barra si, con el ancho que tiene ahí, sigue al menos estas veces ese ancho; si no, un piso. */
const BAR_LENGTH = 3;
/** Y si ese ancho es menor que estas paredes; más ancho, ahuecado es una caja: lo que pierde es su piso. */
const BAR_WALLS = 10;
/** Largo (mm) del tramo donde se mide ese ancho. */
const WIDTH_STRIP_MM = 0.5;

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
      const slotsOf = (bores: readonly DrainBore[]) => bores.flatMap((b) => {
        const x = b.at[0] - bore.at[0], y = b.at[1] - bore.at[1];
        const ahead = x * Math.cos(angle) + y * Math.sin(angle), side = y * Math.cos(angle) - x * Math.sin(angle);
        if (Math.abs(ahead) >= b.radiusMm) return [];
        const half = Math.sqrt(b.radiusMm ** 2 - ahead ** 2), from = Math.max(b.startZ, bottomZ - 1);
        return [own(own(wasm.CrossSection.square([b.topZ - from, 2 * half])).translate([-b.topZ, side - half]))];
      });
      const areaLeft = (from: CrossSection, slots: readonly CrossSection[]) => slots.reduce((rest, slot) => own(rest.subtract(slot)), from).area();
      const mine = slotsOf([bore]), all = [...mine, ...slotsOf(earlier)];
      let left = 1;
      for (const part of cutAt(0)) {
        // Lo que otro orificio le quitó a una parte que este no toca no es de este.
        if (areaLeft(part.region, mine) === part.area) continue;
        const share = areaLeft(part.region, all) / part.area;
        if (share >= Math.min(left, NOTICED_LEFT)) continue;
        const goesOn = (d: number) => cutAt(d).filter((s) => overlap(s, part)).reduce((sum, s) => sum + s.area, 0) >= SAME_BAR * part.area;
        if (goesOn(-aside) && goesOn(aside)) left = share;
      }
      return left;
    });
    if (share < least) [least, along] = [share, angle];
  }
  return { leftShare: least, isFloor: least < 1 && isFloorAt(wasm, body, bore, along, bottomZ, wallMm) };
}

/**
 * Si lo que atraviesa `bore` no es una barra en la dirección `along` (radianes), sino un piso. Se mide solo lo que sigue con
 * el ancho que hay en el orificio: un larguero unido a otros por travesaños sigue siendo una barra.
 */
function isFloorAt(wasm: ManifoldToplevel, body: Manifold, bore: DrainBore, along: number, bottomZ: number, wallMm: number): boolean {
  return scopedHandles((own) => {
    const r = bore.radiusMm;
    const disc = { region: own(wasm.CrossSection.circle(r, 32)), min: [-r, -r] as Pt, max: [r, r] as Pt };
    /** Lo que ocupa, con el orificio en el origen, la parte de `section` que él atraviesa. */
    const crossed = (section: CrossSection) => {
      const parts = partsOf(section, MIN_AREA_MM2);
      for (const { region } of parts) own(region);
      const hit = parts.filter((part) => overlap(part, disc));
      return { min: [0, 1].map((k) => Math.min(0, ...hit.map((p) => p.min[k]))), max: [0, 1].map((k) => Math.max(0, ...hit.map((p) => p.max[k]))) };
    };
    const z = (Math.max(bore.startZ, bottomZ) + bore.floorZ) / 2;
    const lying = own(own(own(body.slice(z)).translate([-bore.at[0], -bore.at[1]])).rotate((-180 * along) / Math.PI));
    const { min, max } = lying.bounds();
    const reach = Math.max(-min[0], -min[1], max[0], max[1]);
    const strip = own(wasm.CrossSection.square([WIDTH_STRIP_MM, 2 * reach], true));
    const here = crossed(own(lying.intersect(strip)));
    const width = here.max[1] - here.min[1];
    if (width >= BAR_WALLS * wallMm) return true;
    const band = own(own(wasm.CrossSection.square([2 * reach, width])).translate([-reach, here.min[1]]));
    const run = crossed(own(lying.intersect(band)));
    return run.max[0] - run.min[0] < BAR_LENGTH * width;
  });
}
