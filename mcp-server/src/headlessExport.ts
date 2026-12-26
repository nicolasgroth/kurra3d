/**
 * @file mcp-server/src/headlessExport.ts
 * @description Exportación a disco del modo headless de Kurra Studio usando los codificadores del
 * motor compartido (`exportSceneToBinarySTL`, `binaryStlToAscii`, `exportSceneTo3MF` y `exportSceneToOBJ` de
 * `src/engine`). El 3MF lleva
 * la paleta `<basematerials>` y el color por triángulo igual que la app, y con la cama del proyecto cada pieza va en
 * la celda de su placa del laminador. El STL ASCII se obtiene
 * transcribiendo el STL binario del motor, por lo que la geometría es idéntica en ambos formatos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdir } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { binaryStlToAscii, exportSceneTo3MF, exportSceneToBinarySTL, exportSceneToOBJ, stlBrandHeader } from '../../src/engine/index';
import type { ObjUpAxis } from '../../src/engine/io/objUpAxis';
import { BRAND } from '../../src/brand';
import { isPrintable } from '../../src/core/scene/objectRole';
import type { ThreeMfPlateLayout, ThreeMfProjectMeta } from '../../src/engine/io/threeMfExport';
import type { SlicerBed } from '../../src/engine/io/slicerPlateGrid';
import { type HeadlessSceneObject } from './headlessSupport.js';
import type { UserWarning } from './headlessUserAxes.js';
import { assertExportContent } from './exportContent.js';
import { freeMaterialFileName, writeObjPair } from './objFiles.js';
import { replaceFile } from './replaceFile.js';
import type { UnitSystem } from './types.js';
import { ToolError } from './toolError.js';

/** Resultado de exportación STL/3MF/OBJ en disco. */
export interface ExportFileResult {
  mode: 'headless';
  path: string;
  format: 'stl-binary' | 'stl-ascii' | '3mf' | 'obj';
  objectCount: number;
  triangles: number;
  /** Colores distintos escritos en `<basematerials>` (3MF) o materiales del MTL (OBJ). */
  colorCount?: number;
  /** OBJ: archivo de materiales escrito junto al OBJ y eje hacia arriba. */
  mtlPath?: string;
  upAxis?: ObjUpAxis;
  bytesWritten: number;
  /** Con placas: placas con piezas en el archivo y piezas imprimibles sin placa excluidas (como la app). */
  plateCount?: number;
  skippedUnplaced?: number;
  /**
   * 3MF: placas con cama propia de otro tamaño. El laminador supone una sola cama (la del proyecto) para todas, así
   * que van centradas en una celda de ese tamaño; revisa que sus piezas quepan.
   */
  otherBedPlates?: string[];
  /** Piezas que salieron sin el hueco de un negativo sin aplicar (`EXPORT_NEGATIVE_NOT_APPLIED`). */
  warnings?: UserWarning[];
}

/**
 * Objetos que el motor realmente exporta (sólidos visibles; mismo predicado `isPrintable` que la app:
 * negativos y referencias nunca se exportan), con error si no queda ninguno.
 */
function exportableObjects(targets: HeadlessSceneObject[]): HeadlessSceneObject[] {
  const solids = targets.filter(isPrintable);
  if (solids.length === 0) {
    throw new ToolError(
      'precondition',
      'There are no visible solid objects to export (hidden objects, negatives and references are not exported).'
    );
  }
  return solids;
}

/**
 * STL en texto a partir de un STL binario del motor (el mismo transcriptor que la app, `src/engine/io/stlAscii.ts`). Lo
 * usan el modo sin la app y `kura_export_stl` con la app, que pide siempre el binario y transcribe aquí: así los dos
 * escriben el mismo archivo. Rechaza bytes que no son un STL binario completo.
 */
export function asciiStlFromBinary(bytes: Uint8Array): Buffer {
  const count = bytes.byteLength >= 84 ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true) : -1;
  if (count < 0 || bytes.byteLength !== 84 + count * 50) throw new ToolError('failed', 'The STL to convert to ASCII is not a complete binary STL.');
  return Buffer.from(binaryStlToAscii(bytes, BRAND.name), 'utf8');
}

