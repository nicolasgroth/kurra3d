/**
 * @file src/engine/drainPools.ts
 * @description Qué parte de un hueco no se vacía por su orificio de drenaje: si el hueco baja por varias patas, lo que hay en
 * las otras no puede llegar a él. Se sube por el hueco de sección en sección: una zona se vacía si el orificio la toca o si
 * descansa sobre una que se vacía; las que solo se juntan con él más arriba son charcos, llenos hasta esa altura.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { DrainBore } from './drainSections';
import { scopedHandles } from './scopedHandles';
import { overlap, partsOf, releaseParts, type SectionPart } from './sectionParts';

/** Separación entre secciones (mm; en un hueco alto, más), y cuántas a lo más. */
const LEVEL_STEP_MM = 0.5;
const MAX_LEVELS = 80;
/** Separación a la altura del orificio (mm): el hueco de una base delgada mide menos de 1 mm de alto y une todo lo demás. */
const FINE_STEP_MM = 0.1;
/**
 * Repaso cuando parece quedar algo: un hueco delgado e inclinado (la base de una copa apoyada de canto) corre de una sección
 * a la otra más que su propio ancho, y con secciones separadas parece cortado.
 */
const REVIEW_STEP_MM = 0.3;
const MAX_REVIEW_LEVELS = 300;
/** Sección menor (mm²) por la que ya no baja nada: un canal de unos 0,8 mm de diámetro, o ruido de la rejilla. */
const MIN_PASSAGE_MM2 = 0.5;
/**
 * Separación (mm) hasta la que dos partes de una sección son la misma, y a lo más esta fracción del espesor: en un hueco de
 * menos de 1 mm la rejilla deja columnitas que lo muestran como una fila de islas.
 */
const SAME_PART_MM = 1.2;
const SAME_PART_WALLS = 0.6;
/** Un charco menor que esto (mm³, cerca de una gota) no se cuenta. */
const MIN_POOL_MM3 = 50;

/** Lo que no se vacía: cuántas zonas y cuánto suman (mm³). */
export interface Pools { count: number; volumeMm3: number }

/** Una zona del hueco a cierta altura. `volume`: lo que junta hasta ahí si no se vacía. */
interface Zone { part: SectionPart; drained: boolean; volume: number; counted: boolean }

/** Los charcos que deja `bore` en `cavity` (los dos en el marco de impresión). */
export function poolsLeft(wasm: ManifoldToplevel, cavity: Manifold, bore: DrainBore, wallMm: number): Pools {
  const { min, max } = cavity.boundingBox();
  const tall = max[2] - min[2];
  const step = Math.max(LEVEL_STEP_MM, tall / MAX_LEVELS), fine = Math.max(REVIEW_STEP_MM, tall / MAX_REVIEW_LEVELS);
  const reach = Math.min(SAME_PART_MM, SAME_PART_WALLS * wallMm) / 2;
  const found = poolsAt(wasm, cavity, bore, step, reach);
  return found.count > 0 && fine < step ? poolsAt(wasm, cavity, bore, fine, reach) : found;
}

/** Las partes del hueco a la altura `z`, juntas las que separa menos de dos veces `reach`. */
const sectionAt = (cavity: Manifold, z: number, reach: number): SectionPart[] =>
  scopedHandles((own) => partsOf(own(own(own(cavity.slice(z)).offset(reach, 'Square')).offset(-reach, 'Square')), MIN_PASSAGE_MM2));

function poolsAt(wasm: ManifoldToplevel, cavity: Manifold, bore: DrainBore, step: number, reach: number): Pools {
  const box = cavity.boundingBox();
  const pools: number[] = [];
  let below: Zone[] = [];
  const close = (zone: Zone) => {
    if (!zone.drained && !zone.counted && zone.volume >= MIN_POOL_MM3) pools.push(zone.volume);
    zone.counted = true;
  };
  try {
    scopedHandles((own) => {
      const disc = own(own(wasm.CrossSection.circle(bore.radiusMm, 32)).translate(bore.at));
      const [x, y] = bore.at, r = bore.radiusMm;
      const mouth = { region: disc, min: [x - r, y - r] as [number, number], max: [x + r, y + r] as [number, number] };
      let height = 0;
      for (let from = box.min[2]; from + 1e-6 < box.max[2]; from += height) {
        height = Math.min(from < bore.topZ + LEVEL_STEP_MM ? FINE_STEP_MM : step, box.max[2] - from);
        const z = from + height / 2;
        const now: Zone[] = sectionAt(cavity, z, reach).map((part) => ({ part, drained: false, volume: part.area * height, counted: false }));
        try {
          for (const zone of now) {
            const under = below.filter((b) => overlap(b.part, zone.part));
            zone.drained = under.some((b) => b.drained) || (z < bore.topZ + FINE_STEP_MM && overlap(zone.part, mouth));
            for (const b of under) {
              if (zone.drained) close(b);
              else if (!b.counted) {
                zone.volume += b.volume;
                b.counted = true;
              }
            }
          }
          // Lo que no se vacía ni sigue hacia arriba queda ahí.
          below.forEach(close);
        } finally {
          releaseParts(below.map((b) => b.part));
          below = now;
        }
      }
    });
    below.forEach(close);
  } finally {
    releaseParts(below.map((b) => b.part));
  }
  return { count: pools.length, volumeMm3: pools.reduce((sum, v) => sum + v, 0) };
}
