/**
 * @file src/core/scene/copyNames.ts
 * @description Nombres de las copias al duplicar, repetir en un patrón o reflejar: el del original con la marca del idioma
 * («Cubo 1 (copia)», «Cubo 1 (espejo)») y, si ya está en uso, con un número («Cubo 1 (copia 2)»). Copiar una copia sigue la
 * misma cuenta en vez de repetir la marca. Funciones puras: las marcas llegan ya traducidas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Marcas de copia (o de espejo) del idioma activo: la primera («(copia)») y la numerada desde la segunda. */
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

/**
 * `name` si nadie lo usa; si no, con el primer número libre («Patrón de Tornillo ×6 (2)»). Con `maxLength` el nombre base
 * se recorta para que el número quepa.
 */
export function freeName(name: string, taken: Iterable<string>, maxLength = Infinity): string {
  const used = new Set(taken);
  let free = name.slice(0, maxLength);
  for (let n = 2; used.has(free); n++) {
    const mark = ` (${n})`;
    free = `${name.slice(0, maxLength - mark.length)}${mark}`;
  }
  return free;
}
