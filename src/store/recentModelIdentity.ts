/**
 * @file src/store/recentModelIdentity.ts
 * @description Identifica copias repetidas sin volver a abrir los archivos del usuario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import type { ModelImportSource } from './modelIoActions';

type Snapshot = (file: ModelImportSource) => Blob | undefined;
type ModelFiles = { file: ModelImportSource; materials: readonly ModelImportSource[] };

// Una selección nueva entrega otro objeto File. Comparar solo los candidatos
// homónimos, por bloques, evita duplicar en RAM un modelo grande o releer rutas.
const BLOCK = 1024 * 1024;

async function sameFile(a: ModelImportSource, b: ModelImportSource, snapshot: Snapshot) {
  if (a === b) return true;
  if (a.name !== b.name) return false;
  const left = snapshot(a);
  const right = snapshot(b);
  if (!left || !right || left.size !== right.size) return false;
  if (left === right) return true;

  for (let offset = 0; offset < left.size; offset += BLOCK) {
    const [x, y] = await Promise.all([left, right].map(async blob =>
      new Uint8Array(await blob.slice(offset, offset + BLOCK).arrayBuffer())));
    if (x.length !== y.length) return false;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  }
  return true;
}

export async function sameRecentModel(a: ModelFiles, b: ModelFiles, snapshot: Snapshot) {
  if (a.file.name !== b.file.name || a.materials.length !== b.materials.length) return false;
  try {
    // Un OBJ idéntico con otro MTL puede tener un aspecto completamente diferente.
    for (let i = 0; i < a.materials.length; i++) {
      if (!await sameFile(a.materials[i], b.materials[i], snapshot)) return false;
    }
    return await sameFile(a.file, b.file, snapshot);
  } catch {
    // Ante un archivo movido o ilegible no se puede asegurar que sean iguales.
    return false;
  }
}
