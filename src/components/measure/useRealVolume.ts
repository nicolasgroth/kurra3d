/**
 * @file src/components/measure/useRealVolume.ts
 * @description Volumen real de la pieza que se mira o mide (inspector y Medir): la suma de siempre mientras el Worker
 * calcula la unión de las partes que se cruzan (`store/realVolumeRequest.ts`), marcada como aproximada si tarda más
 * de `PENDING_MARK_MS` (una pieza cuyas partes ni se tocan resuelve antes y no parpadea); luego el de la unión o la
 * suma aproximada (`shownRealVolume`, lo mismo que `measure_object`). Solo muestra el resultado de la malla actual:
 * cambiar de pieza suelta el pedido anterior, que se quita de la cola o se cancela si nadie más lo mira. No recorre la
 * malla en cada pantalla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect, useMemo, useState } from 'react';
import type { RealVolume } from '../../engine/measure/realVolume';
import { shownRealVolume, type RealVolumeShown } from '../../engine/measure/realVolumeShown';
import { mayHaveCrossingParts, peekRealVolume, watchRealVolume } from '../../store/realVolumeRequest';
import type { SceneObject } from '../../types/kura';

/** Tras este tiempo calculando, la suma se marca como aproximada. */
export const PENDING_MARK_MS = 300;

export type RealVolumeStatus = 'none' | 'pending' | 'united' | 'limit' | 'failed' | 'cavities' | 'unverified';

/** Lo que se muestra (`shownRealVolume`) y en qué va el cálculo; calculando, `approximate` si ya tardó. */
export interface RealVolumeView extends RealVolumeShown {
  status: RealVolumeStatus;
}

const STATUS_OF_NOTE = {
  'realVolume.united': 'united',
  'realVolume.limit': 'limit',
  'realVolume.failed': 'failed',
  'realVolume.cavities': 'cavities',
  'realVolume.unverified': 'unverified',
} as const satisfies Record<NonNullable<RealVolumeShown['noteKey']>, RealVolumeStatus>;

type Piece = Pick<SceneObject, 'mesh' | 'stats' | 'scale'>;

export function useRealVolume(obj: Piece | undefined): RealVolumeView | null {
  const mesh = obj?.mesh;
  const stats = obj?.stats;
  const wanted = useMemo(() => (mesh && stats ? mayHaveCrossingParts({ mesh, stats }) : false), [mesh, stats]);
  const [got, setGot] = useState<{ mesh: object; r: RealVolume } | null>(null);
  const [late, setLate] = useState<object | null>(null);
  const cached = mesh && wanted ? peekRealVolume(mesh) : undefined;

  useEffect(() => {
    if (!mesh || !stats || !wanted || cached) return;
    let live = true;
    const timer = setTimeout(() => live && setLate(mesh), PENDING_MARK_MS);
    // Al cambiar de pieza (o cerrarse) se suelta: si nadie más la mira, el pedido se quita de la cola o se cancela.
    const watch = watchRealVolume({ mesh, stats });
    void watch.promise.then((r) => {
      if (live) setGot({ mesh, r });
    });
    return () => {
      live = false;
      clearTimeout(timer);
      watch.release();
    };
  }, [mesh, stats, wanted, cached]);

  if (!obj) return null;
  const sumMm3 = obj.stats.volumeMm3 * Math.abs(obj.scale[0] * obj.scale[1] * obj.scale[2]);
  const r = wanted ? (cached ?? (got && got.mesh === mesh ? got.r : undefined)) : undefined;
  const shown = shownRealVolume(sumMm3, r, obj.scale);
  if (wanted && !r) return { ...shown, status: 'pending', approximate: late === mesh };
  return { ...shown, status: shown.noteKey ? STATUS_OF_NOTE[shown.noteKey] : 'none' };
}
