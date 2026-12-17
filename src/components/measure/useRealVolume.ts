/**
 * @file src/components/measure/useRealVolume.ts
 * @description Volumen real de la pieza que se mira o mide (inspector y Medir): la suma de siempre mientras el Worker
 * calcula la unión de las partes que se cruzan (`store/realVolumeRequest.ts`), marcada como aproximada si tarda más
 * de `PENDING_MARK_MS` (una pieza cuyas partes ni se tocan resuelve antes y no parpadea); luego el de la unión o la
 * suma aproximada. Solo muestra el resultado de la malla actual: cambiar de pieza descarta el pendiente. El valor de
 * mundo es el local por |sx·sy·sz|. No recorre la malla en cada pantalla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect, useMemo, useState } from 'react';
import type { RealVolume } from '../../engine/measure/realVolume';
import { mayHaveCrossingParts, peekRealVolume, requestRealVolume } from '../../store/realVolumeRequest';
import type { SceneObject } from '../../types/kura';

/** Tras este tiempo calculando, la suma se marca como aproximada. */
export const PENDING_MARK_MS = 300;

export type RealVolumeStatus = 'none' | 'pending' | 'united' | 'limit' | 'failed';

export interface RealVolumeView {
  status: RealVolumeStatus;
  /** Volumen a mostrar (mundo): el de la unión si se unió; si no, la suma. */
  volumeMm3: number;
  /** Suma de las partes (mundo): el volumen de siempre. */
  sumMm3: number;
  /** Marcar el valor como aproximado (calculando hace rato, sobre el tope o la unión falló). */
  approximate: boolean;
}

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
    void requestRealVolume({ mesh, stats }).then((r) => {
      if (live) setGot({ mesh, r });
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [mesh, stats, wanted, cached]);

  if (!obj) return null;
  const k = Math.abs(obj.scale[0] * obj.scale[1] * obj.scale[2]);
  const sumMm3 = obj.stats.volumeMm3 * k;
  const plain = { volumeMm3: sumMm3, sumMm3 };
  if (!wanted) return { status: 'none', ...plain, approximate: false };
  const r = cached ?? (got && got.mesh === mesh ? got.r : undefined);
  if (!r) return { status: 'pending', ...plain, approximate: late === mesh };
  if (r.kind === 'united' && r.realMm3 !== undefined) return { status: 'united', volumeMm3: r.realMm3 * k, sumMm3, approximate: false };
  if (r.kind === 'limit' || r.kind === 'failed') return { status: r.kind, ...plain, approximate: true };
  return { status: 'none', ...plain, approximate: false };
}
