/**
 * @file src/store/repeatParamsLoss.ts
 * @description Qué piezas dejaría sin edición por parámetros «Repetir la última acción» (F4), para preguntar una sola
 * vez antes de repetir aunque la acción se aplique pieza por pieza (ahuecar, espejar o simplificar varias).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { withAddonPosts } from '../core/operations/addonPostMerge';
import { isReference } from '../core/scene/objectRole';
import { resolveHoleScope, touchingHoleScope } from '../core/scene/sceneRules';
import type { TranslationKey } from '../i18n';
import type { LanguageCode, SceneObject } from '../types/kura';
import { holeScopeLines } from './holeScopeLabel';
import { useOffscreenPieces } from './offscreenPieces';
import type { ParamsLossRequest } from './parametricLossGuard';
import type { RepeatRecord } from './quickActionsTypes';

/**
 * Pregunta que corresponde a repetir `rec` sobre la selección, o `null` si esa acción no quita parámetros. Las piezas
 * que la acción rechazaría (bloqueadas, referencias) no entran: la propia acción da su aviso.
 */
export function repeatLossRequest(rec: RepeatRecord, scene: { language: LanguageCode; objects: SceneObject[]; selectedIds: string[] }): ParamsLossRequest | null {
  const selected = scene.objects.filter((o) => scene.selectedIds.includes(o.id));
  const free = selected.filter((o) => !o.locked);
  const solids = free.filter((o) => !isReference(o));
  const of = (operation: TranslationKey, pieces: SceneObject[], ignoreLock = false): ParamsLossRequest => ({ operation, pieces, ignoreLock });
  switch (rec.kind) {
    case 'hollow':
      return of('rediseno.action.hollow', solids);
    case 'mirror':
      return of('menu.mirror', free, true);
    case 'simplify':
      return { ...of('rediseno.action.simplify', free), conditional: true };
    case 'planeCut': {
      const first = free[0];
      return of('dialog.cut.title', first && !isReference(first) ? [first] : []);
    }
    case 'applyHoles': {
      const scope = resolveHoleScope(scene.objects, scene.selectedIds);
      if (scope.solids.length === 0 || scope.holes.length === 0) return null;
      const touching = touchingHoleScope(scope.solids, scope.holes);
      return {
        ...of('rediseno.action.applyHoles', withAddonPosts(scope.solids, touching.solids)),
        conditional: !touching.pairs.some((p) => p.sure),
        detail: holeScopeLines(scene.language, scene.objects, scene.selectedIds, useOffscreenPieces.getState().ids).join(' '),
      };
    }
    case 'combine': {
      const refused = selected.length < 2 || solids.length < selected.length || new Set(selected.map((o) => o.role)).size > 1;
      return refused ? null : of('rediseno.action.combine', selected);
    }
    default:
      return null;
  }
}
