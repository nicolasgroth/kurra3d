/**
 * @file src/engine/__tests__/trayScenes.ts
 * @description Escenas fijas de dos bandejas para las pruebas de «bandejas centradas al exportar a 3MF»: dos grupos raíz
 * «Placa 1» y «Placa 2» puestos uno al lado del otro sobre una sola cama (como los deja `importPlacement.ts` al importar
 * un 3MF de varias bandejas), con una pieza de dos partes, una oculta, un negativo y un subgrupo. Mallas armadas a mano
 * (sin Manifold) para que los bytes del 3MF sean siempre los mismos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneGroup, SceneObject } from '../../types/kura';
import type { ThreeMfPlateLayout } from '../io/threeMfExport';
import { BASE_COLOR, LOGO_COLOR, LOOSE_COLOR, part } from './piecesExportScenes';

export const TRAY_BED = { widthMm: 256, depthMm: 256 };

/** Grupos raíz de las dos bandejas; el negativo de la 2 va en un subgrupo. */
export const TRAY_GROUPS: SceneGroup[] = [
  { id: 'b1', name: 'Placa 1', visible: true, locked: false, collapsed: false },
  { id: 'b2', name: 'Placa 2', visible: true, locked: false, collapsed: true },
  { id: 'b2s', name: 'Detalle', parentId: 'b2', visible: true, locked: false, collapsed: false },
];

/**
 * Bandeja 1 (X de −130 a −10) y bandeja 2 (X de 0 a 100, corrida 6 mm en Z), sin centrar en ninguna cama: lo impreso de
 * la 1 mide 120 × 60 mm y lo de la 2, 100 × 40 mm. Cada bandeja trae una pieza de dos partes (base y logo) y una suelta;
 * la 1, además, una caja oculta fuera de lo impreso, y la 2 un negativo en su subgrupo.
 */
export function twoTrays(): SceneObject[] {
  return [
    part('B1 base', 20, BASE_COLOR, [-120, 0, -20], { groupRef: 'b1', pieceRef: 'p1' }),
    part('B1 logo', 6, LOGO_COLOR, [-120, 17, -20], { groupRef: 'b1', pieceRef: 'p1' }),
    part('B1 suelta', 20, LOOSE_COLOR, [-20, 0, 20], { groupRef: 'b1' }),
    part('B1 oculta', 10, LOOSE_COLOR, [-200, 0, 90], { groupRef: 'b1', visible: false }),
    part('B2 base', 20, BASE_COLOR, [10, 0, 6], { groupRef: 'b2', pieceRef: 'p2' }),
    part('B2 logo', 6, LOGO_COLOR, [10, 17, 6], { groupRef: 'b2', pieceRef: 'p2' }),
    part('B2 suelta', 20, LOOSE_COLOR, [90, 0, 26], { groupRef: 'b2s', locked: true }),
    part('B2 hueco', 4, '#999999', [10, 2, 6], { groupRef: 'b2s', role: 'negative' }),
  ];
}

/** Placas reales con las dos bandejas (como tras «Convertir en placas» sin disolver los grupos). */
export function trayRealPlates(objects: readonly SceneObject[]): ThreeMfPlateLayout {
  const of = (prefix: string) => objects.filter((o) => o.name.startsWith(prefix)).map((o) => o.id);
  const offsets: Record<string, [number, number]> = {};
  for (const id of of('B2')) offsets[id] = [307.2, 0];
  return {
    plates: [{ name: 'Placa 1', objectIds: of('B1') }, { name: 'Placa 2', objectIds: of('B2') }],
    offsets,
    scenePlates: {
      plates: [{ name: 'Placa 1', origin: [0, 0] }, { name: 'Placa 2', origin: [307.2, 0] }],
      plateOf: Object.fromEntries(objects.map((o) => [o.id, o.name.startsWith('B1') ? 0 : 1])),
    },
  };
}

/** Las mismas piezas en una sola bandeja: la «Placa 2» queda dentro de la «Placa 1» (un solo grupo raíz). */
export function oneTray(): { objects: SceneObject[]; groups: SceneGroup[] } {
  return {
    objects: twoTrays().map((o) => ({ ...o, groupRef: o.groupRef === 'b1' ? 'b1' : 'b2s' })),
    groups: TRAY_GROUPS.map((g) => (g.id === 'b2' ? { ...g, parentId: 'b1' } : g)),
  };
}
