/**
 * @file src/engine/__tests__/screwFitCases.ts
 * @description Piezas roscadas M8 para comprobar el enroscado desde el motor, el comando y MCP: perno, tuerca, agujero sin
 * restar y bloque con el agujero ya restado, armados en su posición final (Y arriba, la base del perno en 0).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { parametricOrigin } from '../../core/scene/parametric';
import type { SceneObject, ThreadOptions } from '../../types/kura';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { createMetricThread } from '../threads';
import { makeObject } from './geometryTestUtils';

export const M8 = { diameterMm: 8, pitchMm: 1.25 } as const;
/** Ocho pasos sobre la base del perno: pasada su cabeza y en fase con su rosca. */
export const SEATED_MM = 8 * M8.pitchMm;

/** Una rosca como sale del generador. */
export async function threadObject(options: ThreadOptions, y = 0): Promise<SceneObject> {
  const mesh = await createMetricThread(options);
  return { ...makeObject(options.kind, mesh), position: [0, y, 0], parametric: parametricOrigin('thread', mesh, options) };
}

export const m8Bolt = (): Promise<SceneObject> => threadObject({ ...M8, kind: 'bolt', lengthMm: 25, clearanceMm: 0, includeHead: true });
export const m8Nut = (clearanceMm: number): Promise<SceneObject> => threadObject({ ...M8, kind: 'nut', lengthMm: 6.4, clearanceMm }, SEATED_MM);
export const m8Hole = (clearanceMm: number): Promise<SceneObject> => threadObject({ ...M8, kind: 'hole', lengthMm: 12, clearanceMm }, SEATED_MM);

/** Bloque de 30 × 30 × 10 con el agujero roscado pasante ya restado. */
export async function m8Block(clearanceMm: number): Promise<SceneObject> {
  const wasm = await initManifoldEngine();
  const block = wasm.Manifold.cube([30, 10, 30], true).translate([0, 6, 0]);
  const tap = meshDataToManifold(wasm, await createMetricThread({ ...M8, kind: 'hole', lengthMm: 12, clearanceMm }));
  const drilled = block.subtract(tap);
  try {
    return { ...makeObject('block', manifoldToMeshData(drilled)), position: [0, SEATED_MM, 0] };
  } finally {
    for (const solid of [block, tap, drilled]) solid.delete();
  }
}

export const movedBy = (piece: SceneObject, [x, y, z]: readonly [number, number, number]): SceneObject =>
  ({ ...piece, position: [piece.position[0] + x, piece.position[1] + y, piece.position[2] + z] });

export interface ScrewFitCase { name: string; male: SceneObject; female: SceneObject; status: string; checked: string }

/** Las parejas modificadas o mal puestas; con holgura excesiva ninguna enrosca. */
export async function modifiedPairs(clearanceMm: number): Promise<ScrewFitCase[]> {
  const [bolt, nut, block] = [await m8Bolt(), await m8Nut(clearanceMm), await m8Block(clearanceMm)];
  const grips = clearanceMm < 0.7;
  return [
    { name: 'agujero ya restado de un bloque', male: bolt, female: block, status: grips ? 'ok' : 'loose', checked: 'pieces' },
    // Estirada a lo ancho, con holgura normal la tuerca agarra por dos lados opuestos: media vuelta.
    { name: 'tuerca escalada 1,2 en X', male: bolt, female: { ...nut, scale: [1.2, 1, 1] }, status: grips ? 'ok' : 'loose', checked: 'pieces' },
    { name: 'tuerca como macho', male: nut, female: bolt, status: 'swapped', checked: 'threads' },
    { name: 'bloque como macho', male: block, female: bolt, status: 'swapped', checked: 'pieces' },
    { name: 'tuerca a 60 mm de lado', male: bolt, female: movedBy(nut, [60, 0, 0]), status: grips ? 'ok' : 'loose', checked: 'threads' },
    { name: 'tuerca a 60 mm sobre el eje', male: bolt, female: movedBy(nut, [0, 60, 0]), status: grips ? 'ok' : 'loose', checked: 'threads' },
    { name: 'bloque a 60 mm', male: bolt, female: movedBy(block, [60, 0, 0]), status: 'unchecked', checked: 'none' },
    { name: 'agujero sin restar', male: bolt, female: await m8Hole(clearanceMm), status: grips ? 'ok' : 'loose', checked: 'threads' },
  ];
}
