/**
 * @file src/core/scene/unappliedNegatives.ts
 * @description Negativos sin aplicar que tocan lo que se exporta: no van en el archivo y la pieza sale sin ese hueco. Da
 * el aviso `EXPORT_NEGATIVE_NOT_APPLIED` que comparten el diálogo de exportar, el bus y el MCP sin interfaz.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { engineWarning, type EngineWarning } from '../../engine/engineErrors';
import type { SceneObject } from '../../types/kura';
import { isNegative } from './objectRole';
import { touchingHoleScope, type HoleTouch } from './sceneRules';

export interface UnappliedNegatives {
  /** Los que cortan de verdad y, aparte (`reason: 'unsure'`), los que solo se sabría al aplicar la resta. */
  warnings: EngineWarning[];
  /** Ids de los negativos nombrados en los avisos. */
  holeIds: ReadonlySet<string>;
}

const unique = (objects: readonly SceneObject[]) => [...new Set(objects)];
const listOf = (objects: readonly SceneObject[], field: 'name' | 'id') => objects.map((o) => o[field]).join(', ');

function warningOf(pairs: HoleTouch['pairs'], unsure: boolean): EngineWarning[] {
  if (pairs.length === 0) return [];
  const holes = unique(pairs.map((p) => p.hole));
  const pieces = unique(pairs.map((p) => p.solid));
  return [engineWarning('EXPORT_NEGATIVE_NOT_APPLIED', {
    count: holes.length, names: listOf(holes, 'name'), ids: listOf(holes, 'id'),
    pieceCount: pieces.length, pieces: listOf(pieces, 'name'),
    ...(unsure ? { reason: 'unsure' } : {}),
  })];
}

/**
 * Negativos visibles de `scene` que tocan alguna de las piezas `exportedIds`, estén o no en lo que se pidió exportar:
 * la pieza sale igual sin su hueco. `scene` va en las posiciones de la escena, sin el traslado de cada placa.
 */
export function unappliedNegatives(scene: readonly SceneObject[], exportedIds: Iterable<string>): UnappliedNegatives {
  const exported = new Set(exportedIds);
  const { pairs } = touchingHoleScope(scene.filter((o) => exported.has(o.id)), scene.filter((o) => isNegative(o) && o.visible));
  const cuts = pairs.filter((p) => p.sure);
  const maybe = pairs.filter((p) => !p.sure);
  return {
    warnings: [...warningOf(cuts, false), ...warningOf(maybe, true)],
    holeIds: new Set(pairs.map((p) => p.hole.id)),
  };
}
