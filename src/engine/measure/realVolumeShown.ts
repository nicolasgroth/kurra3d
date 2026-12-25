/**
 * @file src/engine/measure/realVolumeShown.ts
 * @description Lo que se muestra del volumen real, en un solo lugar para el inspector, Medir y `measure_object`:
 * el volumen de mundo a informar (la unión si se unió; si no, la suma de siempre), si es aproximado, la suma de las
 * partes y la clave de la línea que lo explica. El resultado del motor es por malla local (`realVolume.ts`); el de
 * mundo es el local por |sx·sy·sz|.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import type { RealVolume, RealVolumeKind } from './realVolume';

/** Clave i18n de la línea del volumen real (ninguna sin cruce). */
export type RealVolumeNoteKey = 'realVolume.united' | 'realVolume.limit' | 'realVolume.failed' | 'realVolume.cavities' | 'realVolume.unverified';

/** Línea de cada resultado que no se unió. */
const APPROXIMATE_NOTE = {
  limit: 'realVolume.limit',
  failed: 'realVolume.failed',
  cavities: 'realVolume.cavities',
  unverified: 'realVolume.unverified',
} as const satisfies Partial<Record<RealVolumeKind, RealVolumeNoteKey>>;

export interface RealVolumeShown {
  /** Volumen a informar (mundo): el de la unión si se unió; si no, la suma. */
  volumeMm3: number;
  /** Suma de las partes (mundo): el volumen de siempre. */
  sumMm3: number;
  /** La suma es aproximada: hay (o podría haber) cruce y no se pudo unir, o no se pudo comprobar. */
  approximate: boolean;
  /** Línea que explica el número; null sin cruce. */
  noteKey: RealVolumeNoteKey | null;
  /** Partes que se cruzan (o podrían, sobre el tope), si se conoce. */
  count?: number;
}

/**
 * Volumen a mostrar. `sumMm3` es la suma de siempre ya en mundo (las estadísticas del objeto); `real`, el resultado
 * local del motor, si ya está (sin él, o sin cruce, sale la suma tal cual).
 */
export function shownRealVolume(sumMm3: number, real: RealVolume | undefined, scale: Vec3): RealVolumeShown {
  const plain: RealVolumeShown = { volumeMm3: sumMm3, sumMm3, approximate: false, noteKey: null };
  if (!real || real.kind === 'none') return plain;
  const count = real.count !== undefined && Number.isFinite(real.count) ? { count: real.count } : {};
  if (real.kind === 'united' && real.realMm3 !== undefined) {
    const k = Math.abs(scale[0] * scale[1] * scale[2]);
    return { volumeMm3: real.realMm3 * k, sumMm3, approximate: false, noteKey: 'realVolume.united', ...count };
  }
  // `united` sin volumen no debería llegar: si llega, el cruce está confirmado y falta la unión.
  return { ...plain, approximate: true, noteKey: APPROXIMATE_NOTE[real.kind === 'united' ? 'failed' : real.kind], ...count };
}
