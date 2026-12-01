/**
 * @file src/engine/section/sectionAnalysis.ts
 * @description Números y relleno de una sección: proyecta los contornos al plano (base u, v), calcula el área de
 * cada lazo (fórmula del lazo), los anida por inclusión (profundidad par = material, impar = hueco) para el área
 * neta, suma el perímetro de todos los contornos y rellena los lazos con sus huecos con earcut
 * (`THREE.ShapeUtils.triangulateShape`, MIT). Una pieza con algún contorno abierto no se rellena. Avisa
 * `overlapping` cuando la malla tiene cuerpos que se solapan: dos lazos que se cruzan, o un lazo exterior (según el
 * sentido de sus triángulos) metido directamente en otro exterior; ahí el área no es exacta (la parte común se
 * cuenta dos veces si se cruzan, o se resta como hueco si una cáscara queda dentro de la otra).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { planeBasis, type SectionPlane } from './sectionPlane';
import type { SectionContour } from './sliceMesh';

/** Lazo cerrado proyectado al plano. */
interface Loop {
  xy: Float64Array;
  area: number;
  /** Signo del área recorrida por el sentido de los triángulos (0 si el sentido es inconsistente). */
  orientation: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  parent: number;
  depth: number;
}

export interface SectionNumbers {
  /** Área neta (material menos huecos), mm². Con contornos abiertos cuenta solo los lazos cerrados. */
  areaMm2: number;
  /** Largo total de todos los contornos, mm. */
  perimeterMm: number;
  contours: number;
  openContours: number;
  /** La sección cierra: hay contornos y todos son lazos cerrados. */
  closed: boolean;
  /** Cuerpos que se solapan dentro de la misma malla: el área no es exacta. */
  overlapping: boolean;
}

function polylineLength(points: Float64Array, closed: boolean): number {
  let total = 0;
  const n = points.length / 3;
  for (let i = 1; i < n; i++) {
    total += Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 1] - points[i * 3 - 2], points[i * 3 + 2] - points[i * 3 - 1]);
  }
  if (closed && n > 1) total += Math.hypot(points[0] - points[n * 3 - 3], points[1] - points[n * 3 - 2], points[2] - points[n * 3 - 1]);
  return total;
}

function project(points: Float64Array, winding: number, plane: SectionPlane): Loop {
  const { u, v } = planeBasis(plane.normal);
  const n = points.length / 3;
  const xy = new Float64Array(n * 2);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, twice = 0;
  for (let i = 0; i < n; i++) {
    const px = points[i * 3], py = points[i * 3 + 1], pz = points[i * 3 + 2];
    const x = px * u[0] + py * u[1] + pz * u[2];
    const y = px * v[0] + py * v[1] + pz * v[2];
    xy[i * 2] = x;
    xy[i * 2 + 1] = y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  for (let i = 0, j = n - 1; i < n; j = i++) twice += xy[j * 2] * xy[i * 2 + 1] - xy[i * 2] * xy[j * 2 + 1];
  return { xy, area: Math.abs(twice) / 2, orientation: Math.sign(twice) * winding, minX, minY, maxX, maxY, parent: -1, depth: 0 };
}

/** Punto dentro del polígono (par-impar). */
function contains(loop: Loop, x: number, y: number): boolean {
  if (x < loop.minX || x > loop.maxX || y < loop.minY || y > loop.maxY) return false;
  const p = loop.xy, n = p.length / 2;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = p[i * 2 + 1], yj = p[j * 2 + 1];
    if (yi > y !== yj > y && x < ((p[j * 2] - p[i * 2]) * (y - yi)) / (yj - yi) + p[i * 2]) inside = !inside;
  }
  return inside;
}

/** Proyecta y anida los lazos cerrados: cada uno conoce su lazo padre inmediato y su profundidad. */
function nestLoops(contours: readonly SectionContour[], plane: SectionPlane): Loop[] {
  const loops = contours.filter((c) => c.closed).map((c) => project(c.points, c.winding, plane));
  loops.sort((a, b) => b.area - a.area);
  for (let i = 0; i < loops.length; i++) {
    // Punto de prueba: el medio del primer lado (evita un vértice compartido con otro lazo).
    const p = loops[i].xy;
    const x = (p[0] + p[2]) / 2, y = (p[1] + p[3]) / 2;
    // Hacia atrás en área creciente: el primero que lo contiene es su padre inmediato.
    for (let j = i - 1; j >= 0; j--) {
      if (loops[j].area > loops[i].area && contains(loops[j], x, y)) {
        loops[i].parent = j;
        loops[i].depth = loops[j].depth + 1;
        break;
      }
    }
  }
  return loops;
}

/** Puntos de prueba de un lazo: el medio de hasta `MAX_SAMPLES` lados repartidos por todo el lazo. */
const MAX_SAMPLES = 16;

