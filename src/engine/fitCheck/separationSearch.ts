/**
 * @file src/engine/fitCheck/separationSearch.ts
 * @description Movimiento más corto por un eje que deja sin choque a un par de "Comprobar encaje" (consejo «separa»,
 * cálculo exacto). Se prueba primero el candidato barato de `fitResolution.ts` (espesor ÷ componente del eje, con su
 * tope); si no libera, se recorren las 6 direcciones de los ejes con candidatos sacados de las cajas: lo que la zona
 * abarca en el eje, sacar de la zona la parte de A metida en ella, sacar la zona de la parte de B, y como cota segura
 * pasar A entero más allá de la caja de B (libera siempre, sin probar). Cada candidato se comprueba trasladando el
 * sólido de A (el mismo del par, simplificado si el par lo está) e intersecándolo con el de B, en orden de menor a
 * mayor y con tope de pruebas; el primero que libera gana y, si ninguno, la cota segura más corta.
 * Un candidato libera si lo que queda en común está bajo los mínimos del encaje: volumen ≤ `FIT_MIN_VOLUME_MM3`, o
 * una cáscara cuyo 2·volumen ÷ área (que nunca pasa del espesor de una lámina) es menor que la mitad de
 * `FIT_MIN_OVERLAP_MM` (holgura 0: caras que quedan apoyadas).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { Manifold } from 'manifold-3d';
import type { AxisDirection, AxisName } from '../../core/scene/displayAxes';
import { FIT_MIN_OVERLAP_MM } from './overlapThickness';
import { coincidentThickness, FIT_MIN_VOLUME_MM3 } from './pairGeometry';

/** Intersecciones de prueba por par, como máximo (el candidato barato incluido). */
export const MAX_SEPARATION_PROBES = 8;

const AXES: readonly AxisName[] = ['x', 'y', 'z'];
/** Diferencia bajo la que dos candidatos de la misma dirección son el mismo (mm). */
const SAME_MM = 1e-6;

/** Un movimiento de A por un eje: `distanceMm` sin la holgura. */
export interface SeparationMove {
  axis: number;
  sign: 1 | -1;
  distanceMm: number;
}

/** Sólidos del par (los mismos con que se calculó el choque). */
export interface SeparationSolids {
  a: Manifold;
  b: Manifold;
}

const boxOf = (m: Manifold) => {
  const bb = m.boundingBox();
  return new THREE.Box3(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max));
};

/** Comprueba movimientos de A contra B y cuenta las intersecciones hechas. */
class SeparationProbe {
  probes = 0;
  private readonly aBox: THREE.Box3;
  private readonly bBox: THREE.Box3;
  constructor(private readonly solids: SeparationSolids, private readonly clearanceMm: number) {
    this.aBox = boxOf(solids.a);
    this.bBox = boxOf(solids.b);
  }

  /** Pasar A entero más allá de la caja de B en esa dirección: libera siempre. */
  safe(axis: number, sign: 1 | -1): number {
    const d = sign > 0 ? this.bBox.max.getComponent(axis) - this.aBox.min.getComponent(axis) : this.aBox.max.getComponent(axis) - this.bBox.min.getComponent(axis);
    return Math.max(0, d);
  }

  /** Candidatos de una dirección sacados de las cajas (A, B y la zona), sin la holgura. */
  candidates(zone: THREE.Box3, axis: number, sign: 1 | -1): number[] {
    const zMin = zone.min.getComponent(axis), zMax = zone.max.getComponent(axis);
    const extent = zMax - zMin;
    // Sacar de la zona la parte de A metida en ella; sacar la zona de la parte de B.
    const aOut = sign > 0 ? zMax - this.aBox.min.getComponent(axis) : this.aBox.max.getComponent(axis) - zMin;
    const bOut = sign > 0 ? this.bBox.max.getComponent(axis) - zMin : zMax - this.bBox.min.getComponent(axis);
    return [extent, aOut, bOut];
  }

  /** Si mover A `move` (más la holgura) deja el par bajo los mínimos del encaje. */
  frees(move: SeparationMove): boolean {
    const shift = move.sign * (move.distanceMm + this.clearanceMm);
    const moved = this.aBox.clone();
    moved.min.setComponent(move.axis, moved.min.getComponent(move.axis) + shift);
    moved.max.setComponent(move.axis, moved.max.getComponent(move.axis) + shift);
    // Cajas que no comparten volumen: libre sin intersecar.
    const common = moved.intersect(this.bBox);
    const size = common.getSize(new THREE.Vector3());
    if (common.isEmpty() || Math.min(size.x, size.y, size.z) <= 0) return true;
    this.probes++;
    const t: [number, number, number] = [0, 0, 0];
    t[move.axis] = shift;
    const translated = this.solids.a.translate(t);
    const inter = translated.intersect(this.solids.b);
    try {
      const volume = inter.volume();
      return volume <= FIT_MIN_VOLUME_MM3 || coincidentThickness(volume, inter.surfaceArea()) < FIT_MIN_OVERLAP_MM / 2;
    } finally {
      inter.delete();
      translated.delete();
    }
  }
}

/** Dirección interna con signo de un movimiento. */
export const moveDirection = (m: SeparationMove) => `${m.sign < 0 ? '-' : '+'}${AXES[m.axis]}` as AxisDirection;

/**
 * Movimiento más corto de A por un eje que deja el par sin choque, con la holgura incluida en `distanceMm`.
 * `cheap` es el candidato de la regla barata (se prueba primero; si libera, gana sin mirar otros). `zone` es la caja
 * del choque (ejes internos). Devuelve también cuántas intersecciones de prueba se hicieron.
 */
export function shortestSeparation(
  solids: SeparationSolids,
  zone: THREE.Box3,
  cheap: SeparationMove,
  clearanceMm: number,
): { direction: AxisDirection; distanceMm: number; probes: number } {
  const probe = new SeparationProbe(solids, clearanceMm);
  const result = (m: SeparationMove) => ({ direction: moveDirection(m), distanceMm: m.distanceMm + clearanceMm, probes: probe.probes });
  if (probe.frees(cheap)) return result(cheap);

  // Cota segura: la más corta de las 6 direcciones (libera por construcción).
  let best: SeparationMove | null = null;
  const moves: SeparationMove[] = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [1, -1] as const) {
      const safe = probe.safe(axis, sign);
      if (!best || safe < best.distanceMm) best = { axis, sign, distanceMm: safe };
      for (const d of probe.candidates(zone, axis, sign)) {
        if (d > SAME_MM && d < safe) moves.push({ axis, sign, distanceMm: d });
      }
    }
  }
  const safeBest = best!;
  const tried: SeparationMove[] = [cheap];
  const pending = moves
    .filter((m) => m.distanceMm < safeBest.distanceMm)
    .sort((p, q) => p.distanceMm - q.distanceMm);
  for (const m of pending) {
    if (probe.probes >= MAX_SEPARATION_PROBES) break;
    if (tried.some((t) => t.axis === m.axis && t.sign === m.sign && Math.abs(t.distanceMm - m.distanceMm) < SAME_MM)) continue;
    tried.push(m);
    if (probe.frees(m)) return result(m);
  }
  return result(safeBest);
}
