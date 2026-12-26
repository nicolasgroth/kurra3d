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

import { HeadlessCommandError } from './headlessSupport.js';
import { threeMfContent } from './threeMfContent.js';

export type ExportLabel = 'STL' | '3MF' | 'OBJ' | 'MTL';

/** Triángulos que trae el archivo, o por qué no sirve. */
type Content = { triangles: number } | { problem: string };

const STL_HEADER_BYTES = 84;
const STL_TRIANGLE_BYTES = 50;
/** Normal y tres vértices: lo que sigue en cada triángulo son 2 bytes de atributo. */
const STL_TRIANGLE_FLOATS = 12;
/** Un triángulo así de aplastado (área doble frente al cuadrado de su lado, al cuadrado) es una línea o un punto. */
const FLAT_RATIO_SQ = 1e-12;
const NOT_NUMBERS = { problem: 'it has coordinates that are not numbers' };
const NO_AREA = { problem: 'none of its triangles has any area' };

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

/** Si el triángulo cuyos nueve números empiezan en `at` tiene área. */
function hasArea(c: ArrayLike<number>, at: number): boolean {
  const [ux, uy, uz] = [c[at + 3] - c[at], c[at + 4] - c[at + 1], c[at + 5] - c[at + 2]];
  const [vx, vy, vz] = [c[at + 6] - c[at], c[at + 7] - c[at + 1], c[at + 8] - c[at + 2]];
  const crossSq = (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2;
  const sideSq = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz);
  return crossSq > FLAT_RATIO_SQ * sideSq * sideSq;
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
    area ||= hasArea(numbers, 3);
  }
  return area || triangles === 0 ? { triangles } : NO_AREA;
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
      if (vertices % 3 === 0) area ||= hasArea(corners, 0);
    }
  }
  if (!closed || vertices !== facets * 3) return { problem: 'the text STL is cut short' };
  return area || facets === 0 ? { triangles: facets } : NO_AREA;
}

function stlContent(bytes: Buffer): Content {
  if (bytes.byteLength >= STL_HEADER_BYTES) {
    const count = bytes.readUInt32LE(STL_HEADER_BYTES - 4);
    if (bytes.byteLength === STL_HEADER_BYTES + count * STL_TRIANGLE_BYTES) return binaryStl(bytes, count);
  }
  return /^\s*solid\b/.test(bytes.toString('latin1', 0, 256)) ? textStl(bytes) : { problem: 'it is neither a complete binary STL nor a text one' };
}

function objContent(bytes: Buffer): Content {
  let vertices = 0;
  let triangles = 0;
  let lastUsed = 0;
  for (const [word, ...rest] of lineWords(bytes)) {
    if (word === 'v') {
      if (!allFinite(rest)) return NOT_NUMBERS;
      vertices++;
    } else if (word === 'f') {
      const corners = rest.map((corner) => Number(corner.split('/')[0]));
      if (corners.length < 3 || corners.some((c) => !Number.isInteger(c) || c < 1)) return { problem: 'it has faces that cannot be read' };
      lastUsed = Math.max(lastUsed, ...corners);
      triangles += corners.length - 2;
    }
  }
  return lastUsed > vertices ? { problem: 'it has faces with vertices that do not exist' } : { triangles };
}

const hasMaterial = (bytes: Buffer) => bytes.toString('latin1', 0, 7) === 'newmtl ' || bytes.includes('\nnewmtl ');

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
    case 'MTL': return hasMaterial(bytes) ? null : 'it defines no materials';
  }
}

/**
 * Lanza si lo que entregó la app no es un archivo completo de ese formato. Se llama antes de tocar el disco.
 *
 * @param expectedTriangles Triángulos que la app dice haber exportado, si lo dijo: con menos, el archivo está cortado.
 */
export function assertExportContent(label: ExportLabel, bytes: Buffer, expectedTriangles?: number): void {
  const problem = contentProblem(label, bytes, expectedTriangles);
  if (problem) throw new HeadlessCommandError('failed', `The Kurra Studio UI answered with contents that are not a valid ${label} file (${problem}); nothing was written to disk.`);
}