/** Lado del lazo donde queda el punto: 1 dentro, −1 fuera, 0 sobre su borde (a menos de `tol`). */
function sideOf(loop: Loop, x: number, y: number, tol: number): number {
  const p = loop.xy, n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = p[j * 2], ay = p[j * 2 + 1], dx = p[i * 2] - ax, dy = p[i * 2 + 1] - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < tol) return 0;
  }
  return contains(loop, x, y) ? 1 : -1;
}

/** Dos lazos se cruzan: algunos puntos de `b` quedan dentro de `a` y otros fuera (sin contar los de su borde). */
function crosses(a: Loop, b: Loop): boolean {
  if (b.minX > a.maxX || b.maxX < a.minX || b.minY > a.maxY || b.maxY < a.minY) return false;
  const tol = 1e-6 * Math.hypot(a.maxX - a.minX, a.maxY - a.minY) + 1e-9;
  const p = b.xy, n = p.length / 2, step = Math.max(1, Math.floor(n / MAX_SAMPLES));
  let inside = false, outside = false;
  for (let i = 0; i < n; i += step) {
    const j = (i + 1) % n;
    const side = sideOf(a, (p[i * 2] + p[j * 2]) / 2, (p[i * 2 + 1] + p[j * 2 + 1]) / 2, tol);
    if (side > 0) inside = true;
    else if (side < 0) outside = true;
    if (inside && outside) return true;
  }
  return false;
}

/** Cuerpos solapados: lazos que se cruzan, o un lazo con el mismo sentido que el lazo que lo contiene. */
function hasOverlap(loops: readonly Loop[]): boolean {
  for (const loop of loops) {
    const parent = loop.parent >= 0 ? loops[loop.parent] : null;
    if (parent && loop.orientation !== 0 && loop.orientation === parent.orientation) return true;
  }
  for (let i = 0; i < loops.length; i++) {
    for (let j = i + 1; j < loops.length; j++) if (crosses(loops[i], loops[j])) return true;
  }
  return false;
}

/** Área neta, perímetro y cierre de una sección. */
export function sectionNumbers(contours: readonly SectionContour[], plane: SectionPlane): SectionNumbers {
  const loops = nestLoops(contours, plane);
  const areaMm2 = loops.reduce((sum, l) => sum + (l.depth % 2 === 0 ? l.area : -l.area), 0);
  const perimeterMm = contours.reduce((sum, c) => sum + polylineLength(c.points, c.closed), 0);
  const openContours = contours.filter((c) => !c.closed).length;
  return {
    areaMm2,
    perimeterMm,
    contours: contours.length,
    openContours,
    closed: contours.length > 0 && openContours === 0,
    overlapping: hasOverlap(loops),
  };
}

/**
 * Triángulos del relleno (x, y, z internos, sin índices) sobre el plano: cada lazo de profundidad par con sus hijos
 * como huecos. `null` si no hay lazos o si algún contorno está abierto (la pieza no se rellena).
 */
export function sectionFill(contours: readonly SectionContour[], plane: SectionPlane): Float32Array | null {
  if (contours.length === 0 || contours.some((c) => !c.closed)) return null;
  const loops = nestLoops(contours, plane);
  const { u, v } = planeBasis(plane.normal);
  const [ox, oy, oz] = [plane.normal[0] * plane.offset, plane.normal[1] * plane.offset, plane.normal[2] * plane.offset];
  const toVectors = (loop: Loop) => {
    const out: THREE.Vector2[] = [];
    for (let i = 0; i < loop.xy.length; i += 2) out.push(new THREE.Vector2(loop.xy[i], loop.xy[i + 1]));
    return out;
  };
  const triangles: number[] = [];
  loops.forEach((loop, index) => {
    if (loop.depth % 2 !== 0) return;
    const outer = toVectors(loop);
    const holes = loops.filter((h) => h.parent === index).map(toVectors);
    const faces = THREE.ShapeUtils.triangulateShape(outer, holes);
    const all = [outer, ...holes].flat();
    for (const face of faces) {
      for (const k of face) {
        const { x, y } = all[k];
        triangles.push(ox + x * u[0] + y * v[0], oy + x * u[1] + y * v[1], oz + x * u[2] + y * v[2]);
      }
    }
  });
  return triangles.length > 0 ? Float32Array.from(triangles) : null;
}

/** Bordes de todos los contornos como pares de puntos (para `LineSegments`). */
export function sectionOutline(contours: readonly SectionContour[]): Float32Array {
  let count = 0;
  for (const c of contours) {
    const n = c.points.length / 3;
    count += c.closed ? n : Math.max(0, n - 1);
  }
  const out = new Float32Array(count * 6);
  let k = 0;
  for (const c of contours) {
    const p = c.points, n = p.length / 3;
    const segments = c.closed ? n : n - 1;
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % n;
      out[k++] = p[i * 3];
      out[k++] = p[i * 3 + 1];
      out[k++] = p[i * 3 + 2];
      out[k++] = p[j * 3];
      out[k++] = p[j * 3 + 1];
      out[k++] = p[j * 3 + 2];
    }
  }
  return out;
}
