/**
 * @file src/core/operations/partsOverlapWarning.ts
 * @description Aviso de Separar cuerpos y Separar por color cuando las partes del modelo se cruzan
 * (`docs/diseno/VOLUMEN_REAL_INSPECTOR.md`): las piezas no cambian (unirlas las fundiría, lo contrario de separar),
 * pero se dice cuántas partes se cruzan y cuánto suman de más (suma de las partes − volumen de la unión, en mundo).
 * Solo con cruce confirmado: sobre el tope o si la unión falla, no hay aviso. Misma función del motor que el inspector.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { engineWarning, type EngineWarning } from '../../engine/engineErrors';
import { computeRealVolume, worldRealVolume } from '../../engine/measure/realVolume';
import type { SceneObject } from '../../types/kura';

/** `PARTS_OVERLAP` con `count` y `extraMm3`, o null si las partes no se cruzan (o no se pudo comprobar). */
export async function partsOverlapWarning(obj: Pick<SceneObject, 'mesh' | 'scale'>): Promise<EngineWarning | null> {
  const local = await computeRealVolume(obj.mesh);
  if (local.kind !== 'united') return null;
  const r = worldRealVolume(local, obj.scale);
  if (r.realMm3 === undefined) return null;
  return engineWarning('PARTS_OVERLAP', { count: r.count ?? 2, extraMm3: r.sumMm3 - r.realMm3 });
}
