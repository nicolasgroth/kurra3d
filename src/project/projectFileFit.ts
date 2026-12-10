/**
 * @file src/project/projectFileFit.ts
 * @description ¿Cabe la escena en un archivo `.kura`? Cuenta, sin codificar, lo mismo que controla el códec al guardar
 * sobre la escena y el historial que viaja en el archivo: objetos por instantánea, mallas y triángulos y vértices por
 * malla y totales (cada `MeshData` distinto cuenta, como en `encodeProjectImage`; un trazo de pintura del historial
 * viaja como una malla nueva de la pieza pintada), caracteres del manifiesto y bytes de la imagen. Los conteos de
 * objetos, mallas y geometría son exactos; manifiesto y bytes son estimaciones (los bytes cuentan cada buffer una vez,
 * pero no descuentan los bloques de igual contenido que el códec también comparte). Sirve para avisar apenas la escena
 * supera un límite real, y no recién al guardar. Recibe los pasos del historial de `store/historySteps` sin
 * materializarlos (eso copiaría los colores de cada trazo en cada cambio de la escena).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t } from '../i18n';
import type { LanguageCode, MeshData, SceneObject } from '../types/kura';
import { formatNumber } from '../utils/plural';
import { isPaintDeltaStep, type HistoryStep } from '../store/historySteps';
import {
  MAX_MANIFEST_BYTES, MAX_MESHES, MAX_OBJECTS, MAX_TOTAL_TRIANGLES, MAX_TOTAL_VERTICES, MAX_TRIANGLES_PER_MESH, MAX_VERTICES_PER_MESH,
} from './codecLimits';
import { MAX_PROJECT_BYTES } from './projectSchema';

/** Cabecera de la imagen, ajustes, lista de bloques y mallas del manifiesto: holgado. */
const FIXED_BYTES = 64 * 1024;
/** Lo que el manifiesto agrega a cada objeto además de sus metadatos (referencia a la malla, comas). */
const OBJECT_REF_CHARS = 16;

/** Primer límite del archivo que la escena supera. `exact`: el códec lo rechazaría con seguridad. */
export type ProjectFileExcess =
  | { kind: 'objects'; count: number; max: number }
  | { kind: 'meshes'; count: number; max: number }
  | { kind: 'mesh'; name: string; triangles: number; vertices: number; max: number }
  | { kind: 'geometry'; triangles: number; max: number }
  | { kind: 'manifest'; bytes: number; max: number }
  | { kind: 'bytes'; bytes: number; max: number };

/** Límites que se conocen sin codificar (conteos): con ellos guardar se corta al tiro; los demás solo se avisan. */
export function isExactExcess(excess: ProjectFileExcess): boolean {
  return excess.kind === 'objects' || excess.kind === 'meshes' || excess.kind === 'mesh' || excess.kind === 'geometry';
}

/** Caracteres de los metadatos de un objeto en el manifiesto, memoizados por identidad (las instantáneas comparten objetos). */
const metadataChars = new WeakMap<SceneObject, number>();
function objectChars(obj: SceneObject): number {
  let chars = metadataChars.get(obj);
  if (chars === undefined) {
    const { mesh: _mesh, stats: _stats, ...metadata } = obj;
    chars = JSON.stringify(metadata).length + OBJECT_REF_CHARS;
    metadataChars.set(obj, chars);
  }
  return chars;
}

/**
 * Primer límite del `.kura` que superan la escena y su historial de archivo (ya recortado), o `null` si cabe. Orden:
 * objetos, malla más grande que el tope por pieza, cantidad de mallas, geometría total, manifiesto y bytes.
 */
