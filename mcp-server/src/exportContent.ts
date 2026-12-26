/**
 * @file mcp-server/src/exportContent.ts
 * @description Comprobación de lo que entrega la app al exportar, antes de escribirlo: que sea de verdad un STL, un 3MF
 * o un OBJ (con su MTL) y que traiga los triángulos que la app dice haber exportado. Así un texto en blanco, otro formato
 * o un archivo cortado o dañado no reemplaza a uno bueno. Revisa los números, los índices y, en STL, que algún triángulo
 * tenga área; el 3MF, en `threeMfContent.ts`. No juzga la malla (si está cerrada o se cruza): eso es de otras herramientas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { hasArea, NO_AREA } from './meshArea.js';
import { threeMfContent, type ThreeMfContent } from './threeMfContent.js';
import { ToolError } from './toolError.js';

export type ExportLabel = 'STL' | '3MF' | 'OBJ' | 'MTL';

/** Triángulos que trae el archivo, o por qué no sirve. */
type Content = { triangles: number } | { problem: string };

const STL_HEADER_BYTES = 84;
const STL_TRIANGLE_BYTES = 50;
/** Normal y tres vértices: lo que sigue en cada triángulo son 2 bytes de atributo. */
const STL_TRIANGLE_FLOATS = 12;
const NOT_NUMBERS = { problem: 'it has coordinates that are not numbers' };
const FLAT = { problem: NO_AREA };

const allFinite = (numbers: readonly string[]) => numbers.length >= 3 && numbers.slice(0, 3).every((n) => n !== '' && Number.isFinite(Number(n)));

/** Las palabras de cada línea, sin pasar el archivo entero a texto. */
function* lineWords(bytes: Buffer): Generator<string[]> {
  for (let start = 0; start < bytes.length;) {
    const next = bytes.indexOf(10, start);
    const end = next < 0 ? bytes.length : next;
    yield bytes.toString('latin1', start, end).trim().split(/\s+/);
    start = end + 1;
  }
}

function binaryStl(bytes: Buffer, triangles: number): Content {
  const numbers = new Float64Array(STL_TRIANGLE_FLOATS);
  let area = false;
  for (let t = 0; t < triangles; t++) {
    for (let i = 0; i < STL_TRIANGLE_FLOATS; i++) {
      numbers[i] = bytes.readFloatLE(STL_HEADER_BYTES + t * STL_TRIANGLE_BYTES + i * 4);
      if (!Number.isFinite(numbers[i])) return NOT_NUMBERS;
    }
    // Los tres primeros son la normal.
    area ||= hasArea(numbers, 3, 6, 9);
  }
  return area || triangles === 0 ? { triangles } : FLAT;
}

function textStl(bytes: Buffer): Content {
  let facets = 0;
  let vertices = 0;
  let closed = false;
  let area = false;
  const corners = new Float64Array(9);
  for (const [word, ...rest] of lineWords(bytes)) {
    if (word === 'facet') facets++;
    else if (word === 'endsolid') closed = true;
    else if (word === 'vertex') {
      if (!allFinite(rest)) return NOT_NUMBERS;
      for (let axis = 0; axis < 3; axis++) corners[(vertices % 3) * 3 + axis] = Number(rest[axis]);
      vertices++;
      if (vertices % 3 === 0) area ||= hasArea(corners, 0, 3, 6);
    }
  }
  if (!closed || vertices !== facets * 3) return { problem: 'the text STL is cut short' };
  return area || facets === 0 ? { triangles: facets } : FLAT;
}

function stlContent(bytes: Buffer): Content {
  if (bytes.byteLength >= STL_HEADER_BYTES) {
    const count = bytes.readUInt32LE(STL_HEADER_BYTES - 4);
    if (bytes.byteLength === STL_HEADER_BYTES + count * STL_TRIANGLE_BYTES) return binaryStl(bytes, count);
  }
  return /^\s*solid\b/.test(bytes.toString('latin1', 0, 256)) ? textStl(bytes) : { problem: 'it is neither a complete binary STL nor a text one' };
}

