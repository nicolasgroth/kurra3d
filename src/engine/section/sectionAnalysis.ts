/**
 * @file src/engine/section/sectionAnalysis.ts
 * @description Números y relleno de una sección: proyecta los contornos al plano (base u, v), calcula el área de
 * cada lazo (fórmula del lazo), los anida por inclusión (profundidad par = material, impar = hueco) para el área
 * neta, suma el perímetro de todos los contornos y rellena los lazos con sus huecos con earcut
 * (`THREE.ShapeUtils.triangulateShape`, MIT). Una pieza con algún contorno abierto no se rellena.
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

function project(points: Float64Array, plane: SectionPlane): Loop {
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
  return { xy, area: Math.abs(twice) / 2, minX, minY, maxX, maxY, parent: -1, depth: 0 };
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
  const loops = contours.filter((c) => c.closed).map((c) => project(c.points, plane));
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

/** Área neta, perímetro y cierre de una sección. */
export function sectionNumbers(contours: readonly SectionContour[], plane: SectionPlane): SectionNumbers {
  const loops = nestLoops(contours, plane);
  const areaMm2 = loops.reduce((sum, l) => sum + (l.depth % 2 === 0 ? l.area : -l.area), 0);
  const perimeterMm = contours.reduce((sum, c) => sum + polylineLength(c.points, c.closed), 0);
  const openContours = contours.filter((c) => !c.closed).length;
  return { areaMm2, perimeterMm, contours: contours.length, openContours, closed: contours.length > 0 && openContours === 0 };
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
