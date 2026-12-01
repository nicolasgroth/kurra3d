/**
 * @file src/engine/section/sectionPlane.ts
 * @description Plano de la Vista de corte: orientación (horizontal, vertical de frente, vertical de lado o
 * inclinado con inclinación y giro), su eje en ejes del usuario (X derecha, Y fondo, Z arriba), el plano en ejes
 * internos (`normal · p = offset`, con la posición medida a lo largo del eje) y qué lado se oculta. Inclinado con
 * 0° es horizontal; con 90° y giro 0° es vertical de lado (eje X) y con giro 90° vertical de frente (eje Y).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';

export const SECTION_ORIENTATIONS = ['horizontal', 'front', 'side', 'tilted'] as const;
export type SectionOrientation = (typeof SECTION_ORIENTATIONS)[number];

/** Lo que define el plano: orientación, posición a lo largo de su eje (mm) e inclinación y giro (grados). */
export interface SectionViewSpec {
  orientation: SectionOrientation;
  positionMm: number;
  /** Solo en `tilted`: 0° horizontal, 90° vertical. */
  tiltDeg: number;
  /** Solo en `tilted`: giro alrededor de Z del usuario, desde X hacia Y. */
  turnDeg: number;
}

/** Plano en ejes internos: los puntos `p` con `normal · p = offset` (normal unitaria). */
export interface SectionPlane {
  normal: Vec3;
  offset: number;
}

const DEG = Math.PI / 180;
/** Evita −0 en los ejes exactos (las pruebas y el MCP comparan valores). */
const clean = (v: number) => (Math.abs(v) < 1e-15 ? 0 : v);

/** Eje del plano en ejes del usuario (unitario). La posición se mide a lo largo de él. */
export function sectionAxisUser(orientation: SectionOrientation, tiltDeg: number, turnDeg: number): Vec3 {
  switch (orientation) {
    case 'horizontal':
      return [0, 0, 1];
    case 'front':
      return [0, 1, 0];
    case 'side':
      return [1, 0, 0];
    case 'tilted': {
      const tilt = tiltDeg * DEG, turn = turnDeg * DEG;
      return [clean(Math.sin(tilt) * Math.cos(turn)), clean(Math.sin(tilt) * Math.sin(turn)), clean(Math.cos(tilt))];
    }
  }
}

/** Usuario (X, Y, Z) → interno (X, Z, −Y), sin importar `displayAxes` (el motor no depende de la escena). */
const userToInternal = (v: Vec3): Vec3 => [v[0] + 0, v[2] + 0, -v[1] + 0];

/** Plano interno de la vista: eje convertido a ejes internos y la posición como desplazamiento. */
export function sectionPlaneOf(spec: SectionViewSpec): SectionPlane {
  return { normal: userToInternal(sectionAxisUser(spec.orientation, spec.tiltDeg, spec.turnDeg)), offset: spec.positionMm };
}

/**
 * Lado que se oculta: `1` oculta lo que queda más allá de la posición a lo largo del eje (`normal · p > offset`) y
 * `-1` lo de acá. Por defecto se oculta el lado que mira a la cámara de siempre (arriba, el frente o la derecha), así
 * la cara cortada queda a la vista; `flipped` («Invertir lado») muestra la otra mitad.
 */
export function hiddenSide(orientation: SectionOrientation, flipped: boolean): 1 | -1 {
  // De frente: el eje es Y del usuario (hacia el fondo) y la cámara está al frente, así que se oculta lo de acá.
  const base: 1 | -1 = orientation === 'front' ? -1 : 1;
  return flipped ? (-base as 1 | -1) : base;
}

/** Distancia con signo de un punto interno al plano (positiva más allá de la posición). */
export function signedDistance(plane: SectionPlane, p: Vec3): number {
  return plane.normal[0] * p[0] + plane.normal[1] * p[1] + plane.normal[2] * p[2] - plane.offset;
}

/** Base ortonormal (u, v) del plano: con la normal forma un sistema de mano derecha. */
export function planeBasis(normal: Vec3): { u: Vec3; v: Vec3 } {
  const [nx, ny, nz] = normal;
  // Eje de referencia: el menos alineado con la normal.
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  const ref: Vec3 = ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1];
  let u: Vec3 = [ny * ref[2] - nz * ref[1], nz * ref[0] - nx * ref[2], nx * ref[1] - ny * ref[0]];
  const len = Math.hypot(u[0], u[1], u[2]);
  u = [u[0] / len, u[1] / len, u[2] / len];
  const v: Vec3 = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];
  return { u, v };
}
