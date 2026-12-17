/**
 * @file src/core/operations/partsOverlapWarning.ts
 * @description Aviso de Separar cuerpos y Separar por color cuando las partes del modelo se cruzan
 * (`docs/diseno/VOLUMEN_REAL_INSPECTOR.md`): las piezas no cambian (unirlas las fundiría, lo contrario de separar),
 * pero se dice cuántas partes se cruzan y cuánto suman de más (suma de las partes − volumen de la unión, en mundo).
 * Solo con cruce confirmado (sobre el umbral de `crossingThresholdMm3`): sobre el tope, si la unión falla o si el
 * cálculo lanza, no hay aviso y las piezas salen igual. Misma función del motor que el inspector.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { engineWarning, type EngineWarning } from '../../engine/engineErrors';
import { isEngineModuleBroken } from '../../engine/manifoldLifecycle';
import { computeRealVolume, worldRealVolume } from '../../engine/measure/realVolume';
import type { ShellUnionOptions } from '../../engine/split/splitShellUnion';
import type { SceneObject } from '../../types/kura';

/**
 * `PARTS_OVERLAP` con `count` y `extraMm3`, o null si las partes no se cruzan, no se pudo comprobar o el cálculo
 * falló (incluso cargar Manifold): un aviso nunca impide entregar las piezas. Un error que deja inservible el módulo
 * (`isEngineModuleBroken`) sí se relanza, para que se descarte como en cualquier operación. `opts` solo para pruebas
 * (topes, unión).
 */
export async function partsOverlapWarning(obj: Pick<SceneObject, 'mesh' | 'scale'>, opts: ShellUnionOptions = {}): Promise<EngineWarning | null> {
  try {
    const local = await computeRealVolume(obj.mesh, opts);
    if (local.kind !== 'united') return null;
    const r = worldRealVolume(local, obj.scale);
    if (r.realMm3 === undefined) return null;
    return engineWarning('PARTS_OVERLAP', { count: r.count ?? 2, extraMm3: r.sumMm3 - r.realMm3 });
  } catch (err) {
    // Módulo inservible: se relanza para que se descarte (Separar fallaría igual en su próxima llamada al motor).
    if (isEngineModuleBroken(err)) throw err;
    return null;
  }
}
