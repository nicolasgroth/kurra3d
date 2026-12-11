/**
 * @file src/engine/fitCheck/separationSearch.ts
 * @description Movimiento por un eje que deja sin choque a un par de "Comprobar encaje" con la holgura deseada (consejo
 * «separa», cálculo exacto). Se prueba primero el candidato barato de `fitResolution.ts` (espesor ÷ componente del eje,
 * con su tope); si no libera, se recorren las 6 direcciones de los ejes con candidatos sacados de las cajas: lo que la
 * zona abarca en el eje, sacar de la zona la parte de A metida en ella, sacar la zona de la parte de B, y como cota
 * segura pasar A entero más allá de la caja de B (libera siempre, sin probar). Cada candidato se comprueba trasladando
 * el sólido de A (el mismo del par, simplificado si el par lo está) e intersecándolo con el de B, en orden de menor a
 * mayor y con tope de pruebas (`MAX_SEPARATION_PROBES`): gana el más corto **entre los candidatos probados** y, si
 * ninguno libera, la cota segura más corta. No es el mínimo exacto (no hay bisección).
 * Un candidato libera con el mismo criterio que clasifica un choque (`measureIntersection` de `pairGeometry.ts`).
 * Después se mide la holgura que queda (distancia entre superficies) y, si es menor que la deseada (la holgura se suma
 * a lo largo del eje, no perpendicular a la cara), el movimiento se alarga por secante hasta `CLEARANCE_STEPS` veces.
 * Si moverse no gana holgura (caras que siguen apoyadas), queda el movimiento que libera el choque.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { Manifold } from 'manifold-3d';
import type { AxisDirection, AxisName } from '../../core/scene/displayAxes';
import { measureIntersection, type PairSurfaces } from './pairGeometry';

/** Intersecciones de prueba por par, como máximo (el candidato barato incluido). */
export const MAX_SEPARATION_PROBES = 8;
/** Alargues del movimiento elegido para dejar la holgura deseada (cada uno, una medida de distancia por BVH). */
export const CLEARANCE_STEPS = 2;
/** Holgura que gana el movimiento por mm movido bajo la que no se alarga (caras casi paralelas al eje o apoyadas). */
const MIN_CLEARANCE_SLOPE = 0.2;
/** Falta de holgura que se tolera (mm): ruido de float32 de las mallas; la cifra además se redondea hacia arriba. */
const CLEARANCE_TOLERANCE_MM = 1e-4;

/** Ejes internos en orden de índice. */
export const AXES: readonly AxisName[] = ['x', 'y', 'z'];
/** Diferencia bajo la que dos candidatos de la misma dirección son el mismo (mm). */
const SAME_MM = 1e-6;

/** Un movimiento de A por un eje: `distanceMm` sin la holgura. */
export interface SeparationMove {
  axis: number;
  sign: 1 | -1;
  distanceMm: number;
}

/** El par tal como se calculó el choque. */
export interface SeparationSolids {
  a: Manifold;
  b: Manifold;
  /** BVH de las superficies de `a` y `b` (las mismas copias simplificadas, si se usaron). */
  surfaces: PairSurfaces;
  /** Se llama antes de cada intersección de prueba; puede lanzar (cancelación). */
  beforeProbe?: () => void;
}

const boxOf = (m: Manifold) => {
  const bb = m.boundingBox();
  return new THREE.Box3(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max));
};

const offsetOf = (axis: number, shift: number) => new THREE.Vector3().setComponent(axis, shift);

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

  /** Si mover A `move` (más la holgura) deja el par sin choque, con el criterio de la clasificación. */
  frees(move: SeparationMove): boolean {
    const shift = move.sign * (move.distanceMm + this.clearanceMm);
    const moved = this.aBox.clone();
    moved.min.setComponent(move.axis, moved.min.getComponent(move.axis) + shift);
    moved.max.setComponent(move.axis, moved.max.getComponent(move.axis) + shift);
    // Cajas que no comparten volumen: libre sin intersecar.
    const common = moved.intersect(this.bBox);
    const size = common.getSize(new THREE.Vector3());
    if (common.isEmpty() || Math.min(size.x, size.y, size.z) <= 0) return true;
    this.solids.beforeProbe?.();
    this.probes++;
    const offset = offsetOf(move.axis, shift);
    let translated: Manifold | undefined;
    let inter: Manifold | undefined;
    try {
      translated = this.solids.a.translate([offset.x, offset.y, offset.z]);
      inter = translated.intersect(this.solids.b);
      return measureIntersection(inter, this.solids.surfaces, offset) === null;
    } finally {
      inter?.delete();
      translated?.delete();
    }
  }

  /** Holgura entre A movido `shift` por `axis` y B (distancia entre superficies), hasta la deseada. */
  private clearanceAt(axis: number, shift: number): number {
    const [bvhA, bvhB] = this.solids.surfaces();
    const offset = offsetOf(axis, shift);
    const toB = new THREE.Matrix4().makeTranslation(offset.x, offset.y, offset.z);
    const onB = { point: new THREE.Vector3(), distance: Infinity, faceIndex: -1 };
    const onA = { point: new THREE.Vector3(), distance: Infinity, faceIndex: -1 };
    // El tope solo poda cajas: un resultado más lejano que él (o ninguno) es holgura suficiente.
    const hit = bvhB.closestPointToGeometry(bvhA.geometry, toB, onB, onA, 0, this.clearanceMm);
    return hit ? Math.min(hit.distance, this.clearanceMm) : this.clearanceMm;
  }

  /**
   * `move` alargado para dejar la holgura deseada medida entre superficies (secante desde el punto en que libera, con
   * holgura ~0). Si moverse más no gana holgura (caras que siguen apoyadas o paralelas al eje), queda como está.
   */
  withClearance(move: SeparationMove): SeparationMove {
    if (!(this.clearanceMm > 0)) return move;
    let prev = { d: move.distanceMm, c: 0 };
    let d = move.distanceMm + this.clearanceMm;
    let c = this.clearanceAt(move.axis, move.sign * d);
    for (let i = 0; i < CLEARANCE_STEPS && c < this.clearanceMm - CLEARANCE_TOLERANCE_MM; i++) {
      const slope = (c - prev.c) / (d - prev.d);
      if (!(slope >= MIN_CLEARANCE_SLOPE)) break;
      const next = d + (this.clearanceMm - c) / slope;
      const cNext = this.clearanceAt(move.axis, move.sign * next);
      if (!(cNext > c)) break;
      prev = { d, c };
      d = next;
      c = cNext;
    }
    return { ...move, distanceMm: d - this.clearanceMm };
  }
}

/** Dirección interna con signo de un movimiento. */
export const moveDirection = (m: SeparationMove) => `${m.sign < 0 ? '-' : '+'}${AXES[m.axis]}` as AxisDirection;

/**
 * Movimiento de A por un eje que deja el par sin choque y con la holgura deseada (incluida en `distanceMm`): el más
 * corto entre los candidatos probados. `cheap` es el candidato de la regla barata (se prueba primero; si libera, gana
 * sin mirar otros). `zone` es la caja del choque (ejes internos).
 */
export function shortestSeparation(
  solids: SeparationSolids,
  zone: THREE.Box3,
  cheap: SeparationMove,
  clearanceMm: number,
): { direction: AxisDirection; distanceMm: number } {
  const probe = new SeparationProbe(solids, clearanceMm);
  const result = (freeing: SeparationMove) => {
    const m = probe.withClearance(freeing);
    return { direction: moveDirection(m), distanceMm: m.distanceMm + clearanceMm };
  };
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
