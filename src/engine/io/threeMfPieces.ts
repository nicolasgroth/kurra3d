/**
 * @file src/engine/io/threeMfPieces.ts
 * @description Cada pieza como un objeto con sus partes en el 3MF (lote feat/exportar-piezas-3mf). `piecePartGroups` es la
 * única regla de qué partes salen juntas: la usan el escritor (`threeMfExport.ts`) y el diálogo de exportación (vía
 * `exportedPieceGroups` y `store/pieceExportPreview.ts`). Las partes visibles de una misma pieza (`pieceRef`) que quedan
 * en la misma placa, si son dos o más, salen como un `<object>` contenedor con un `<component>` por parte; los agregados
 * (imanes, postes) siguen sueltos, como siempre. También arma el XML del contenedor en el modelo y en
 * `Metadata/model_settings.config` (Bambu Studio / OrcaSlicer: una `<part>` por parte, con su nombre y su extrusor).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../../types/kura';
import { principalPart } from '../../core/scene/pieceLinks';
import { exportableObjects } from './stl';
import { slicerPlatesOf, type SlicerPlateScene } from './threeMfPlateAssign';

/**
 * Grupos de partes que salen como un objeto: índices de `printed` (lo que se imprime, en el orden del archivo), cada
 * grupo con dos o más partes de una misma pieza y una misma placa (`plateOf`; sin placas, todas en la misma). Los
 * agregados no entran: siguen a su anfitriona por su cuenta. Ordenados por su primera parte.
 */
export function piecePartGroups(
  printed: readonly SceneObject[],
  plateOf: (index: number) => number | string | null = () => 0,
): number[][] {
  const byKey = new Map<string, number[]>();
  printed.forEach((o, i) => {
    if (o.pieceRef === undefined || o.metadata?.addon) return;
    const key = `${o.pieceRef}\u0000${String(plateOf(i))}`;
    const list = byKey.get(key);
    if (list) list.push(i);
    else byKey.set(key, [i]);
  });
  return [...byKey.values()].filter((g) => g.length >= 2).sort((a, b) => a[0] - b[0]);
}

/**
 * Piezas que saldrían como un objeto con sus partes si `objects` se escribe en un solo 3MF con estas placas (misma
 * selección de lo impreso y misma asignación de placas que el escritor). Cada grupo, con sus objetos.
 */
export function exportedPieceGroups(objects: readonly SceneObject[], scene: SlicerPlateScene = {}): SceneObject[][] {
  const printed = exportableObjects(objects);
  const { plateIndex } = slicerPlatesOf(printed, scene);
  return piecePartGroups(printed, (i) => plateIndex[i]).map((g) => g.map((i) => printed[i]));
}

/** Datos de una parte para su contenedor (ya escapados). */
export interface ContainerPart {
  /** Id del `<object>` de malla de la parte. */
  objectId: number;
  name: string;
  /** Extrusor de su color base (desde 1). */
  extruder: number;
  /** Filamentos que usa (desde 1; base primero, luego los de la pintura por cara). */
  slots: readonly number[];
}

/** Índice en `members` de la parte principal de la pieza (la de mayor volumen), o 0 (la primera). */
export function principalIndex(members: readonly SceneObject[]): number {
  const principal = principalPart(members);
  return principal ? Math.max(0, members.indexOf(principal)) : 0;
}

/** `<object>` contenedor del modelo: un `<component>` por parte, sin transformación (las mallas ya van en mundo). */
export function containerObjectXml(id: number, escapedName: string, parts: readonly ContainerPart[]): string {
  return (
    `    <object id="${id}" type="model" name="${escapedName}">\n      <components>\n` +
    parts.map((p) => `        <component objectid="${p.objectId}" />\n`).join('') +
    `      </components>\n    </object>\n`
  );
}

/**
 * `<object>` del contenedor en `model_settings.config`: su nombre, el extrusor de la parte principal (`principal`, índice
 * en `parts`, la misma de la que sale el nombre), los filamentos de todas sus partes (`filament_slots`, si son dos o
 * más, como un objeto de una parte con pintura) y una `<part>` por parte.
 */
export function containerSettingsXml(id: number, escapedName: string, parts: readonly ContainerPart[], principal = 0): string {
  const slots = [...new Set(parts.flatMap((p) => p.slots))];
  const slotsMeta = slots.length > 1 ? `\n    <metadata key="filament_slots" value="${slots.join(',')}"/>` : '';
  return (
    `  <object id="${id}">\n` +
    `    <metadata key="name" value="${escapedName}"/>\n` +
    `    <metadata key="extruder" value="${(parts[principal] ?? parts[0]).extruder}"/>${slotsMeta}\n` +
    parts.map((p) =>
      `    <part id="${p.objectId}" subtype="normal_part">\n` +
      `      <metadata key="name" value="${p.name}"/>\n` +
      `      <metadata key="extruder" value="${p.extruder}"/>\n` +
      `    </part>\n`,
    ).join('') +
    `  </object>`
  );
}
