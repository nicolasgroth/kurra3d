/**
 * @file src/store/printabilityTarget.ts
 * @description Contra qué cama se mide la imprimibilidad de una pieza, compartido por la app y el MCP sin interfaz: la
 * pieza en su pose de impresión, vista desde el centro de su placa, y la cama de esa placa (la propia o la del
 * proyecto). Una parte de «Dividir para imprimir» que cabe en su placa virtual se mide en ella. Sin placas y en
 * Imprimir, la pieza y el perfil tal cual.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { PlateBedSource } from '../core/scene/activePlateBed';
import { exactWorldBounds } from '../core/scene/meshBox';
import { plateFrameFor, type PlateFrame } from '../core/scene/plateFrame';
import { splitFramesOf, splitPlateSourceOf } from '../core/scene/splitFrame';
import type { PrinterProfile, SceneObject } from '../types/kura';
import type { SceneLayout } from '../types/plates';
import { printPosedObject } from './sceneLayout';

type PrintabilityState = PlateBedSource & { printerProfile: PrinterProfile; objects: SceneObject[]; layout?: SceneLayout };

/** Holgura del borde de la cama (mm), la misma del informe. */
const EDGE_MM = 0.05;

/** Centro [X, Z] de la placa virtual de Dividir que contiene a la pieza, o null si no está dentro de la suya. */
function virtualPlateCenter(state: PrintabilityState, posed: SceneObject, { bed }: PlateFrame): [number, number] | null {
  const split = posed.metadata?.split;
  if (!split) return null;
  const [x, z] = splitFramesOf(splitPlateSourceOf(state))(posed).center(split.print.plate);
  const b = exactWorldBounds(posed);
  const halfW = bed.widthMm / 2 + EDGE_MM, halfD = bed.depthMm / 2 + EDGE_MM;
  return b.minX >= x - halfW && b.maxX <= x + halfW && b.minZ >= z - halfD && b.maxZ <= z + halfD ? [x, z] : null;
}

/**
 * Pieza y cama para `analyzePrintability`, que mide contra una cama centrada en el origen. Solo cambian la pose y la
 * posición: los índices de los triángulos en voladizo siguen siendo los de la malla de `obj`.
 */
export function printabilityTarget(state: PrintabilityState, obj: SceneObject): { obj: SceneObject; bed: PrinterProfile } {
  const posed = printPosedObject(state, obj);
  const frame = plateFrameFor(state, [posed]);
  const [ox, oz] = virtualPlateCenter(state, posed, frame) ?? frame.origin;
  const [x, y, z] = posed.position;
  return {
    obj: ox === 0 && oz === 0 ? posed : { ...posed, position: [x - ox, y, z - oz] },
    bed: { ...state.printerProfile, bedWidthMm: frame.bed.widthMm, bedDepthMm: frame.bed.depthMm, maxHeightMm: frame.bed.heightMm },
  };
}
