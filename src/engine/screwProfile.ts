/**
 * @file src/engine/screwProfile.ts
 * @description Contornos de un macho y la hembra que lo rodea, leídos en la malla por alturas y direcciones alrededor del eje
 * de la rosca (Z por el origen). Se mira solo la cara del macho que queda frente a la hembra: una pared, una caja o un poste
 * unidos al macho por fuera de ella no son su rosca. Lo usan el agarre (`screwGrip.ts`) y el eje y el giro (`screwPath.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { useThenDelete } from './wasmScope';

/** Direcciones alrededor del eje donde se mide. */
export const RAYS = 36;
/** Dos caras a menos de esto (mm) se tocan. */
export const TOUCH_MM = 1e-3;
/** Parte de la vuelta en que la hembra tiene que rodear al macho: con menos, se sale de lado. */
export const MIN_AROUND_TURN = 0.75;

export type Span = readonly [from: number, to: number];

/** Por altura y dirección (NaN donde no hay): cara del macho, cara de la hembra que lo rodea y cara de afuera de esa hembra. */
export interface ScrewProfile {
  readonly z: readonly number[];
  readonly outer: readonly number[][];
  readonly inner: readonly number[][];
  readonly body: readonly number[][];
}

/** Tramos macizos de `solid` a la altura `z` en cada dirección, desde el eje hacia afuera. */
function solidSpans(solid: Manifold, z: number): Span[][] {
  const crossings: number[][] = Array.from({ length: RAYS }, () => []);
  const polygons = useThenDelete(solid.slice(z), (section) => section.toPolygons());
  for (let k = 0; k < RAYS; k++) {
    // Corrida para no pasar justo por los vértices de una rosca generada.
    const angle = (2 * Math.PI * (k + 0.37)) / RAYS;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    for (const polygon of polygons) {
      let [px, py] = polygon[polygon.length - 1];
      let before = c * py - s * px;
      for (const [x, y] of polygon) {
        const side = c * y - s * x;
        if (before < 0 !== side < 0) {
          const t = before / (before - side);
          const r = c * (px + t * (x - px)) + s * (py + t * (y - py));
          if (r > 0) crossings[k].push(r);
        }
        [px, py, before] = [x, y, side];
      }
    }
  }
  return crossings.map((radii) => {
    radii.sort((a, b) => a - b);
    // Un número impar de cruces: el eje está dentro de la pieza.
    const edges = radii.length % 2 === 1 ? [0, ...radii] : radii;
    return Array.from({ length: edges.length / 2 }, (_, i) => [edges[2 * i], edges[2 * i + 1]] as const);
  });
}

/** Lee las dos piezas a las alturas `z`. */
export function screwProfile(male: Manifold, female: Manifold, z: readonly number[]): ScrewProfile {
  const males = z.map((level) => solidSpans(male, level));
  const females = z.map((level) => solidSpans(female, level));
  const empty = () => z.map(() => new Array<number>(RAYS).fill(NaN));
  const [outer, inner, body] = [empty(), empty(), empty()];
  for (let k = 0; k < RAYS; k++) {
    let root = Infinity;
    for (let i = 0; i < z.length; i++) {
      let gap = Infinity;
      for (const [, end] of males[i][k]) {
        const around = females[i][k].find(([start]) => start >= end - TOUCH_MM);
        if (!around || around[0] - end >= gap) continue;
        gap = around[0] - end;
        [outer[i][k], inner[i][k], body[i][k]] = [end, around[0], around[1]];
      }
      if (gap < Infinity) root = Math.min(root, outer[i][k]);
    }
    // Donde la hembra ya no está, el macho sigue siendo el mismo tramo: el que llega hasta su rosca.
    for (let i = 0; i < z.length; i++) {
      if (Number.isNaN(outer[i][k])) outer[i][k] = males[i][k].filter(([start]) => start <= root + TOUCH_MM).at(-1)?.[1] ?? NaN;
    }
  }
  return { z, outer, inner, body };
}

/** Alturas a mitad de cada paso de `step` entre `from` y `to`. */
export function levelsBetween([from, to]: Span, step: number): number[] {
  return Array.from({ length: Math.max(0, Math.ceil((to - from) / step - 0.5)) }, (_, i) => from + (i + 0.5) * step);
}

/** Largo común de las dos piezas en el eje. */
export function commonSpan(male: Manifold, female: Manifold): Span {
  const [m, f] = [male.boundingBox(), female.boundingBox()];
  return [Math.max(m.min[2], f.min[2]), Math.min(m.max[2], f.max[2])];
}

