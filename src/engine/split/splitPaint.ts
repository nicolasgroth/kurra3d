/**
 * @file src/engine/split/splitPaint.ts
 * @description Pintura por cara a través de «Dividir para imprimir» (`docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`). Usa el
 * registro de colores del resto del producto (`createColorRegistry`): un `runOriginalID` de Manifold por color, que
 * sobrevive a cortes, `decompose`, uniones y restas. El color base del objeto se registra primero, así que toda cara sin
 * origen pintado (tapas de corte, conectores, marcas) sale del color base. Sin pintura no se crea registro: el sólido y
 * las mallas son exactamente los de siempre. Una pieza lleva `faceColors` solo si alguna de sus caras no es del color
 * base. `paintKey` es la huella de la pintura para la caché de cortes: con otra pintura no se reutiliza un corte.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData } from '../../types/kura';
import { createColorRegistry, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';

/** Registro de colores de una división: color → `runOriginalID` y vuelta, y el color base (minúsculas). */
export interface SplitPaint {
  colorToId: Map<string, number>;
  idToColor: Map<number, string>;
  base: string;
}

/**
 * El modelo tiene pintura: alguna cara con un color distinto del color del objeto (`color`). Lo usan igual Dividir por
 * cama y por zonas; una malla con todas sus caras de un color que no es el del objeto también cuenta como pintada.
 */
export function isPainted(mesh: MeshData, color: string): boolean {
  const fc = mesh.faceColors;
  if (!fc?.length) return false;
  const base = color.toLowerCase();
  return fc.some((c) => (c ?? base).toLowerCase() !== base);
}

/** Registro de colores de `mesh` con el color base `color` primero, o `undefined` si no está pintada. */
export function splitPaintOf(wasm: ManifoldToplevel, mesh: MeshData, color: string): SplitPaint | undefined {
  if (!isPainted(mesh, color)) return undefined;
  const { colorToId, idToColor } = createColorRegistry(wasm, [{ color, faceColors: mesh.faceColors }]);
  return { colorToId, idToColor, base: color.toLowerCase() };
}

/** Sólido de `mesh` con un grupo por color si hay pintura (sin ella, el de siempre). */
export function paintedSolid(wasm: ManifoldToplevel, mesh: MeshData, color: string, paint?: SplitPaint): Manifold {
  return meshDataToManifold(wasm, mesh, paint?.colorToId, color);
}

/** Quita `faceColors` si todas las caras son del color base (la pieza sale lisa, como sin pintura). */
export function dropBaseOnlyColors(mesh: MeshData, base: string): MeshData {
  const fc = mesh.faceColors;
  if (!fc || fc.some((c) => c !== base)) return mesh;
  const { faceColors: _drop, ...rest } = mesh;
  return rest;
}

/** Malla de `m` con la pintura de sus caras (si hay registro); las caras sin origen pintado, del color base. */
export function paintedMesh(m: Manifold, paint?: SplitPaint): MeshData {
  if (!paint) return manifoldToMeshData(m);
  return dropBaseOnlyColors(manifoldToMeshData(m, paint.idToColor, true), paint.base);
}

/** Huella de la pintura (vacía sin pintura): índice de cada color por cara, en FNV-1a de 32 bits. */
export function paintKey(mesh: MeshData, color: string): string {
  if (!isPainted(mesh, color)) return '';
  const base = color.toLowerCase();
  const palette = new Map<string, number>();
  let h = 0x811c9dc5;
  for (const raw of mesh.faceColors!) {
    const c = (raw ?? base).toLowerCase();
    let k = palette.get(c);
    if (k === undefined) palette.set(c, (k = palette.size));
    h ^= k;
    h = Math.imul(h, 0x01000193);
  }
  return `${mesh.faceColors!.length}:${(h >>> 0).toString(16)}:${[...palette.keys()].join(',')}`;
}
