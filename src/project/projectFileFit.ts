/**
 * @file src/project/projectFileFit.ts
 * @description ¿Cabe la escena en un archivo `.kura`? Estima, sin codificar, lo que el códec controla al guardar
 * (objetos, mallas, triángulos por pieza y totales, y bytes de la imagen) sobre la escena actual y el historial que
 * viaja en el archivo. Sirve para avisar apenas la escena supera un límite real, y no recién al guardar. Es una cota
 * por arriba (no descuenta los bloques repetidos que el códec comparte): cerca del tope puede avisar de más, nunca de
 * menos. Funciones puras, sin dependencia del store; `projectFileExcessText` lo dice en lenguaje claro.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t } from '../i18n';
import type { LanguageCode, MeshData, SceneObject } from '../types/kura';
import { formatNumber } from '../utils/plural';
import { isPaintDeltaStep, type HistoryStep } from '../store/historySteps';
import { MAX_MESHES, MAX_OBJECTS, MAX_TOTAL_TRIANGLES, MAX_TOTAL_VERTICES, MAX_TRIANGLES_PER_MESH, MAX_VERTICES_PER_MESH } from './codecLimits';
import { MAX_PROJECT_BYTES } from './projectSchema';

/** Bytes de manifiesto por objeto y por instantánea (nombre, transformación, metadatos): holgado. */
const OBJECT_MANIFEST_BYTES = 1024;
/** Cabecera de la imagen y ajustes del proyecto. */
const FIXED_BYTES = 64 * 1024;

/** Primer límite del archivo que la escena supera (el más concreto primero). */
export type ProjectFileExcess =
  | { kind: 'objects'; count: number; max: number }
  | { kind: 'mesh'; name: string; triangles: number; max: number }
  | { kind: 'geometry'; triangles: number; max: number }
  | { kind: 'bytes'; bytes: number; max: number };

/** Bytes que escribe el códec por malla: coordenadas, índices, normales y un índice de color por cara. */
function meshBytes(mesh: MeshData): number {
  return mesh.positions.byteLength + mesh.indices.byteLength + (mesh.normals?.byteLength ?? 0) + (mesh.faceColors ? mesh.faceColors.length * 4 : 0);
}

/**
 * Primer límite del `.kura` que superan la escena y su historial de archivo, o `null` si cabe. `history` es el
 * historial ya recortado para el archivo (pasado y futuro, en cualquier orden).
 */
export function projectFileExcess(objects: readonly SceneObject[], history: readonly HistoryStep[]): ProjectFileExcess | null {
  const meshes = new Set<MeshData>();
  let bytes = FIXED_BYTES;
  let triangles = 0;
  let vertices = 0;
  let oversized: { name: string; triangles: number } | null = null;
  const add = (list: readonly SceneObject[]) => {
    bytes += list.length * OBJECT_MANIFEST_BYTES;
    for (const obj of list) {
      if (meshes.has(obj.mesh)) continue;
      meshes.add(obj.mesh);
      const t = obj.mesh.indices.length / 3, v = obj.mesh.positions.length / 3;
      triangles += t;
      vertices += v;
      bytes += meshBytes(obj.mesh);
      if (!oversized && (t > MAX_TRIANGLES_PER_MESH || v > MAX_VERTICES_PER_MESH)) oversized = { name: obj.name, triangles: t };
    }
  };
  if (objects.length > MAX_OBJECTS) return { kind: 'objects', count: objects.length, max: MAX_OBJECTS };
  add(objects);
  const byId = new Map(objects.map((o) => [o.id, o]));
  for (const step of history) {
    if (isPaintDeltaStep(step)) {
      // En el archivo, un paso de pintura viaja como instantánea completa: la pieza pintada con sus colores de antes.
      const painted = byId.get(step.objectId);
      bytes += OBJECT_MANIFEST_BYTES + (painted ? (painted.mesh.indices.length / 3) * 4 : 0);
      continue;
    }
    if (step.objects.length > MAX_OBJECTS) return { kind: 'objects', count: step.objects.length, max: MAX_OBJECTS };
    add(step.objects);
  }
  const mesh = oversized as { name: string; triangles: number } | null;
  if (mesh) return { kind: 'mesh', name: mesh.name, triangles: mesh.triangles, max: MAX_TRIANGLES_PER_MESH };
  if (meshes.size > MAX_MESHES) return { kind: 'objects', count: meshes.size, max: MAX_MESHES };
  if (triangles > MAX_TOTAL_TRIANGLES || vertices > MAX_TOTAL_VERTICES) return { kind: 'geometry', triangles, max: MAX_TOTAL_TRIANGLES };
  if (bytes > MAX_PROJECT_BYTES) return { kind: 'bytes', bytes, max: MAX_PROJECT_BYTES };
  return null;
}

const megabytes = (language: LanguageCode, bytes: number) => formatNumber(language, Math.ceil(bytes / (1024 * 1024)));

/** Qué límite supera la escena y qué hacer, en lenguaje claro. */
export function projectFileExcessText(language: LanguageCode, excess: ProjectFileExcess): string {
  const n = (value: number) => formatNumber(language, value);
  const reason = excess.kind === 'bytes'
    ? t(language, 'fileLimit.bytes', { size: megabytes(language, excess.bytes), max: megabytes(language, excess.max) })
    : excess.kind === 'mesh'
      ? t(language, 'fileLimit.mesh', { name: excess.name, triangles: n(excess.triangles), max: n(excess.max) })
      : excess.kind === 'geometry'
        ? t(language, 'fileLimit.geometry', { triangles: n(excess.triangles), max: n(excess.max) })
        : t(language, 'fileLimit.objects', { count: n(excess.count), max: n(excess.max) });
  return `${reason} ${t(language, 'fileLimit.action')}`;
}
