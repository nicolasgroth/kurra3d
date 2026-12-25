/**
 * @file src/engine/fitCheck/fitRecommendations.ts
 * @description Recomendaciones por regla de "Comprobar encaje" (texto por i18n con `{ key, params }`,
 * sin IA): separar, agrandar el alojamiento o dar holgura (sin ofrecer separar una pieza encerrada), con cifras en
 * mm y posiciones en ejes del usuario; y el resumen general (pares revisados, cuántos chocan, cuántos justos, peor caso).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { userAxisLabel, userDirectionOfInternal, type AxisDirection, type AxisName } from '../../core/scene/displayAxes';
import type { Vec3 } from '../../types/kura';
import type { FitMessage, FitPairResult, FitCheckSummary } from './fitCheckTypes';
import type { FitResolution } from './fitResolution';

export const r2 = (v: number) => Math.round(v * 100) / 100 + 0;
/**
 * Lo que una cifra de «separa» puede pasar de la centésima sin subirla (mm): ruido de float32 de las mallas y del
 * espesor medido sobre ellas (del orden de 1e-6 mm en piezas de decenas de mm).
 */
const CEIL_SLACK_MM = 1e-4;
/** Hacia arriba a la centésima (cifra de «separa»: moverse lo que dice deja al menos la holgura pedida). */
export const ceil2 = (v: number) => Math.ceil((v - CEIL_SLACK_MM) * 100) / 100 + 0;
const at = (p: Vec3) => ({ x: r2(p[0]), y: r2(p[1]), z: r2(p[2]) });

/**
 * Volumen que se muestra con 2 decimales (mm³). Un choque más chico redondearía a «0 mm³»: su texto dice «menos de»
 * esta cifra (claves `…Tiny`).
 */
export const FIT_VOLUME_TEXT_FLOOR_MM3 = 0.01;

/** Un volumen de choque que con 2 decimales se leería «0 mm³»: se escribe «menos de 0,01 mm³» (texto y panel). */
export function volumeBelowTextFloor(volumeMm3: number): boolean {
  return r2(volumeMm3) < FIT_VOLUME_TEXT_FLOOR_MM3;
}

/** Parámetros de volumen y sufijo de la clave: «menos de 0,01 mm³» si redondearía a 0. */
function volumeText(volumeMm3: number): { suffix: '' | 'Tiny'; params: Record<string, number> } {
  if (!volumeBelowTextFloor(volumeMm3)) return { suffix: '', params: { volumeMm3: r2(volumeMm3) } };
  return { suffix: 'Tiny', params: { volumeMm3: Number(volumeMm3.toPrecision(2)), volumeUnderMm3: FIT_VOLUME_TEXT_FLOOR_MM3 } };
}

/** Recomendación de un choque. `point` en ejes del usuario. */
export function interferenceRecommendation(
  names: { a: string; b: string },
  volumeMm3: number,
  point: Vec3,
  resolution: FitResolution,
): FitMessage {
  const volume = volumeText(volumeMm3);
  if (resolution.kind === 'enlarge') {
    const axes = resolution.axes.map((ax: AxisName) => userAxisLabel(ax)).sort().join(', ');
    return {
      key: `fitCheck.rec.enlarge${volume.suffix}`,
      params: { inner: resolution.inner.name, outer: resolution.outer.name, ...volume.params, ...at(point), perSideMm: r2(resolution.perSideMm), axes },
      estimate: true,
    };
  }
  return {
    key: `fitCheck.rec.separate${volume.suffix}`,
    params: { a: names.a, b: names.b, ...volume.params, ...at(point), distanceMm: ceil2(resolution.distanceMm), direction: userDirectionOfInternal(resolution.direction) },
    estimate: true,
  };
}

/**
 * Recomendación de una holgura menor que la deseada. `direction` interna: de B hacia A; `null` si moverla no la libera o
 * le quita la holgura del otro lado (pieza encerrada, eje en su agujero): entonces solo agrandar el hueco o achicar la pieza
 * (`fitCheck.rec.tightEnclosed`).
 */
export function tightRecommendation(
  names: { a: string; b: string },
  gapMm: number,
  targetMm: number,
  point: Vec3,
  direction: AxisDirection | null,
): FitMessage {
  const params = { a: names.a, b: names.b, gapMm: r2(gapMm), targetMm: r2(targetMm), missingMm: r2(targetMm - gapMm), ...at(point) };
  if (direction === null) return { key: 'fitCheck.rec.tightEnclosed', params };
  return { key: 'fitCheck.rec.tight', params: { ...params, direction: userDirectionOfInternal(direction) } };
}

const EDGE_CONTACT = 'fitCheck.rec.edgeContact';

/** El par solo se toca, o casi, en una arista o un punto. */
export const isEdgeContact = (p: FitPairResult): boolean => p.recommendation?.key === EDGE_CONTACT;

/** Dos piezas que solo se tocan, o casi, en una arista o un punto: no encajan entre sí (no hay cara de contacto). */
export function edgeContactRecommendation(names: { a: string; b: string }, targetMm: number, point: Vec3): FitMessage {
  return { key: EDGE_CONTACT, params: { a: names.a, b: names.b, targetMm: r2(targetMm), ...at(point) } };
}

/** Peor par: mayor choque; si no hay, menor holgura justa. */
export function worstPair(pairs: readonly FitPairResult[]): FitCheckSummary['worst'] {
  const clash = pairs.filter((p) => p.status === 'interferes').sort((p, q) => q.interference!.volumeMm3 - p.interference!.volumeMm3)[0];
  if (clash) return { aId: clash.aId, bId: clash.bId, status: clash.status, volumeMm3: clash.interference!.volumeMm3 };
  const tight = pairs.filter((p) => p.status === 'tight').sort((p, q) => (p.clearanceMm ?? 0) - (q.clearanceMm ?? 0))[0];
  return tight ? { aId: tight.aId, bId: tight.bId, status: tight.status, clearanceMm: tight.clearanceMm ?? 0 } : null;
}

/** Frase de resumen general. */
export function summaryMessage(objects: number, possible: number, evaluated: number, pairs: readonly FitPairResult[]): FitMessage {
  if (possible === 0) return { key: 'fitCheck.summary.none', params: { objects } };
  const clashes = pairs.filter((p) => p.status === 'interferes').length;
  const tight = pairs.filter((p) => p.status === 'tight').length;
  // Nada que corregir, pero tampoco «todo calza»: hay pares que se tocan sin cara de contacto.
  const edges = pairs.filter(isEdgeContact).length;
  if (clashes + tight === 0 && edges > 0) return { key: 'fitCheck.summary.edgeContact', params: { pairs: evaluated, count: edges } };
  if (clashes + tight === 0) return { key: 'fitCheck.summary.clean', params: { pairs: evaluated } };
  const worst = worstPair(pairs)!;
  const w = pairs.find((p) => p.aId === worst.aId && p.bId === worst.bId)!;
  return { key: 'fitCheck.summary.issues', params: { pairs: evaluated, clashes, tight, a: w.aName, b: w.bName } };
}
