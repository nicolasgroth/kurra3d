/**
 * @file src/core/scene/copyNames.ts
 * @description Nombres de las copias al duplicar: el del original con la marca de copia del idioma («Cubo 1 (copia)») y, si
 * ya está en uso, con un número («Cubo 1 (copia 2)»). Duplicar una copia sigue la misma cuenta en vez de repetir la marca.
 * Función pura: las marcas llegan ya traducidas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Marcas de copia del idioma activo: la primera («(copia)») y la numerada desde la segunda. */
export interface CopyMarks {
  first: string;
  numbered: (n: number) => string;
}

/** Lugar del número en la marca numerada, para reconocerla (no aparece en ningún texto). */
const SLOT = 987654321;
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Entrega un generador de nombres de copia: cada uno queda fuera de `taken` y de los que ya entregó, así que varias piezas
 * duplicadas a la vez (también con el mismo nombre) reciben nombres distintos.
 */
export function copyNamer(taken: Iterable<string>, marks: CopyMarks): (sourceName: string) => string {
  const used = new Set(taken);
  const numbered = escapeRegExp(marks.numbered(SLOT)).replace(String(SLOT), '\\d+');
  const mark = new RegExp(`^(.+) (?:${escapeRegExp(marks.first)}|${numbered})$`, 's');
  return (sourceName) => {
    const base = mark.exec(sourceName)?.[1] ?? sourceName;
    let name = `${base} ${marks.first}`;
    for (let n = 2; used.has(name); n++) name = `${base} ${marks.numbered(n)}`;
    used.add(name);
    return name;
  };
}
