/**
 * @file src/engine/__tests__/piecesExportScenes.ts
 * @description Escenas fijas para las pruebas de «exportar cada pieza como un objeto con sus partes» (lote
 * feat/exportar-piezas-3mf): piezas vinculadas (`pieceRef`) de base y logo, sueltas, pintura por cara, placas, cama del
 * laminador y escena completa con ocultos, negativos y agregados. Mallas armadas a mano (sin Manifold) para que los
 * bytes del 3MF sean siempre los mismos: la prueba byte a byte compara contra los SHA-256 que dio el escritor de `main`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData, SceneGroup, SceneObject, Vec3 } from '../../types/kura';
import type { ThreeMfPlateLayout, ThreeMfProjectMeta, ThreeMfSceneOptions, ThreeMfSlicerOptions } from '../io/threeMfExport';
import type { UnitSystem } from '../../types/kura';

export const BASE_COLOR = '#000000';
export const LOGO_COLOR = '#ffff00';
export const LOOSE_COLOR = '#808080';

/** Caja cerrada de lado `s` con su base en Y = 0 y centrada en X/Z (Y-up, como la escena). */
export function boxMesh(s: number, faceColors?: string[]): MeshData {
  const h = s / 2;
  const v = [
    [-h, 0, -h], [h, 0, -h], [h, 0, h], [-h, 0, h],
    [-h, s, -h], [h, s, -h], [h, s, h], [-h, s, h],
  ];
  const t = [
    [0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
    [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2],
    [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0],
  ];
  return {
    positions: new Float32Array(v.flat()),
    indices: new Uint32Array(t.flat()),
    normals: new Float32Array(v.length * 3),
    ...(faceColors ? { faceColors } : {}),
  };
}

const VOLUME_OF = (s: number) => s * s * s;

/** Objeto de escena mínimo. */
export function part(id: string, size: number, color: string, position: Vec3, extra: Partial<SceneObject> = {}): SceneObject {
  const mesh = extra.mesh ?? boxMesh(size);
  return {
    id, name: id, source: 'primitive', position, rotation: [0, 0, 0], scale: [1, 1, 1], color,
    role: 'solid', visible: true, locked: false, mesh,
    stats: { triangles: mesh.indices.length / 3, vertices: mesh.positions.length / 3, volumeMm3: VOLUME_OF(size), surfaceAreaMm2: 0, dimensionsMm: [size, size, size], isManifold: true },
    ...extra,
  } as SceneObject;
}

/** Base de 20 mm y logo de 6 mm encima (hundido 3 mm), vinculados por `ref`. */
export function piece(n: number, x: number, z: number, ref: string | undefined, logoExtra: Partial<SceneObject> = {}): SceneObject[] {
  return [
    part(`Base ${n}`, 20, BASE_COLOR, [x, 0, z], ref ? { pieceRef: ref } : {}),
    part(`Logo ${n}`, 6, LOGO_COLOR, [x, 17, z], { ...(ref ? { pieceRef: ref } : {}), ...logoExtra }),
  ];
}

/** 3 piezas de dos partes (la 2 con el logo pintado por cara) y 2 sueltas. */
export function linkedScene(): SceneObject[] {
  const painted = boxMesh(6, Array.from({ length: 12 }, (_, t) => (t < 2 ? '#ff0000' : LOGO_COLOR)));
  return [
    ...piece(1, 0, 0, 'piece_a'),
    part('Suelta 1', 12, LOOSE_COLOR, [40, 0, 0]),
    ...piece(2, 80, 0, 'piece_b', { mesh: painted }),
    ...piece(3, 120, 0, 'piece_c'),
    part('Suelta 2', 12, LOOSE_COLOR, [160, 0, 0]),
  ];
}

/** Escena sin ningún vínculo (los mismos objetos de `linkedScene`). */
export const unlinked = (objects: readonly SceneObject[]): SceneObject[] =>
  objects.map((o) => {
    const { pieceRef: _drop, ...rest } = o;
    return rest as SceneObject;
  });

export const GROUPS: SceneGroup[] = [{ id: 'g1', name: 'Grupo', visible: true, locked: false, collapsed: false }];

/** Argumentos del escritor (los mismos que recibe `exportSceneTo3MF` después de `objects`). */
export interface WriterCase {
  name: string;
  objects: SceneObject[];
  unit: UnitSystem;
  brand?: boolean;
  scene?: ThreeMfSceneOptions;
  layout?: ThreeMfPlateLayout;
  meta?: ThreeMfProjectMeta;
  slicer?: ThreeMfSlicerOptions;
}

const BED = { widthMm: 256, depthMm: 256 };

/** Casos representativos: los mismos que se fijaron con el escritor de `main`. */
export function writerCases(): WriterCase[] {
  const linked = linkedScene();
  const ids = linked.map((o) => o.id);
  // Placas: pieza 1 y suelta 1 en A; pieza 2, suelta 2 y la base de la pieza 3 en B; el logo de la 3 en A.
  const plateA = ['Base 1', 'Logo 1', 'Suelta 1', 'Logo 3'];
  const plateB = ids.filter((id) => !plateA.includes(id));
  // Escena completa: el logo de la pieza 1 oculto, un negativo vinculado y un agregado vinculado a la pieza 3.
  const full = linkedScene().map((o) => (o.id === 'Logo 1' ? { ...o, visible: false } : { ...o, groupRef: 'g1' }));
  full.push(part('Hueco', 4, '#999999', [0, 2, 0], { role: 'negative', pieceRef: 'piece_b', groupRef: 'g1' }));
  full.push(part('Iman', 3, '#3366ff', [120, 5, 0], { pieceRef: 'piece_c', groupRef: 'g1', metadata: { addon: { kind: 'magnet' } } as unknown as SceneObject['metadata'] }));
  return [
    { name: 'vinculadas-cama', objects: linked, unit: 'mm', brand: true, meta: { title: 'Llaveros' }, slicer: { bed: BED } },
    { name: 'vinculadas-minimo', objects: linked, unit: 'cm' },
    {
      name: 'placas', objects: linked, unit: 'mm', brand: true, slicer: { bed: BED },
      layout: { plates: [{ name: 'A', objectIds: plateA }, { name: 'B', objectIds: plateB }], offsets: { 'Base 2': [0, 300] } },
    },
    {
      name: 'escena-completa', objects: full, unit: 'mm', brand: true, scene: { groups: GROUPS }, slicer: { bed: BED },
      layout: { plates: [], scenePlates: { plates: [{ name: 'Placa 1', origin: [0, 0] }], plateOf: {} } },
    },
  ];
}

/** SHA-256 en hexadecimal (WebCrypto: sin módulos de Node en `src`). */
export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}
