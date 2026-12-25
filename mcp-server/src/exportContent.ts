/**
 * @file mcp-server/src/exportContent.ts
 * @description Comprobación de lo que entrega la app al exportar, antes de escribirlo: que sea de verdad un STL, un 3MF
 * o un OBJ (con su MTL) y que traiga los triángulos que la app dice haber exportado. Así un texto en blanco, otro formato
 * o un archivo cortado no reemplaza a uno bueno. En STL y OBJ revisa además los números y, en OBJ, los índices; del 3MF
 * solo descomprime el modelo y cuenta. No juzga la malla (si está cerrada o se cruza): eso es de otras herramientas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { unzipBounded } from '../../src/engine/io/boundedUnzip';

export type ExportLabel = 'STL' | '3MF' | 'OBJ' | 'MTL';

/** Triángulos que trae el archivo, o por qué no sirve. */
type Content = { triangles: number } | { problem: string };

const STL_HEADER_BYTES = 84;
const STL_TRIANGLE_BYTES = 50;
/** Normal y tres vértices: lo que sigue en cada triángulo son 2 bytes de atributo. */
const STL_TRIANGLE_FLOATS = 12;
/** Tope del modelo descomprimido de un 3MF: el puente no entrega más de 64 MiB y su XML se comprime unas 5 a 10 veces. */
const MODEL_MAX_BYTES = 1024 * 1024 * 1024;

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

function countOf(bytes: Buffer, text: string): number {
  let count = 0;
  for (let at = bytes.indexOf(text); at >= 0; at = bytes.indexOf(text, at + text.length)) count++;
  return count;
}

function binaryStl(bytes: Buffer, triangles: number): Content {
  for (let t = 0; t < triangles; t++) {
    for (let i = 0; i < STL_TRIANGLE_FLOATS; i++) {
      if (!Number.isFinite(bytes.readFloatLE(STL_HEADER_BYTES + t * STL_TRIANGLE_BYTES + i * 4))) return { problem: 'it has coordinates that are not numbers' };
    }
  }
  return { triangles };
}

function textStl(bytes: Buffer): Content {
  let facets = 0;
  let vertices = 0;
  let closed = false;
  for (const [word, ...rest] of lineWords(bytes)) {
    if (word === 'facet') facets++;
    else if (word === 'endsolid') closed = true;
    else if (word === 'vertex') {
      if (!allFinite(rest)) return { problem: 'it has coordinates that are not numbers' };
      vertices++;
    }
  }
  return closed && vertices === facets * 3 ? { triangles: facets } : { problem: 'the text STL is cut short' };
}

function stlContent(bytes: Buffer): Content {
  if (bytes.byteLength >= STL_HEADER_BYTES) {
    const count = bytes.readUInt32LE(STL_HEADER_BYTES - 4);
    if (bytes.byteLength === STL_HEADER_BYTES + count * STL_TRIANGLE_BYTES) return binaryStl(bytes, count);
  }
  return /^\s*solid\b/.test(bytes.toString('latin1', 0, 256)) ? textStl(bytes) : { problem: 'it is neither a complete binary STL nor a text one' };
}

function threeMfContent(bytes: Buffer): Content {
  let models: Buffer[];
  try {
    const parts = unzipBounded(bytes, (name) => /^\/?3D\/.+\.model$/i.test(name), MODEL_MAX_BYTES);
    models = Object.values(parts).map((part) => Buffer.from(part.buffer, part.byteOffset, part.byteLength));
  } catch {
    return { problem: 'it is not a complete ZIP package' };
  }
  if (models.length === 0) return { problem: 'the package has no 3D model' };
  if (models.some((model) => !model.includes('<model') || !model.includes('</model>'))) return { problem: 'its 3D model is damaged' };
  // Puede traer más triángulos que los informados: las piezas ocultas y los negativos viajan sin imprimirse.
  return { triangles: models.reduce((sum, model) => sum + (model.includes('<vertex ') ? countOf(model, '<triangle ') : 0), 0) };
}

function objContent(bytes: Buffer): Content {
  let vertices = 0;
  let triangles = 0;
  let lastUsed = 0;
  for (const [word, ...rest] of lineWords(bytes)) {
    if (word === 'v') {
      if (!allFinite(rest)) return { problem: 'it has coordinates that are not numbers' };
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
  if (problem) throw new Error(`The Kurra Studio UI answered with contents that are not a valid ${label} file (${problem}); nothing was written to disk.`);
}
