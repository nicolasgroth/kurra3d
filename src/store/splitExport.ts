/**
 * @file src/store/splitExport.ts
 * @description Exportación de piezas de "dividir para imprimir": un archivo por pieza
 * (`<proyecto>_<código>.<ext>`) empaquetado en un ZIP con fflate, y la escena de impresión (cada
 * pieza en su placa, placas una al lado de otra) para un 3MF, sin mover la escena real. En 3MF, una pieza vinculada de dos
 * o más partes va en un solo archivo con sus partes (lote feat/exportar-piezas-3mf).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { zipSync } from 'fflate';
import { splitPartFileName, splitTransformFor } from '../core/scene/splitGroups';
import type { ExportTaskArgs, ExportTaskResult } from '../core/operations/engineTasks';
import { applyTransformToMesh } from '../engine/primitives';
import { piecePartGroups } from '../engine/io/threeMfPieces';
import { principalPart } from '../core/scene/pieceLinks';
import type { SceneObject, Vec3 } from '../types/kura';

/** Modo de exportación de piezas divididas. */
export type SplitExportMode = 'perPiece' | 'printLayout';

/** true si alguno de los objetos es pieza de una división. */
export function hasSplitParts(objects: SceneObject[]): boolean {
  return objects.some((o) => Boolean(o.metadata?.split));
}

/** Código de archivo de un objeto: el de la pieza o, si no es pieza, su nombre. */
const fileCode = (o: SceneObject) => o.metadata?.split?.code ?? o.name;

/**
 * Exporta cada objeto por separado y los empaqueta en un ZIP. Cada archivo lleva su pieza lista para
 * imprimir (`printReadyAtOrigin`): en la orientación de impresión, apoyada en la cama (Z = 0) y
 * centrada en el origen XY, como un objeto suelto en el centro de la cama. Los archivos auxiliares
 * (p. ej. `.mtl`) comparten el nombre de su pieza. Devuelve los bytes del ZIP y la cantidad de piezas.
 */
export async function zipPerPiece(
  targets: SceneObject[],
  base: string,
  args: Omit<ExportTaskArgs, 'targets' | 'baseName'>,
  exportFiles: (a: ExportTaskArgs) => Promise<ExportTaskResult>,
): Promise<{ data: Uint8Array; count: number }> {
  const entries: Record<string, Uint8Array> = {};
  const units = fileUnits(targets, args);
  for (const unit of units) {
    const name = splitPartFileName(base, fileCode(unit.length > 1 ? leadPart(unit) : unit[0]), args.format);
    const stem = name.slice(0, -(args.format.length + 1));
    const ready = unit.length > 1 ? blockReadyAtOrigin(unit) : [printReadyAtOrigin(unit[0])];
    const { files } = await exportFiles({ ...args, targets: ready, baseName: stem });
    for (const f of files) {
      let entry = `${stem}${f.suffix}`;
      for (let n = 2; entries[entry]; n++) entry = `${stem}_${n}${f.suffix}`;
      entries[entry] = f.data;
    }
  }
  return { data: zipSync(entries, { level: 6 }), count: units.length };
}

/**
 * Objetos de cada archivo: en 3MF con `piecesAsObjects` (por defecto), las partes de una pieza que salen juntas
 * (`piecePartGroups`, la misma regla del escritor) van en un solo archivo, en el lugar de su primera parte; el resto, uno
 * por archivo.
 */
function fileUnits(targets: SceneObject[], args: Pick<ExportTaskArgs, 'format' | 'piecesAsObjects'>): SceneObject[][] {
  if (args.format !== '3mf' || args.piecesAsObjects === false) return targets.map((o) => [o]);
  const groupOf = new Map<number, number[]>();
  for (const g of piecePartGroups(targets)) for (const i of g) groupOf.set(i, g);
  const units: SceneObject[][] = [];
  targets.forEach((o, i) => {
    const g = groupOf.get(i);
    if (!g) units.push([o]);
    else if (g[0] === i) units.push(g.map((k) => targets[k]));
  });
  return units;
}

/** Parte que da nombre al archivo de una pieza (la principal, como el objeto del 3MF). */
const leadPart = (unit: readonly SceneObject[]) => principalPart(unit) ?? unit[0];

/**
 * Las partes de una pieza listas para imprimir, como un bloque: conservan su giro y su posición entre ellas, apoyadas en
 * Z = 0 y centradas en el origen XY (como `printReadyAtOrigin` con un objeto). No toca la escena.
 */
export function blockReadyAtOrigin(unit: readonly SceneObject[]): SceneObject[] {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const o of unit) {
    const { positions } = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
    for (let i = 0; i < positions.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], positions[i + a]);
        hi[a] = Math.max(hi[a], positions[i + a]);
      }
    }
  }
  if (!Number.isFinite(lo[0])) return [...unit];
  const shift = [-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2];
  return unit.map((o) => ({ ...o, position: [o.position[0] + shift[0], o.position[1] + shift[1], o.position[2] + shift[2]] as Vec3 }));
}

/**
 * Pieza en su orientación de impresión (la de `metadata.split.print`; un objeto que no es pieza
 * conserva su giro), apoyada en Z = 0 y centrada en el origen XY (ejes del usuario; en el motor, Y = 0
 * y centro en X/Z). No toca la escena.
 */
export function printReadyAtOrigin(o: SceneObject): SceneObject {
  const rotation = (o.metadata?.split ? [...o.metadata.split.print.rotation] : [...o.rotation]) as Vec3;
  const { positions } = applyTransformToMesh(o.mesh, [0, 0, 0], rotation, o.scale);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], positions[i + a]);
      hi[a] = Math.max(hi[a], positions[i + a]);
    }
  }
  if (!Number.isFinite(lo[0])) return o;
  return { ...o, rotation, position: [-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2] };
}

/** Objetos en su disposición de impresión (las piezas que no son de una división quedan igual). */
export function printLayoutTargets(targets: SceneObject[], bedWidthMm: number): SceneObject[] {
  return targets.map((o) => {
    const meta = o.metadata?.split;
    if (!meta) return o;
    const t = splitTransformFor(meta, 'print', bedWidthMm);
    return { ...o, position: t.position, rotation: t.rotation, scale: [1, 1, 1] };
  });
}
