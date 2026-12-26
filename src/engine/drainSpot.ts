/**
 * @file src/engine/drainSpot.ts
 * @description Dónde va el orificio de drenaje en el punto más bajo de un hueco (marco de impresión, Z = altura sobre la
 * cama). La zona más baja es la sección horizontal del hueco a ras de su fondo, y el orificio va en su centro; si el
 * centroide no sirve (piso en L, en anillo, en islas) va en el punto con más espacio libre (centro del mayor círculo
 * inscrito, por erosión de la sección). Si ahí el radio no cabe entre las paredes, se corre lo justo hacia donde sí cabe,
 * sin dejar de cubrir el fondo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { scopedHandles } from './scopedHandles';

export type Pt = [number, number];
export type Polygons = Pt[][];

/** Cuánto entra el orificio en la cavidad sobre su punto más bajo (mm), como máximo. */
const INTO_CAVITY_MM = 1;
/**
 * Alturas sobre el fondo (mm) donde se mira la sección. La primera define la zona más baja (por encima del ruido de la
 * grilla del offset); las demás, solo si el radio no cabe en ella (arista, piso inclinado).
 */
const SLICE_LEVELS_MM = [0.1, 0.2, 0.4, 0.7, INTO_CAVITY_MM] as const;
/** Aire entre el orificio y la pared al correrlo (mm): que no la roce por redondeo. */
export const WALL_MARGIN_MM = 0.02;
/** Sin espacio para el radio, el centroide sirve si tiene al menos esta fracción del espacio libre máximo. */
const CENTROID_MIN_FREE = 0.8;
const EROSION_STEPS = 14;
const ARC_SEGMENTS = 64;

/** Lugar para un orificio: centro, altura del fondo del hueco ahí y altura hasta donde entra. */
export interface Spot { at: Pt; floorZ: number; topZ: number }

/**
 * Área (mm²) bajo la que un pedazo macizo rodeado por el hueco es ruido y no una parte de la pieza. Todo lo que el hueco
 * rodea de verdad (un túnel, un agujero pasante) lleva alrededor una pared entera, así que mide al menos un círculo de ese
 * radio. En un hueco muy bajo la rejilla del ahuecado deja miles de columnitas entre su piso y su techo.
 */
export const noiseAreaMm2 = (wallMm: number): number => Math.PI * wallMm * wallMm;

const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Centroide con los agujeros descontados (contornos con orientación opuesta). */
function centroid(polys: Polygons): Pt {
  const o = polys[0][0];
  let area = 0, x = 0, y = 0;
  for (const p of polys) {
    for (let i = 0; i < p.length; i++) {
      const a: Pt = [p[i][0] - o[0], p[i][1] - o[1]];
      const q = p[(i + 1) % p.length];
      const b: Pt = [q[0] - o[0], q[1] - o[1]];
      const c = cross(a, b);
      area += c;
      x += (a[0] + b[0]) * c;
      y += (a[1] + b[1]) * c;
    }
  }
  return Math.abs(area) < 1e-12 ? [o[0], o[1]] : [o[0] + x / (3 * area), o[1] + y / (3 * area)];
}

/** Área con signo de un contorno: positiva si es un borde exterior, negativa si es un agujero. */
export function signedArea(p: readonly Pt[]): number {
  let twice = 0;
  for (let i = 0; i < p.length; i++) twice += cross(p[i], p[(i + 1) % p.length]);
  return twice / 2;
}

/** Si `p` está dentro (paridad de cruces) y el punto del borde más cercano a él. */
export function locate(polys: Polygons, p: Pt): { inside: boolean; nearest: Pt } {
  let inside = false;
  let nearest: Pt = polys[0][0];
  let best = Infinity;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
      const q: Pt = [a[0] + t * dx, a[1] + t * dy];
      const d = dist(p, q);
      if (d < best) {
        best = d;
        nearest = q;
      }
    }
  }
  return { inside, nearest };
}

/** `p` si está dentro de la región; si no, el punto de la región más cercano a él. */
function closestInside(polys: Polygons, p: Pt): Pt {
  const { inside, nearest } = locate(polys, p);
  return inside ? p : nearest;
}