const asBuffer = (bytes: Uint8Array) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Escribe un STL (binario o ASCII) con las transformaciones mundiales aplicadas por el motor. */
export async function writeStlFile(
  outputPath: string,
  targets: HeadlessSceneObject[],
  binary: boolean
): Promise<ExportFileResult> {
  const solids = exportableObjects(targets);
  const binaryBytes = exportSceneToBinarySTL(solids, stlBrandHeader(BRAND));
  const triangles = new DataView(binaryBytes.buffer, binaryBytes.byteOffset).getUint32(80, true);
  const data = binary ? binaryBytes : asciiStlFromBinary(binaryBytes);
  assertExportContent('STL', asBuffer(data), triangles);

  const resolvedPath = resolve(outputPath);
  await mkdir(dirname(resolvedPath), { recursive: true });
  await replaceFile(resolvedPath, data);

  return {
    mode: 'headless',
    path: resolvedPath,
    format: binary ? 'stl-binary' : 'stl-ascii',
    objectCount: solids.length,
    triangles,
    bytesWritten: data.byteLength,
  };
}

/** Escribe un único 3MF estándar (como la app) con materiales y colores por triángulo generado por el motor. */
export async function write3mfFile(
  outputPath: string,
  targets: HeadlessSceneObject[],
  units: UnitSystem,
  /** Placas del laminador (Bambu Studio / OrcaSlicer) con dos o más placas reales, como la app. */
  plateLayout?: ThreeMfPlateLayout,
  /** Datos del proyecto: metadatos `Title` / `Description` / `Designer` (los vacíos se omiten). */
  projectMeta?: ThreeMfProjectMeta,
  /** Cama del proyecto: cada placa va donde la espera el laminador (esquina de la cama como origen, rejilla de placas). */
  slicerBed?: SlicerBed,
  /** Cada pieza de dos o más partes como un objeto con sus partes (por defecto true, como la app). */
  piecesAsObjects?: boolean,
): Promise<ExportFileResult> {
  // Sin interfaz no hay proyecto de ejemplo del laminador: sin `project_settings.config` (carga genérica).

  const solids = exportableObjects(targets);
  const slicer = { bed: slicerBed, ...(piecesAsObjects === false ? { piecesAsObjects } : {}) };
  const bytes = exportSceneTo3MF(solids, units, undefined, BRAND, undefined, plateLayout, projectMeta, slicer);

  // Lee de vuelta el modelo escrito por el motor para informar exactamente lo exportado
  const modelXml = strFromU8(unzipSync(bytes, { filter: (f) => f.name === '3D/3dmodel.model' })['3D/3dmodel.model']);
  const triangles = (modelXml.match(/<triangle /g) ?? []).length;
  const colorCount = (modelXml.match(/<base /g) ?? []).length;
  assertExportContent('3MF', asBuffer(bytes), triangles);

  const resolvedPath = resolve(outputPath);
  await mkdir(dirname(resolvedPath), { recursive: true });
  await replaceFile(resolvedPath, bytes);

  return {
    mode: 'headless',
    path: resolvedPath,
    format: '3mf',
    objectCount: solids.length,
    triangles,
    colorCount,
    bytesWritten: bytes.byteLength,
  };
}

/**
 * Escribe un OBJ y su MTL con el codificador de la app; el OBJ nombra al MTL como se llama en `mtlPath` (por
 * defecto, junto al OBJ y con un nombre libre). La herramienta entrega las dos rutas ya confinadas.
 */
export async function writeObjFile(
  outputPath: string,
  targets: HeadlessSceneObject[],
  upAxis: ObjUpAxis,
  mtlPath?: string,
): Promise<ExportFileResult> {
  const solids = exportableObjects(targets);
  const objPath = resolve(outputPath);
  await mkdir(dirname(objPath), { recursive: true });
  const paths = { obj: objPath, mtl: resolve(mtlPath ?? join(dirname(objPath), await freeMaterialFileName(objPath))) };
  const { obj, mtl } = exportSceneToOBJ(solids, basename(paths.mtl, '.mtl'), BRAND, upAxis);
  const data = Buffer.from(obj, 'utf8');
  await writeObjPair(paths, data, Buffer.from(mtl, 'utf8'));

  return {
    mode: 'headless',
    path: paths.obj,
    mtlPath: paths.mtl,
    format: 'obj',
    upAxis,
    objectCount: solids.length,
    triangles: solids.reduce((sum, o) => sum + Math.floor(o.mesh.indices.length / 3), 0),
    colorCount: (mtl.match(/^newmtl /gm) ?? []).length,
    bytesWritten: data.byteLength,
  };
}
