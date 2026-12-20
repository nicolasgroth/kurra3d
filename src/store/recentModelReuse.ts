/**
 * @file src/store/recentModelReuse.ts
 * @description Reutiliza mallas vivas de un mismo archivo y modo de colocación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import type { ImportedModel, ImportedPart, ImportPlacementMode, PlacedPart } from '../engine';
import type { MeshData, Vec3 } from '../types/kura';

interface Placement {
  mode: ImportPlacementMode;
  info: Omit<ImportedModel, 'parts'>;
  parts: Omit<ImportedPart, 'mesh'>[];
  placed: { index: number; mesh: WeakRef<MeshData>; position: Vec3 }[];
}

// La identidad es la de la copia local, nunca el nombre ni el tamaño de un archivo.
// Si la escena y el historial liberan una malla, la entrada pierde validez sin retenerla.
const placements = new WeakMap<Blob, Placement>();

/** Capturar antes de buscar el hueco libre. El desplazamiento depende de la escena de cada importación. */
export function rememberPlacement(blob: Blob, model: ImportedModel, mode: ImportPlacementMode, placed: PlacedPart[]) {
  if (typeof WeakRef === 'undefined' || model.kuraScene || !model.clusters ||
      !['stl', '3mf'].includes(model.format) || !placed.length || model.parts.length !== placed.length) return;
  const { parts, ...info } = model;
  const indices = new Map(parts.map((part, i) => [part, i]));
  // No conservar las posiciones originales ni las matrices de sombreado del Worker.
  const metadata = parts.map(({ mesh: _mesh, analysis, ...part }) => ({
    ...part, analysis: analysis && { stats: analysis.stats, bodies: analysis.bodies },
  }));
  placements.set(blob, {
    mode, info, parts: metadata,
    placed: placed.map(p => ({
      index: indices.get(p.part) ?? -1, mesh: new WeakRef(p.mesh), position: [...p.position],
    })),
  });
}

/** El resultado ya está centrado. No se vuelve a pasar por el algoritmo de colocación. */
export function reusePlacement(blob: Blob, name: string, mode: ImportPlacementMode) {
  const entry = placements.get(blob);
  if (!entry || entry.mode !== mode || entry.info.fileName !== name) return;
  const parts: ImportedPart[] = [];
  const placed: PlacedPart[] = [];
  for (const item of entry.placed) {
    const mesh = item.mesh.deref();
    if (!mesh?.positions.byteLength || !mesh.indices.byteLength || item.index < 0 || parts[item.index]) {
      placements.delete(blob);
      return;
    }
    // Compartimos MeshData con la pieza original y el historial. Sus buffers son
    // inmutables en la escena. Toda edición de geometría debe producir una malla nueva.
    const part = { ...entry.parts[item.index], mesh };
    parts[item.index] = part;
    placed.push({ mesh, part, fileName: name, position: [...item.position] });
  }
  return { model: { ...entry.info, parts }, placed };
}