/** Si la hembra rodea al macho en `heightMm` o más, en casi toda la vuelta. */
export function isAround({ inner }: ScrewProfile, step: number, heightMm: number): boolean {
  let rays = 0;
  for (let k = 0; k < RAYS; k++) if (inner.filter((row) => !Number.isNaN(row[k])).length * step >= heightMm) rays++;
  return rays >= MIN_AROUND_TURN * RAYS;
}

/** Por dirección, el menor (`Math.min`) o el mayor (`Math.max`) radio de una cara donde la hembra rodea al macho; NaN si en ninguna altura. */
export function aroundTurn(profile: ScrewProfile, face: 'outer' | 'inner', pick: (...values: number[]) => number): number[] {
  return Array.from({ length: RAYS }, (_, k) => {
    const radii = profile[face].flatMap((row, i) => (Number.isNaN(profile.inner[i][k]) ? [] : [row[k]]));
    return radii.length > 0 ? pick(...radii) : NaN;
  });
}

/** Un anillo está corrido, y no solo mal medido, desde esta distancia (mm). */
export const OFF_CENTER_MM = 0.05;

export interface RingFit {
  /** Parte del valor en cada dirección que se debe a que el anillo está corrido hacia un lado. */
  readonly offset: readonly number[];
  /** El resto del anillo en cada dirección: lo parejo más lo ovalado. */
  readonly level: readonly number[];
  /** Cuánto está corrido. */
  readonly offsetSize: number;
  /** Lo que queda sin explicar (raíz del promedio de los cuadrados). */
  readonly rest: number;
}

/**
 * Describe los valores alrededor del eje como un anillo: un valor parejo, más uno corrido hacia un lado (una onda por vuelta),
 * más uno ovalado (dos). Mínimos cuadrados solo con las direcciones que tienen valor. `null` con menos de `MIN_AROUND_TURN`.
 */
export function fitRing(values: readonly number[]): RingFit | null {
  const rays = values.flatMap((v, k) => (Number.isFinite(v) ? [k] : []));
  if (rays.length < MIN_AROUND_TURN * RAYS) return null;
  const terms = values.map((_, k) => {
    const a = (2 * Math.PI * k) / RAYS;
    return [1, Math.cos(a), Math.sin(a), Math.cos(2 * a), Math.sin(2 * a)];
  });
  const size = terms[0].length;
  const rows = Array.from({ length: size }, (_, i) => [
    ...Array.from({ length: size }, (_, j) => rays.reduce((acc, k) => acc + terms[k][i] * terms[k][j], 0)),
    rays.reduce((acc, k) => acc + terms[k][i] * values[k], 0),
  ]);
  // Gauss-Jordan sin pivoteo: con tres cuartos de la vuelta la matriz es definida positiva y bien condicionada.
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      if (j === i) continue;
      const f = rows[j][i] / rows[i][i];
      for (let c = i; c <= size; c++) rows[j][c] -= f * rows[i][c];
    }
  }
  const x = rows.map((row, i) => row[size] / row[i]);
  const offset = terms.map((t) => t[1] * x[1] + t[2] * x[2]);
  const level = terms.map((t) => t[0] * x[0] + t[3] * x[3] + t[4] * x[4]);
  const rest = Math.sqrt(rays.reduce((acc, k) => acc + (values[k] - offset[k] - level[k]) ** 2, 0) / rays.length);
  return { offset, level, offsetSize: Math.hypot(x[1], x[2]), rest };
}

/**
 * Como `fitRing`, dejando fuera de a una las direcciones que menos calzan (una ranura) hasta que el resto baje de `maxRest`.
 * `kept`: los valores, con NaN en las que quedaron fuera. `null` si en `MIN_AROUND_TURN` de la vuelta no hay un anillo liso.
 */
export function fitSmoothRing(values: readonly number[], maxRest: number): (RingFit & { readonly kept: readonly number[] }) | null {
  const kept = [...values];
  for (let ring = fitRing(kept); ring; ring = fitRing(kept)) {
    const { offset, level, rest } = ring;
    if (rest < maxRest) return { ...ring, kept };
    const misses = kept.map((v, k) => (Number.isFinite(v) ? Math.abs(v - offset[k] - level[k]) : -1));
    kept[misses.indexOf(Math.max(...misses))] = NaN;
  }
  return null;
}
