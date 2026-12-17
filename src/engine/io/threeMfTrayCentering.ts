/**
 * @file src/engine/io/threeMfTrayCentering.ts
 * @description Bandejas centradas al exportar a 3MF (`docs/diseno/CENTRAR_BANDEJAS_3MF.md`). Cuando las placas del
 * laminador salen de los grupos raíz (no de placas reales), cada bandeja se centra en su cama según la caja XY de lo que
 * imprime: al importar un 3MF de varias bandejas, `importPlacement.ts` las deja una al lado de la otra sobre una sola
 * cama, y sin este paso ese corrimiento quedaba dentro del archivo. Todo lo del grupo raíz (ocultos, negativos y
 * subgrupos incluidos) se mueve junto, con el mismo mecanismo de las placas reales: `relativeToOrigin` de
 * `core/scene/plateExport.ts` y el corrimiento restado por objeto, que viaja como `plateOffset` en
 * `Metadata/kura_scene.json` para que Kurra Studio restaure cada objeto en su lugar de mundo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { relativeToOrigin } from '../../core/scene/plateExport';
import type { SceneGroup, SceneObject } from '../../types/kura';
import { applyTransformToMesh } from '../primitives';
import { rootGroupOf, type SlicerPlate } from './threeMfPlateAssign';

/** Objetos ya centrados (copias; los que no se mueven, la misma referencia) y el corrimiento [X, Z] de cada uno por id. */
export interface CenteredTrays {
  objects: SceneObject[];
  offsets: Record<string, [number, number]>;
}

/**
 * Amplía `box` ([X mín, X máx, Z mín, Z máx] de mundo) con los vértices del objeto en mundo: la misma transformación
 * (`applyTransformToMesh`) con la que el escritor escribe sus vértices.
 */
function growXZ(box: number[], o: SceneObject): void {
  const p = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale).positions;
  for (let i = 0; i + 2 < p.length; i += 3) {
    const x = p[i];
    const z = p[i + 2];
    if (x < box[0]) box[0] = x;
    if (x > box[1]) box[1] = x;
    if (z < box[2]) box[2] = z;
    if (z > box[3]) box[3] = z;
  }
}

/**
 * Centra cada bandeja (placa del laminador salida de un grupo raíz, con `rootId`) en su cama. `written`: objetos que se
 * escriben; los primeros `printed` son lo impreso, en el orden de los índices de `plates`. El centro de cada bandeja es
 * el de la caja XY de lo que imprime su grupo raíz; los objetos de ese grupo se trasladan −centro en X/Z (la cama los
 * vuelve a colocar con la celda de `slicerPlateShift`). Lo que no cae en ningún grupo raíz con bandeja (p. ej. lo
 * impreso sin grupo, que va con la primera placa) no cuenta para el centro y no se mueve: queda donde está respecto del
 * centro de la cama, sin `plateOffset`.
 */
export function centerTrays(
  written: readonly SceneObject[], printed: number, plates: readonly SlicerPlate[], groups: readonly SceneGroup[],
): CenteredTrays {
  const rootOf = rootGroupOf(groups);
  const centers = plates.map((plate) => {
    const box = [Infinity, -Infinity, Infinity, -Infinity];
    for (const i of plate.members) if (i < printed && rootOf(written[i].groupRef)?.id === plate.rootId) growXZ(box, written[i]);
    return box[0] <= box[1] && box[2] <= box[3] ? [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2] as [number, number] : null;
  });
  const centerOfRoot = new Map<string, [number, number]>();
  plates.forEach((plate, i) => {
    const center = centers[i];
    if (plate.rootId !== undefined && center) centerOfRoot.set(plate.rootId, center);
  });
  const offsets: Record<string, [number, number]> = {};
  const objects = written.map((o) => {
    const root = rootOf(o.groupRef);
    const center = root ? centerOfRoot.get(root.id) : undefined;
    if (!center) return o;
    const moved = relativeToOrigin(o, center);
    if (moved !== o) offsets[o.id] = [center[0], center[1]];
    return moved;
  });
  return { objects, offsets };
}
