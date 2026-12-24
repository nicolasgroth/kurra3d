/**
 * @file src/engine/io/objUpAxis.ts
 * @description Eje hacia arriba de un OBJ: los dos valores que se pueden elegir al exportar (Z por defecto, Y para
 * programas de modelado y animación), la cabecera que lo declara y su lectura al importar. Sin dependencias del motor:
 * lo usan también el diálogo, las preferencias, el Command Bus y el servidor MCP.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Eje que apunta hacia arriba en el archivo OBJ. */
export type ObjUpAxis = 'z' | 'y';

export const OBJ_UP_AXES: readonly ObjUpAxis[] = ['z', 'y'];

/** Z arriba, como el STL y los laminadores. */
export const DEFAULT_OBJ_UP_AXIS: ObjUpAxis = 'z';

/** Fin de nuestra cabecera de exportación (con o sin firma de marca delante). */
export const objHeaderTail = (upAxis: ObjUpAxis) => `Wavefront OBJ Export (Units: mm, ${upAxis === 'z' ? 'Z' : 'Y'}-up)`;

/**
 * Eje que declara la cabecera de exportación de Kurra Studio, o `null` si el archivo no la trae (otro programa). Solo
 * mira hasta la primera línea con contenido: un comentario posterior no cuenta. Tolera BOM y CRLF (`trim` quita U+FEFF y
 * `\r`). Un archivo de otro programa que copie esta cabecera se lee como nuestro: es lo esperado, porque la cabecera
 * declara justamente esa orientación.
 */
export function declaredObjUpAxis(text: string): ObjUpAxis | null {
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end).trim();
    start = end + 1;
    if (!line) continue;
    if (!line.startsWith('#')) return null;
    const comment = line.slice(1).trim();
    return OBJ_UP_AXES.find((axis) => comment === objHeaderTail(axis) || comment.endsWith(` — ${objHeaderTail(axis)}`)) ?? null;
  }
  return null;
}
