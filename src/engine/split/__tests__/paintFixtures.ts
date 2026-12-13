/**
 * @file src/engine/split/__tests__/paintFixtures.ts
 * @description Modelos pintados generados y lectura de colores de piezas para las pruebas de «Dividir conserva la
 * pintura» (`docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`). La esfera de radio 30 mm lleva el color base y dos colores
 * pintados según la posición de cada triángulo (cuarto +X+Y rojo, cuarto +X−Y verde, mitad −X color base); la pesa son
 * dos esferas unidas con una de ellas pintada. La lectura de piezas se hace con la geometría del caso, sin el código del
 * lote: un triángulo es una cara original si está sobre la superficie de alguna esfera (centroide a menos de 0,2 mm y
 * normal hacia afuera); todo lo demás (tapas de corte y caras de conectores) es cara nueva.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../../../types/kura';

export const BASE = '#38bdf8';
export const RED = '#ef4444';
export const GREEN = '#22c55e';
export const RADIUS = 30;
/** Distancia a la que un triángulo se considera junto al borde entre colores (mayor que el lado de un triángulo). */
const BORDER_MM = 4.5;

/** Esfera de Manifold (o unión de esferas) como `MeshData`. */
function meshOf(w: ManifoldToplevel, centers: Vec3[]): MeshData {
  const ms = centers.map((c) => w.Manifold.sphere(RADIUS, 48).translate(c));
  const u = ms.length === 1 ? ms[0] : w.Manifold.union(ms);
  const g = u.getMesh();
  const mesh = { positions: Float32Array.from(g.vertProperties), indices: Uint32Array.from(g.triVerts) };
  for (const m of ms) m.delete();
  if (u !== ms[0]) u.delete();
  return mesh;
}

function centroid(p: ArrayLike<number>, idx: ArrayLike<number>, t: number, off: Vec3 = [0, 0, 0]): Vec3 {
  const c: Vec3 = [0, 0, 0];
  for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) c[a] += p[3 * idx[3 * t + k] + a] / 3;
  return [c[0] + off[0], c[1] + off[1], c[2] + off[2]];
}

/** Color que el modelo tiene en el punto `c` de la esfera pintada (relativo a su centro). */
export function sphereColorAt(c: Vec3): string {
  if (c[0] <= 0) return BASE;
  return c[1] > 0 ? RED : GREEN;
}

/** El punto está junto a un borde entre colores de la esfera pintada. */
export function nearSphereBorder(c: Vec3): boolean {
  return Math.abs(c[0]) < BORDER_MM || (c[0] > -BORDER_MM && Math.abs(c[1]) < BORDER_MM);
}

/** Esfera de radio 30 mm en el origen con el color base y dos colores pintados (ver cabecera). */
export function paintedSphere(w: ManifoldToplevel): MeshData {
  const mesh = meshOf(w, [[0, 0, 0]]);
  const n = mesh.indices.length / 3;
  const faceColors = Array.from({ length: n }, (_, t) => sphereColorAt(centroid(mesh.positions, mesh.indices, t)));
  return { ...mesh, faceColors };
}

/** Centros de la pesa: dos esferas de radio 30 mm a ±25 mm en X. */
export const DUMBBELL_CENTERS: Vec3[] = [[-25, 0, 0], [25, 0, 0]];

/** Pesa: dos esferas unidas; la de +X pintada de rojo (arriba) y verde (abajo), la otra del color base. */
export function paintedDumbbell(w: ManifoldToplevel): MeshData {
  const mesh = meshOf(w, DUMBBELL_CENTERS);
  const n = mesh.indices.length / 3;
  const faceColors = Array.from({ length: n }, (_, t) => dumbbellColorAt(centroid(mesh.positions, mesh.indices, t)));
  return { ...mesh, faceColors };
}

/** Color de la pesa en el punto `c` (mundo). */
export function dumbbellColorAt(c: Vec3): string {
  if (c[0] <= 0) return BASE;
  return c[1] > 0 ? RED : GREEN;
}

