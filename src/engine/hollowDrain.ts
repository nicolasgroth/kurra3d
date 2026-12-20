/**
 * @file src/engine/hollowDrain.ts
 * @description Orificios de drenaje del ahuecado: uno por cavidad, vertical y hacia la cama según el giro de la pieza.
 * Todo se calcula en el marco de impresión (Z de Manifold = altura sobre la cama). La zona más baja de la cavidad es su
 * sección horizontal a ras del fondo (`slice`), y el orificio va en su centro; si el centroide no sirve (piso en L, en
 * anillo, en islas) va en el punto con más espacio libre (centro del mayor círculo inscrito, por erosión de la sección).
 * Si ahí el radio no cabe entre las paredes, se corre lo justo hacia donde sí cabe, sin dejar de cubrir el fondo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { CrossSection, Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import type { Vec3 } from '../types/kura';

type Own = <T extends Manifold>(m: T) => T;
type Pt = [number, number];
type Polygons = Pt[][];

/** Segmentos del cilindro del orificio. */
const HOLE_SEGMENTS = 24;
/** Cuánto entra el orificio en la cavidad sobre su punto más bajo (mm), como máximo. */
const INTO_CAVITY_MM = 1;
/**
 * Alturas sobre el fondo (mm) donde se mira la sección. La primera define la zona más baja (por encima del ruido de la
 * grilla del offset); las demás, solo si el radio no cabe en ella (arista, piso inclinado).
 */
const SLICE_LEVELS_MM = [0.1, 0.2, 0.4, 0.7, INTO_CAVITY_MM] as const;
/** Aire entre el orificio y la pared al correrlo (mm): que no la roce por redondeo. */
const WALL_MARGIN_MM = 0.02;
/** Sin espacio para el radio, el centroide sirve si tiene al menos esta fracción del espacio libre máximo. */
const CENTROID_MIN_FREE = 0.8;
const EROSION_STEPS = 14;
const ARC_SEGMENTS = 64;

/** Pasa de la pieza escalada sin girar (ejes internos, Y arriba) al marco de impresión (Z = altura) y vuelve. */
export interface PrintFrame {
  toPrint: Mat4;
  fromPrint: Mat4;
  /** Hacia la cama, en el espacio de la pieza escalada sin girar (unitario). */
  down: Vec3;
}

/** Marco de impresión de una pieza girada `rotation` (Euler XYZ, radianes, ejes internos). */
export function printFrame(rotation: Vec3): PrintFrame {
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation));
  const m = new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(turn);
  // Un giro de 90° deja residuos de 1e-17: a cero, para que los pisos planos sigan planos.
  m.elements.forEach((v, i) => { if (Math.abs(v) < 1e-12) m.elements[i] = 0; });
  const back = m.clone().transpose();
  const down = new THREE.Vector3(0, 0, -1).applyMatrix4(back);
  return { toPrint: m.toArray() as unknown as Mat4, fromPrint: back.toArray() as unknown as Mat4, down: [down.x, down.y, down.z] };
}

const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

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

/** Si `p` está dentro (paridad de cruces) y el punto del borde más cercano a él. */
function locate(polys: Polygons, p: Pt): { inside: boolean; nearest: Pt } {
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

/**
 * Dónde va el orificio de una cavidad (marco de impresión): centro [x, y] y altura hasta donde entra. `null` si no hay
 * cavidad que drenar.
 */
function drainSpot(cavity: Manifold, radiusMm: number): { at: Pt; topZ: number } | null {
  const box = cavity.boundingBox();
  const low = box.min[2];
  const into = Math.min(INTO_CAVITY_MM, (box.max[2] - low) * 0.5);
  let target: Pt | null = null;
  for (const level of SLICE_LEVELS_MM) {
    const region = cavity.slice(low + Math.min(level, into));
    try {
      if (region.isEmpty()) continue;
      target ??= regionCenter(region, radiusMm);
      const centers = eroded(region, radiusMm + WALL_MARGIN_MM);
      if (centers.length > 0) {
        const at = closestInside(centers, target);
        // Más lejos que su radio dejaría de cubrir el fondo: mejor rozar la pared que no drenar.
        if (dist(at, target) <= radiusMm) return { at, topZ: low + into };
      }
    } finally {
      region.delete();
    }
    if (level >= into) break;
  }
  return target && { at: target, topZ: low + into };
}

/**
 * Cilindros a restar (espacio de la pieza escalada sin girar), uno por cavidad, desde debajo de la pieza hasta dentro de
 * la cavidad. `bottomZ`: altura más baja de la pieza en el marco de impresión. Las componentes de volumen negativo no
 * son huecos sino material dentro de uno: no llevan orificio.
 */
export function drainHoles(
  wasm: ManifoldToplevel, cavities: readonly Manifold[], frame: PrintFrame, bottomZ: number, radiusMm: number, own: Own,
): Manifold[] {
  const holes: Manifold[] = [];
  for (const cavity of cavities) {
    if (!(cavity.volume() > 0)) continue;
    const spot = drainSpot(own(cavity.transform(frame.toPrint)), radiusMm);
    if (!spot) continue;
    const from = bottomZ - 1;
    const cylinder = own(wasm.Manifold.cylinder(spot.topZ - from, radiusMm, radiusMm, HOLE_SEGMENTS, false));
    holes.push(own(own(cylinder.translate([spot.at[0], spot.at[1], from])).transform(frame.fromPrint)));
  }
  return holes;
}