function objContent(bytes: Buffer): Content {
  const points: number[] = [];
  let triangles = 0;
  let lastUsed = 0;
  let area = false;
  for (const [word, ...rest] of lineWords(bytes)) {
    if (word === 'v') {
      if (!allFinite(rest)) return NOT_NUMBERS;
      points.push(Number(rest[0]), Number(rest[1]), Number(rest[2]));
    } else if (word === 'f') {
      const corners = rest.map((corner) => Number(corner.split('/')[0]));
      if (corners.length < 3 || corners.some((c) => !Number.isInteger(c) || c < 1)) return { problem: 'it has faces that cannot be read' };
      lastUsed = Math.max(lastUsed, ...corners);
      triangles += corners.length - 2;
      for (let i = 2; i < corners.length && !area; i++) area = hasArea(points, 3 * corners[0] - 3, 3 * corners[i - 1] - 3, 3 * corners[i] - 3);
    }
  }
  if (lastUsed * 3 > points.length) return { problem: 'it has faces with vertices that do not exist' };
  return area || triangles === 0 ? { triangles } : FLAT;
}

/** Materiales que define un MTL, con su color; null si a alguno le falta o no se puede leer. */
function mtlMaterials(bytes: Buffer): Set<string> | null {
  const names = new Set<string>();
  let pending = false;
  for (const [word, ...rest] of lineWords(bytes)) {
    if (word === 'newmtl') {
      if (pending) return null;
      names.add(rest.join(' '));
      pending = true;
    } else if (word === 'Kd') {
      if (!allFinite(rest)) return null;
      pending = false;
    }
  }
  return pending ? null : names;
}

function mtlProblem(bytes: Buffer): string | null {
  const materials = mtlMaterials(bytes);
  if (!materials) return 'it has materials without a readable color';
  return materials.size > 0 ? null : 'it defines no materials';
}

function geometryProblem(content: Content, expected: number | undefined): string | null {
  if ('problem' in content) return content.problem;
  if (content.triangles === 0) return 'it has no triangles';
  if (expected !== undefined && content.triangles < expected) return `it has ${content.triangles} triangles out of ${expected}`;
  return null;
}

/** Por qué `bytes` no sirve como archivo de ese formato, o null si sirve. */
function contentProblem(label: ExportLabel, bytes: Buffer, expected: number | undefined): string | null {
  switch (label) {
    case 'STL': return geometryProblem(stlContent(bytes), expected);
    case '3MF': return geometryProblem(threeMfContent(bytes), expected);
    case 'OBJ': return geometryProblem(objContent(bytes), expected);
    case 'MTL': return mtlProblem(bytes);
  }
}

const damaged = (label: ExportLabel, problem: string) =>
  new ToolError('failed', `The exported contents are not a valid ${label} file (${problem}); nothing was written to disk.`);

/**
 * Lanza si lo que se va a escribir no es un archivo completo de ese formato, venga de la app o del motor sin interfaz.
 * Se llama antes de tocar el disco.
 *
 * @param expectedTriangles Triángulos que se dicen exportados, si se saben: con menos, el archivo está cortado.
 */
export function assertExportContent(label: ExportLabel, bytes: Buffer, expectedTriangles?: number): void {
  const problem = contentProblem(label, bytes, expectedTriangles);
  if (problem) throw damaged(label, problem);
}

/** Triángulos y colores de un 3MF recién armado; lanza si no sirve. */
export function readThreeMf(bytes: Buffer): ThreeMfContent {
  const content = threeMfContent(bytes);
  if ('problem' in content) throw damaged('3MF', content.problem);
  if (content.triangles === 0) throw damaged('3MF', 'it has no triangles');
  return content;
}

/** Lanza si el OBJ y su MTL no sirven, o si el OBJ no encuentra en `mtlName` los colores que usa. */
export function assertObjPair(obj: Buffer, mtl: Buffer, mtlName: string, expectedTriangles?: number): void {
  assertExportContent('OBJ', obj, expectedTriangles);
  assertExportContent('MTL', mtl);
  const materials = mtlMaterials(mtl)!;
  let named = false;
  for (const [word, ...rest] of lineWords(obj)) {
    const value = rest.join(' ');
    if (word === 'mtllib') named ||= value === mtlName;
    else if (word === 'usemtl' && !materials.has(value)) throw damaged('OBJ', 'it uses colors that its .mtl does not define');
  }
  if (!named) throw damaged('OBJ', 'it does not name its .mtl');
}
