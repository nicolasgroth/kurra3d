/**
 * @file src/components/foco/transformValues.ts
 * @description Convierte y valida los valores de transformación en los ejes del usuario.
 * Valores del panel en ejes del usuario. Se mantienen sin redondear hasta
 * mostrarlos para que editar un eje no altere los otros dos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { MathUtils } from 'three';
import {
  fromUserPosition, fromUserRotation, fromUserScale,
  toUserPosition, toUserRotation, toUserScale,
} from '../../core/scene/displayAxes';
import { MAX_ABS_COORDINATE, MAX_SCALE, MIN_SCALE, type TransformPatch } from '../../store/transformLimits';
import type { SceneObject, TransformMode, UnitSystem, Vec3 } from '../../types/kura';
import { fromMm, toMm } from '../../utils/units';
import { fromPlateRelative, toPlateRelative } from '../inspector/plateRelativePosition';

export function transformValues(piece: Pick<SceneObject, 'position' | 'rotation' | 'scale'>, mode: TransformMode, unit: UnitSystem, offset: Vec3): Vec3 {
  switch (mode) {
    case 'translate': return toUserPosition(toPlateRelative(piece.position, offset)).map(v => fromMm(v, unit)) as Vec3;
    case 'rotate': return toUserRotation(piece.rotation).map(MathUtils.radToDeg) as Vec3;
    case 'scale': return toUserScale(piece.scale).map(v => Math.abs(v) * 100) as Vec3;
  }
}

export function transformPatch(values: Vec3, mode: TransformMode, unit: UnitSystem, offset: Vec3): TransformPatch {
  switch (mode) {
    case 'translate': return { position: fromPlateRelative(fromUserPosition(values.map(v => toMm(v, unit)) as Vec3), offset) };
    case 'rotate': return { rotation: fromUserRotation(values.map(MathUtils.degToRad) as Vec3) };
    case 'scale': return { scale: fromUserScale(values.map(v => v / 100) as Vec3) };
  }
}

export function absoluteRange(
  mode: TransformMode, axis: number, unit: UnitSystem, offset: Vec3, values: Vec3, linked: boolean,
): [number, number] {
  if (mode === 'rotate') return [-36000, 36000]; // Igual que el inspector, en grados.
  if (mode === 'translate') {
    const origin = toUserPosition(offset)[axis];
    return [fromMm(-MAX_ABS_COORDINATE - origin, unit), fromMm(MAX_ABS_COORDINATE - origin, unit)];
  }
  if (!linked) return [MIN_SCALE * 100, MAX_SCALE * 100];
  // Si se conserva la proporción, el eje más restrictivo limita a los tres.
  return [
    MIN_SCALE * 100 * (values[axis] / Math.min(...values)),
    MAX_SCALE * 100 * (values[axis] / Math.max(...values)),
  ];
}

export function withAxis(current: Vec3, axis: number, value: number, linked: boolean): Vec3 {
  if (linked) return current.map(v => v / current[axis] * value) as Vec3;
  const result: Vec3 = [...current];
  result[axis] = value;
  return result;
}

export function sameValues(a: Vec3, b: Vec3) {
  return a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
}
