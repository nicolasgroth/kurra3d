/**
 * @file mcp-server/src/exportContent.ts
 * @description Comprobación mínima de lo que entrega la app al exportar, antes de escribirlo: que los bytes sean de
 * verdad un STL, un 3MF o un OBJ con geometría (y su MTL), y no un texto en blanco, un archivo cortado u otro formato.
 * No valida la malla: solo evita reemplazar un archivo bueno por algo que ningún programa puede abrir.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { unzipSync } from 'fflate';

export type ExportLabel = 'STL' | '3MF' | 'OBJ' | 'MTL';

const STL_HEADER_BYTES = 84;
const STL_TRIANGLE_BYTES = 50;

/** `text` empieza una línea del archivo. */
const hasLine = (bytes: Buffer, text: string) => bytes.subarray(0, text.length).toString('latin1') === text || bytes.includes(`\n${text}`);

function stlProblem(bytes: Buffer): string | null {
  if (bytes.byteLength >= STL_HEADER_BYTES) {
    const count = bytes.readUInt32LE(STL_HEADER_BYTES - 4);
    if (bytes.byteLength === STL_HEADER_BYTES + count * STL_TRIANGLE_BYTES) return count > 0 ? null : 'it has no triangles';
  }
  const isText = /^\s*solid\b/.test(bytes.subarray(0, 256).toString('latin1'));
  if (!isText) return 'it is neither a complete binary STL nor a text one';
  return bytes.includes('facet normal') && bytes.includes('endsolid') ? null : 'the text STL has no triangles or is cut short';
}

function threeMfProblem(bytes: Buffer): string | null {
  let hasModel = false;
  try {
    // Solo lee el índice del ZIP: no descomprime nada.
    unzipSync(bytes, { filter: (file) => { hasModel ||= /^\/?3D\/[^/]+\.model$/i.test(file.name) && file.originalSize > 0; return false; } });
  } catch {
    return 'it is not a complete ZIP package';
  }
  return hasModel ? null : 'the package has no 3D model';
}

/** Por qué `bytes` no sirve como archivo de ese formato, o null si pasa lo mínimo. */
function contentProblem(label: ExportLabel, bytes: Buffer): string | null {
  switch (label) {
    case 'STL': return stlProblem(bytes);
    case '3MF': return threeMfProblem(bytes);
    case 'OBJ': return hasLine(bytes, 'v ') && hasLine(bytes, 'f ') ? null : 'it has no vertices or no faces';
    case 'MTL': return hasLine(bytes, 'newmtl ') ? null : 'it defines no materials';
  }
}

/** Lanza si lo que entregó la app no es un archivo de ese formato. Se llama antes de tocar el disco. */
export function assertExportContent(label: ExportLabel, bytes: Buffer): void {
  const problem = contentProblem(label, bytes);
  if (problem) throw new Error(`The Kurra Studio UI answered with contents that are not a valid ${label} file (${problem}); nothing was written to disk.`);
}
