/**
 * @file src/engine/__tests__/screwFitCases.ts
 * @description Piezas roscadas para comprobar el enroscado desde el motor, el comando y MCP: perno, tuerca, agujero sin
 * restar y bloque con el agujero ya restado, armados en su posición final (Y arriba, la base del perno en 0); y parejas que no
 * se pueden comprobar, una por motivo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { parametricOrigin } from '../../core/scene/parametric';
import type { SceneObject, ThreadOptions } from '../../types/kura';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { buildScrewContainerSolids, resolveScrewContainer } from '../screwContainer';
import type { ScrewFitUnchecked } from '../screwFit';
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

/** Un objeto nuevo, sin medidas de rosca, con el cuerpo que arma `build` a partir de la malla de `base`. */
export async function reshaped(base: SceneObject, build: (solid: Manifold, wasm: ManifoldToplevel) => Manifold): Promise<SceneObject> {
  const wasm = await initManifoldEngine();
  const solid = meshDataToManifold(wasm, base.mesh);
  const built = build(solid, wasm);
  try {
    return { ...makeObject(base.name, manifoldToMeshData(built)), position: base.position };
  } finally {
    solid.delete();
    built.delete();
  }
}

export interface UncheckedCase { reason: ScrewFitUnchecked; male: SceneObject; female: SceneObject; leadMm: number }

/** Una pareja por cada motivo por el que el enroscado queda sin comprobar. */
export async function uncheckedPairs(): Promise<UncheckedCase[]> {
  const [bolt, nut, block] = [await m8Bolt(), await m8Nut(0.35), await m8Block(0.35)];
  const wasm = await initManifoldEngine();
  const { body, lid, layout } = buildScrewContainerSolids(wasm, { ...resolveScrewContainer({ turns: 1, pitchMm: 2 }), grip: 'none' });
  const upright = (name: string, solid: Manifold) => makeObject(name, manifoldToMeshData(solid.rotate([-90, 0, 0])));
  return [
    { reason: 'apart', male: bolt, female: movedBy(block, [60, 0, 0]), leadMm: M8.pitchMm },
    { reason: 'hole', male: { ...bolt, parametric: undefined }, female: await m8Hole(0.35), leadMm: M8.pitchMm },
    {
      reason: 'axis',
      male: await reshaped(bolt, (solid, { Manifold: M }) => solid.add(M.cube([60, 4, 20]).translate([-5, 0, -10]))),
      female: await reshaped(block, (solid, { Manifold: M }) => solid.add(M.cube([40, 10, 10]).translate([14, 1, -5]))),
      leadMm: M8.pitchMm,
    },
    {
      // Una varilla delgada a 7,35 mm del eje: las esquinas de la tuerca (a 7,5) pasan por ahí entre dos posiciones.
      reason: 'path',
      male: await reshaped(bolt, (solid, { Manifold: M }) => solid.add(M.cube([30, 3, 30], true).translate([0, 1.5, 0])).add(M.cube([3, 28, 0.4], true).translate([8.85, 15, 0]).rotate([0, 360 / 28, 0]))),
      female: nut,
      leadMm: M8.pitchMm,
    },
    { reason: 'uneven', male: upright('cuerpo', body), female: movedBy(upright('tapa', lid), [0.1, 0, 0]), leadMm: layout.profile.leadMm },
  ];
}
