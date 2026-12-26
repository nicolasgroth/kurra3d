/**
 * @file src/store/straightenImport.ts
 * @description «Enderezar» lo importado de un OBJ que no dice qué eje va hacia arriba y llegó acostado: gira −90° en X
 * todas las piezas del archivo como un bloque (de Z arriba al Y arriba de la escena, lo mismo que hace el lector con un
 * OBJ que declara Z) y apoya el bloque en la cama. El bloque queda donde estaba, salvo que de pie pise a otra pieza:
 * entonces va al primer hueco libre. Aquí viven el cálculo y la acción del aviso; el paso de deshacer lo pone el store.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { keepClearOfOthers, type BedSize } from '../core/scene/freeSpot';
import { rigidPivot, rigidTransformPatches } from '../core/scene/groupTransform';
import { exactWorldBounds } from '../core/scene/meshBox';
import { plateToolBlockReason } from '../core/scene/viewMode';
import type { SceneObject, Vec3 } from '../types/kura';
import { placementBedSize } from './bedSize';
import type { StoreContext } from './storeContext';

/** Giro que lleva Z arriba (el archivo) a Y arriba (la escena): (x, y, z) → (x, z, −y). */
const Z_UP_TO_SCENE: Vec3 = [-Math.PI / 2, 0, 0];

/** Bloque girado y apoyado en la cama, sin pisar a `others`; `fits` es falso si no quedó hueco dentro de la cama. */
export function straightenBlock(
  block: readonly SceneObject[], others: readonly SceneObject[], bed: BedSize | null,
): { objects: SceneObject[]; fits: boolean } {
  const turned = rigidTransformPatches(block, rigidPivot(block, { rotation: Z_UP_TO_SCENE }), { rotation: Z_UP_TO_SCENE })
    .map((patch, i): SceneObject => ({ ...block[i], position: patch.position, rotation: patch.rotation }));
  const bottom = Math.min(...turned.map((o) => exactWorldBounds(o).minY));
  const resting = turned.map((o): SceneObject => ({ ...o, position: [o.position[0], o.position[1] - bottom, o.position[2]] }));
  const { parts, fits } = keepClearOfOthers(others, resting, bed);
  return { objects: parts, fits };
}

/** Pieza importada con el giro que tenía al salir el aviso. */
export type ImportedPose = Pick<SceneObject, 'id' | 'rotation'>;

const sameRotation = (a: Vec3, b: Vec3): boolean => a.every((v, i) => v === b[i]);

/**
 * Endereza lo importado de cada archivo (`files`: sus piezas), cada uno como su propio bloque y todos en un solo paso de
 * deshacer. Las piezas ya borradas no cuentan, y las que ya no tienen el giro de `files` (se corrigieron a mano) no se
 * tocan y el resultado lo dice. Si no queda ninguna, o si alguna está bloqueada, no cambia nada y lo dice.
 */
export function straightenImported({ get, set, tr, pushHistory }: Pick<StoreContext, 'get' | 'set' | 'tr' | 'pushHistory'>, files: readonly (readonly ImportedPose[])[]): boolean {
  let scene = get().objects;
  let turnedByHand = false;
  const blocks = files
    .map((pieces) => {
      const asRead = new Map(pieces.map((p) => [p.id, p.rotation]));
      const present = scene.filter((o) => asRead.has(o.id));
      const block = present.filter((o) => sameRotation(o.rotation, asRead.get(o.id)!));
      turnedByHand ||= block.length < present.length;
      return block;
    })
    .filter((block) => block.length > 0);
  if (blocks.length === 0) {
    get().addToast(tr('import.straightenNothing'), 'info');
    return false;
  }
  const blockedView = plateToolBlockReason(get().layout);
  if (blockedView || blocks.flat().some((o) => o.locked)) {
    get().addToast(tr(blockedView ?? 'store.error.locked'), 'info');
    return false;
  }
  let allFit = true;
  for (const block of blocks) {
    const ids = new Set(block.map((o) => o.id));
    const others = scene.filter((o) => !ids.has(o.id));
    const { objects, fits } = straightenBlock(block, others, placementBedSize(get(), block[0].plateRef));
    const byId = new Map(objects.map((o) => [o.id, o]));
    scene = scene.map((o) => byId.get(o.id) ?? o);
    allFit &&= fits;
  }
  pushHistory();
  set({ objects: scene });
  const done = tr('import.straightened', { count: blocks.length });
  get().addResultToast(turnedByHand ? `${done} ${tr('import.straightenedRest')}` : done);
  if (!allFit) get().addToast(tr('toast.placedOutsideBed'), 'warning');
  get().requestCameraPreset('fit', blocks.flat().map((o) => o.id));
  return true;
}