export function projectFileExcess(
  objects: readonly SceneObject[],
  past: readonly HistoryStep[],
  future: readonly HistoryStep[] = [],
): ProjectFileExcess | null {
  const meshes = new Set<MeshData>();
  const buffers = new Set<object>();
  let bytes = FIXED_BYTES;
  let manifest = 0;
  let triangles = 0;
  let vertices = 0;
  let meshCount = 0;
  let objectsOver = 0;
  const found: { mesh?: { name: string; triangles: number; vertices: number } } = {};

  const addBuffer = (buffer: object | undefined, size: number) => {
    if (!buffer || buffers.has(buffer)) return;
    buffers.add(buffer);
    bytes += size;
  };
  /** Una malla que el códec guarda (cada `MeshData` distinto) con su presupuesto por pieza y total. */
  const countMesh = (name: string, t: number, v: number) => {
    meshCount++;
    triangles += t;
    vertices += v;
    if (!found.mesh && (t > MAX_TRIANGLES_PER_MESH || v > MAX_VERTICES_PER_MESH)) found.mesh = { name, triangles: t, vertices: v };
  };
  const addSnapshot = (list: readonly SceneObject[]) => {
    if (list.length > MAX_OBJECTS) objectsOver = Math.max(objectsOver, list.length);
    for (const obj of list) {
      manifest += objectChars(obj);
      const { mesh } = obj;
      if (meshes.has(mesh)) continue;
      meshes.add(mesh);
      countMesh(obj.name, mesh.indices.length / 3, mesh.positions.length / 3);
      addBuffer(mesh.positions, mesh.positions.byteLength);
      addBuffer(mesh.indices, mesh.indices.byteLength);
      addBuffer(mesh.normals, mesh.normals?.byteLength ?? 0);
      addBuffer(mesh.faceColors, (mesh.faceColors?.length ?? 0) * 4);
    }
  };
  /** Recorre los pasos desde la escena hacia afuera, como `materializeHistory`: un trazo copia el estado vecino. */
  const walk = (steps: readonly HistoryStep[]) => {
    let neighbour = objects;
    for (const step of steps) {
      if (!isPaintDeltaStep(step)) {
        addSnapshot(step.objects);
        neighbour = step.objects;
        continue;
      }
      // En el archivo, el trazo es una instantánea entera: los objetos vecinos y, para la pieza pintada, una malla
      // nueva con sus propios colores (comparte coordenadas e índices).
      for (const obj of neighbour) manifest += objectChars(obj);
      const painted = neighbour.find((o) => o.id === step.objectId);
      if (!painted) continue;
      const t = painted.mesh.indices.length / 3;
      countMesh(painted.name, t, painted.mesh.positions.length / 3);
      bytes += t * 4;
    }
  };

  addSnapshot(objects);
  walk([...past].reverse());
  walk(future);
  bytes += manifest;

  if (objectsOver > 0) return { kind: 'objects', count: objectsOver, max: MAX_OBJECTS };
  if (found.mesh) return { kind: 'mesh', ...found.mesh, max: MAX_TRIANGLES_PER_MESH };
  if (meshCount > MAX_MESHES) return { kind: 'meshes', count: meshCount, max: MAX_MESHES };
  if (triangles > MAX_TOTAL_TRIANGLES || vertices > MAX_TOTAL_VERTICES) return { kind: 'geometry', triangles, max: MAX_TOTAL_TRIANGLES };
  if (manifest > MAX_MANIFEST_BYTES) return { kind: 'manifest', bytes: manifest, max: MAX_MANIFEST_BYTES };
  if (bytes > MAX_PROJECT_BYTES) return { kind: 'bytes', bytes, max: MAX_PROJECT_BYTES };
  return null;
}

const megabytes = (language: LanguageCode, bytes: number) => formatNumber(language, Math.ceil(bytes / (1024 * 1024)));

/** Qué límite supera la escena y qué hacer, en lenguaje claro. */
export function projectFileExcessText(language: LanguageCode, excess: ProjectFileExcess): string {
  const n = (value: number) => formatNumber(language, value);
  let reason: string;
  switch (excess.kind) {
    case 'bytes':
      reason = t(language, 'fileLimit.bytes', { size: megabytes(language, excess.bytes), max: megabytes(language, excess.max) });
      break;
    case 'manifest':
      reason = t(language, 'fileLimit.manifest', { size: megabytes(language, excess.bytes), max: megabytes(language, excess.max) });
      break;
    case 'mesh':
      reason = excess.triangles > excess.max
        ? t(language, 'fileLimit.mesh', { name: excess.name, triangles: n(excess.triangles), max: n(excess.max) })
        : t(language, 'fileLimit.meshVertices', { name: excess.name, vertices: n(excess.vertices) });
      break;
    case 'geometry':
      reason = t(language, 'fileLimit.geometry', { triangles: n(excess.triangles), max: n(excess.max) });
      break;
    case 'meshes':
      reason = t(language, 'fileLimit.meshes', { count: n(excess.count), max: n(excess.max) });
      break;
    default:
      reason = t(language, 'fileLimit.objects', { count: n(excess.count), max: n(excess.max) });
  }
  // Manifiesto y bytes son estimaciones (guardar igual lo intenta): el texto dice «puede», no «no va a funcionar».
  const action = t(language, isExactExcess(excess) ? 'fileLimit.action' : 'fileLimit.actionMaybe');
  return t(language, 'fileLimit.full', { reason, action });
}