/** Contornos de `region` encogida `by` mm: los centros posibles de un círculo de ese radio. Vacío si no cabe. */
function eroded(region: CrossSection, by: number): Polygons {
  const inner = region.offset(-by, 'Round', 2, ARC_SEGMENTS);
  try {
    return inner.isEmpty() ? [] : (inner.toPolygons() as Polygons);
  } finally {
    inner.delete();
  }
}

/** Centro del mayor círculo que cabe en la región, y su radio. */
function widestSpot(region: CrossSection): { at: Pt; free: number } {
  const b = region.bounds();
  let lo = 0, hi = Math.min(b.max[0] - b.min[0], b.max[1] - b.min[1]) / 2;
  let left = region.toPolygons() as Polygons;
  for (let i = 0; i < EROSION_STEPS; i++) {
    const mid = (lo + hi) / 2;
    const next = eroded(region, mid);
    if (next.length > 0) {
      lo = mid;
      left = next;
    } else {
      hi = mid;
    }
  }
  // Lo que queda puede ser un punto por pata o un anillo delgado: se toma un punto que esté en uno de sus pedazos.
  return { at: closestInside(left, centroid(left)), free: lo };
}

/** Centro de la zona más baja: el centroide de la región si tiene espacio libre; si no, su punto más amplio. */
function regionCenter(region: CrossSection, radiusMm: number): Pt {
  const polys = region.toPolygons() as Polygons;
  const c = centroid(polys);
  const { inside, nearest } = locate(polys, c);
  const free = inside ? dist(c, nearest) : 0;
  if (free >= radiusMm) return c;
  const widest = widestSpot(region);
  return free >= Math.min(radiusMm, CENTROID_MIN_FREE * widest.free) ? c : widest.at;
}

/** Secciones del hueco a ras de su fondo, sin las columnitas de ruido; se calculan una vez para todos los radios. */
export class CavityFloor {
  readonly lowZ: number;
  readonly intoMm: number;
  private readonly regions: Array<{ level: number; region: CrossSection | null }> = [];

  constructor(private readonly wasm: ManifoldToplevel, private readonly cavity: Manifold, private readonly wallMm: number) {
    const box = cavity.boundingBox();
    this.lowZ = box.min[2];
    this.intoMm = Math.min(INTO_CAVITY_MM, (box.max[2] - this.lowZ) * 0.5);
  }

  /** Sección `mm` sobre el fondo; `null` si está vacía. */
  private regionAt(mm: number): CrossSection | null {
    const known = this.regions.find((r) => r.level === mm);
    if (known) return known.region;
    const region = scopedHandles((_, hand) => {
      const raw = hand(this.cavity.slice(this.lowZ + mm));
      const polys = raw.toPolygons() as Polygons;
      const kept = polys.filter((p) => signedArea(p) >= 0 || -signedArea(p) >= noiseAreaMm2(this.wallMm));
      if (kept.length > 0 && kept.length === polys.length) return raw;
      const clean = kept.length === 0 ? null : new this.wasm.CrossSection(kept, 'Positive');
      raw.delete();
      return clean;
    });
    this.regions.push({ level: mm, region });
    return region;
  }

  /** El lugar para `radiusMm`; `null` si el hueco no tiene ninguna sección que medir cerca de su fondo. */
  spot(radiusMm: number): Spot | null {
    const { lowZ, intoMm } = this;
    let target: Pt | null = null;
    for (const level of SLICE_LEVELS_MM) {
      const region = this.regionAt(Math.min(level, intoMm));
      if (region) {
        target ??= regionCenter(region, radiusMm);
        const centers = eroded(region, radiusMm + WALL_MARGIN_MM);
        if (centers.length > 0) {
          const at = closestInside(centers, target);
          // Más lejos que su radio dejaría de cubrir el fondo: mejor rozar la pared que no drenar.
          if (dist(at, target) <= radiusMm) return { at, floorZ: lowZ, topZ: lowZ + intoMm };
        }
      }
      if (level >= intoMm) break;
    }
    return target && { at: target, floorZ: lowZ, topZ: lowZ + intoMm };
  }

  dispose(): void {
    for (const { region } of this.regions) region?.delete();
    this.regions.length = 0;
  }
}