/** Área de un triángulo. */
function area(p: ArrayLike<number>, idx: ArrayLike<number>, t: number): number {
  const a = 3 * idx[3 * t], b = 3 * idx[3 * t + 1], c = 3 * idx[3 * t + 2];
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
  const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  return 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
}

function normal(p: ArrayLike<number>, idx: ArrayLike<number>, t: number): Vec3 {
  const a = 3 * idx[3 * t], b = 3 * idx[3 * t + 1], c = 3 * idx[3 * t + 2];
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
  const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  const n: Vec3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

/** Superficie de cada color de una malla pintada (sin pintura: todo del color `base`). */
export function areaByColor(mesh: MeshData, base: string): Map<string, number> {
  const out = new Map<string, number>();
  const n = mesh.indices.length / 3;
  for (let t = 0; t < n; t++) {
    const c = (mesh.faceColors?.[t] ?? base).toLowerCase();
    out.set(c, (out.get(c) ?? 0) + area(mesh.positions, mesh.indices, t));
  }
  return out;
}

/** Una pieza como la ve la prueba: malla local, desplazamiento a mundo y color del objeto. */
export interface PaintedPiece {
  mesh: MeshData;
  offset: Vec3;
  color: string;
}

export interface PieceColorReport {
  /** Superficie por color de las caras originales, sumada sobre todas las piezas. */
  originalArea: Map<string, number>;
  /** Caras originales lejos del borde con un color que el modelo no tiene ahí. */
  wrongOriginal: number;
  /** Caras originales revisadas (lejos del borde). */
  checkedOriginal: number;
  /** Caras nuevas (tapas, conectores) que no son del color base, y cuántas caras nuevas hay. */
  wrongNew: number;
  newFaces: number;
}

/**
 * Lee los colores de las piezas con la geometría del caso (ver cabecera). `centers` son los centros de las esferas;
 * `expected(c)` da el color del modelo en el punto `c` (mundo); `near(c)` dice si está junto a un borde entre colores.
 */
export function readPieceColors(
  pieces: PaintedPiece[], base: string, centers: Vec3[], expected: (c: Vec3) => string, near: (c: Vec3) => boolean,
): PieceColorReport {
  const r: PieceColorReport = { originalArea: new Map(), wrongOriginal: 0, checkedOriginal: 0, wrongNew: 0, newFaces: 0 };
  for (const piece of pieces) {
    const { positions: p, indices: idx, faceColors } = piece.mesh;
    const n = idx.length / 3;
    for (let t = 0; t < n; t++) {
      const color = (faceColors?.[t] ?? piece.color).toLowerCase();
      const c = centroid(p, idx, t, piece.offset);
      const nrm = normal(p, idx, t);
      const original = centers.some((s) => {
        const d: Vec3 = [c[0] - s[0], c[1] - s[1], c[2] - s[2]];
        const len = Math.hypot(...d);
        return Math.abs(len - RADIUS) < 0.2 && (d[0] * nrm[0] + d[1] * nrm[1] + d[2] * nrm[2]) / len > 0.7;
      });
      if (!original) {
        r.newFaces++;
        if (color !== base) r.wrongNew++;
        continue;
      }
      r.originalArea.set(color, (r.originalArea.get(color) ?? 0) + area(p, idx, t));
      if (near(c)) continue;
      r.checkedOriginal++;
      if (color !== expected(c)) r.wrongOriginal++;
    }
  }
  return r;
}

/** Diferencia relativa más grande entre la superficie por color del modelo y la de las piezas. */
export function worstAreaError(model: Map<string, number>, pieces: Map<string, number>): number {
  let worst = 0;
  for (const c of new Set([...model.keys(), ...pieces.keys()])) {
    const a = model.get(c) ?? 0;
    const b = pieces.get(c) ?? 0;
    worst = Math.max(worst, Math.abs(a - b) / Math.max(a, 1e-9));
  }
  return worst;
}
