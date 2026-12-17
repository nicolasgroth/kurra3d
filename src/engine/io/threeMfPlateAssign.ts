/**
 * @file src/engine/io/threeMfPlateAssign.ts
 * @description Placas del laminador de un 3MF (Bambu Studio / OrcaSlicer): con placas reales de la escena, ellas mandan
 * (en su orden, vacías incluidas); sin ellas, en la escena completa, un grupo raíz por placa. Lo usan el escritor
 * (`threeMfExport.ts`) y la regla de qué partes salen juntas (`threeMfPieces.ts`), para que ambos vean las mismas placas.
 * Cada placa de grupo raíz lleva el id de su grupo (`rootId`), con el que el escritor centra la bandeja en su cama
 * (`threeMfTrayCentering.ts`). Extraído de `threeMfExport.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneGroup, SceneObject } from '../../types/kura';
import type { ThreeMfPlateLayout } from './threeMfExport';

/** Placa del laminador: nombre e índices de lo impreso que lleva. */
export interface SlicerPlate {
  name: string;
  members: Set<number>;
  /** Id del grupo raíz del que sale la placa (solo sin placas reales); su bandeja se centra en la cama. */
  rootId?: string;
}

/** Lo que decide las placas: los grupos de la escena completa y las placas reales. */
export interface SlicerPlateScene {
  /** Árbol de grupos (solo en el 3MF de escena completa). */
  groups?: readonly SceneGroup[];
  plateLayout?: ThreeMfPlateLayout;
}

/**
 * Placas del laminador desde las placas reales, en su orden y con las vacías incluidas (el laminador guarda una placa
 * vacía como `<plate>` sin `<model_instance>`): así la numeración y la celda de la rejilla calzan con la app. null si
 * quedan menos de dos placas o ninguna con piezas.
 */
function realPlates(printed: readonly SceneObject[], layout: ThreeMfPlateLayout): SlicerPlate[] | null {
  const index = new Map(printed.map((o, i) => [o.id, i]));
  const owned = new Set<number>();
  const plates: SlicerPlate[] = [];
  for (const plate of layout.plates) {
    const members = new Set<number>();
    for (const id of plate.objectIds) {
      const i = index.get(id);
      if (i === undefined || owned.has(i)) continue;
      members.add(i);
      owned.add(i);
    }
    plates.push({ name: plate.name, members });
  }
  // Lo impreso que no nombra ninguna placa (no debería pasar) va con la primera: nunca queda fuera del archivo.
  if (plates.length > 0) for (let i = 0; i < printed.length; i++) if (!owned.has(i)) plates[0].members.add(i);
  return plates.length >= 2 && owned.size > 0 ? plates : null;
}

/** Grupo raíz de un grupo (por id), acotado ante ciclos; undefined si el id no es de ningún grupo. */
export function rootGroupOf(groups: readonly SceneGroup[]): (id: string | undefined) => SceneGroup | undefined {
  const byId = new Map(groups.map((g) => [g.id, g]));
  return (id) => {
    let g = id !== undefined ? byId.get(id) : undefined;
    for (let steps = 0; g?.parentId !== undefined && byId.has(g.parentId) && steps < groups.length; steps++) g = byId.get(g.parentId);
    return g;
  };
}

/**
 * Placas del laminador: una por grupo raíz con algo impreso, si son dos o más. Lo impreso que no está en ningún grupo va
 * con la primera, como en `realPlates` (nunca queda fuera del archivo); no es parte de su bandeja (`rootId`).
 */
function scenePlates(printed: readonly SceneObject[], groups: readonly SceneGroup[]): SlicerPlate[] | null {
  const rootOf = rootGroupOf(groups);
  const plates = new Map<string, SlicerPlate>();
  const loose: number[] = [];
  for (let i = 0; i < printed.length; i++) {
    const root = rootOf(printed[i].groupRef);
    if (!root) {
      loose.push(i);
      continue;
    }
    let plate = plates.get(root.id);
    if (!plate) plates.set(root.id, (plate = { name: root.name, members: new Set(), rootId: root.id }));
    plate.members.add(i);
  }
  if (plates.size < 2) return null;
  const list = [...plates.values()];
  for (const i of loose) list[0].members.add(i);
  return list;
}

/**
 * Placas del laminador de lo impreso (`printed`) y la placa (desde 0) de cada objeto impreso. Con placas reales, ellas
 * definen las placas; sin ellas, los grupos raíz de la escena completa. Un `plateLayout` que solo trae `scenePlates` (una
 * placa en el origen) no cambia las placas del laminador. `plates` null = una sola placa implícita.
 */
export function slicerPlatesOf(printed: readonly SceneObject[], scene: SlicerPlateScene): { plates: SlicerPlate[] | null; plateIndex: number[] } {
  const { plateLayout, groups } = scene;
  const realLayout = plateLayout && (plateLayout.plates.length > 0 || plateLayout.offsets) ? plateLayout : undefined;
  const plates = realLayout ? realPlates(printed, realLayout) : groups ? scenePlates(printed, groups) : null;
  const plateIndex = new Array<number>(printed.length).fill(0);
  plates?.forEach((p, i) => p.members.forEach((m) => { plateIndex[m] = i; }));
  return { plates, plateIndex };
}
