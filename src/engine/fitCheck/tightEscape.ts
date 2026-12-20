/**
 * @file src/engine/fitCheck/tightEscape.ts
 * @description Hacia dónde mover A para ganar la holgura que falta en un par «Justo» sin contacto, o `null` si moverla se
 * la quita por el otro lado (pieza encerrada en una cavidad, eje en su agujero, pieza en una ranura): entonces el
 * consejo solo ofrece agrandar el hueco. Se prueban los ejes que la alejan de la superficie cercana, el más alineado
 * primero: correrla lo que falta más la holgura deseada no debe cruzar ninguna superficie de B. La prueba es un cruce
 * BVH contra BVH (corta al primer toque): en pares densos cuesta mucho menos que volver a medir la distancia, y sirve
 * igual con piezas giradas y mallas que no cierran.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { AxisDirection } from '../../core/scene/displayAxes';
import type { PreparedBody } from './fitBodies';
import { moveDirection } from './separationSearch';

/** Parte del movimiento que aleja de la superficie cercana, como mínimo, para aconsejar ese eje. */
const MIN_GAIN = 0.5;
/** Falta de espacio que se tolera (mm): ruido de float32 de las mallas. */
const TOLERANCE_MM = 1e-3;
/** Posiciones intermedias probadas como máximo (una pieza más delgada que el recorrido no debe saltarse la pared). */
const MAX_STEPS = 8;

type SurfaceBody = Pick<PreparedBody, 'bvh' | 'geometry' | 'box'>;

/** Si las superficies de A y B no se cruzan en ningún punto al correr A `distanceMm` por un eje. */
function clearPath(a: SurfaceBody, b: SurfaceBody, axis: number, sign: 1 | -1, distanceMm: number): boolean {
  const thickness = Math.min(...[a.box, b.box].map((box) => box.max.getComponent(axis) - box.min.getComponent(axis)));
  const steps = Math.min(MAX_STEPS, Math.max(1, Math.ceil(distanceMm / Math.max(thickness, TOLERANCE_MM))));
  for (let i = steps; i > 0; i--) {
    // Correr A es lo mismo que correr B al revés, vista desde el BVH de A.
    const offset = new THREE.Vector3().setComponent(axis, (-sign * distanceMm * i) / steps);
    if (a.bvh.intersectsGeometry(b.geometry, new THREE.Matrix4().makeTranslation(offset.x, offset.y, offset.z))) return false;
  }
  return true;
}

/** `away`: de la superficie cercana de B hacia A (no nulo). `gapMm` > 0: la holgura medida entre las superficies. */
export function tightEscape(a: SurfaceBody, b: SurfaceBody, away: THREE.Vector3, gapMm: number, targetMm: number): AxisDirection | null {
  const unit = away.clone().normalize();
  const axes = [0, 1, 2]
    .map((axis) => ({ axis, sign: unit.getComponent(axis) < 0 ? -1 as const : 1 as const, gain: Math.abs(unit.getComponent(axis)) }))
    .filter((c) => c.gain >= MIN_GAIN)
    .sort((p, q) => q.gain - p.gain || p.axis - q.axis);
  for (const { axis, sign, gain } of axes) {
    // Por un eje inclinado respecto de la pared se gana (y se gasta enfrente) solo `gain` por mm movido.
    const distanceMm = (targetMm - gapMm + targetMm) / gain - TOLERANCE_MM;
    if (clearPath(a, b, axis, sign, distanceMm)) return moveDirection({ axis, sign, distanceMm });
  }
  return null;
}
