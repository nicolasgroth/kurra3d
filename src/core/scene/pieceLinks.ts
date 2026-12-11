/**
 * @file src/core/scene/pieceLinks.ts
 * @description Vínculo de partes (`SceneObject.pieceRef`, lote fix/repartir-partes-juntas): las partes que vienen de
 * un mismo objeto de un 3MF comparten un id invisible y Repartir las mueve como un bloque. Funciones puras:
 * - `importPieceRefs`: el vínculo nace al importar (un id nuevo por ítem de `<build>` con dos o más partes).
 * - `pieceBlocks` / `principalPart`: los bloques de la escena y su parte principal (la que manda al repartir).
 * - `relinkCopies` / `withoutPieceRef`: las copias nunca quedan vinculadas a los originales; las copias juntas de dos o
 *   más partes de un mismo vínculo quedan vinculadas entre sí con un vínculo nuevo.
 * - `releasedParts` / `unlinkParts`: soltar el vínculo de las partes que Repartir movió con «Mantener juntas las
 *   partes» desmarcada (lote feat/repartir-separar-partes).
 * Regla general: quien conserva su identidad conserva el vínculo; quien nace de cortar o de combinar, no.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../../types/kura';

/** Prefijo de los ids de vínculo (`piece_xxxxxxxx`). */
export const PIECE_ID_PREFIX = 'piece';

/** Parte importada mínima: de qué modelo viene y su ítem de `<build>` (`ImportedPart.group`). */
export interface ImportedPartRef {
  /** Clave del archivo de origen dentro del lote (dos archivos iguales tienen claves distintas). */
  model: number;
  /** Solo los 3MF traen objetos de varias partes con significado de pieza. */
  format: string;
  group: number;
}

/**
 * Vínculo de cada parte importada (mismo orden que `parts`): las partes de un mismo ítem de `<build>` de un 3MF con
 * dos o más partes reciben un id nuevo compartido; las demás, `undefined`. `makeId` da ids frescos, así dos
 * importaciones del mismo archivo, o dos instancias de una misma malla, nunca comparten vínculo.
 */
export function importPieceRefs(parts: readonly ImportedPartRef[], makeId: () => string): Array<string | undefined> {
  const key = (p: ImportedPartRef) => `${p.model}:${p.group}`;
  const counts = new Map<string, number>();
  for (const p of parts) if (p.format === '3mf') counts.set(key(p), (counts.get(key(p)) ?? 0) + 1);
  const ids = new Map<string, string>();
  return parts.map((p) => {
    if (p.format !== '3mf' || (counts.get(key(p)) ?? 0) < 2) return undefined;
    let id = ids.get(key(p));
    if (!id) {
      id = makeId();
      ids.set(key(p), id);
    }
    return id;
  });
}

/** Volumen absoluto en mundo (mm³) con la escala del objeto; 0 sin estadísticas. */
const worldVolume = (o: SceneObject) => Math.abs((o.stats?.volumeMm3 ?? 0) * o.scale[0] * o.scale[1] * o.scale[2]);

/**
 * Parte principal de un vínculo: el sólido (no agregado) de mayor volumen absoluto; empate, el primero en el orden de
 * la escena. null si el vínculo no tiene sólidos (entonces no forma bloque).
 */
export function principalPart(members: readonly SceneObject[]): SceneObject | null {
  let best: SceneObject | null = null;
  let bestVolume = -1;
  for (const o of members) {
    if (o.role !== 'solid' || o.metadata?.addon) continue;
    const v = worldVolume(o);
    if (v > bestVolume) {
      best = o;
      bestVolume = v;
    }
  }
  return best;
}

/** Bloque de pieza: la parte principal y las otras partes del vínculo (en el orden de la escena). */
export interface PieceBlock {
  ref: string;
  principal: SceneObject;
  others: SceneObject[];
}

/**
 * Bloques de la escena, indexados por el id de cada parte. Solo cuentan los vínculos con dos o más partes que no son
 * agregados (los agregados siguen a su anfitriona por su cuenta) y con al menos un sólido.
 */
export function pieceBlocks(objects: readonly SceneObject[]): Map<string, PieceBlock> {
  const byRef = new Map<string, SceneObject[]>();
  for (const o of objects) {
    if (o.pieceRef === undefined || o.metadata?.addon) continue;
    const list = byRef.get(o.pieceRef);
    if (list) list.push(o);
    else byRef.set(o.pieceRef, [o]);
  }
  const out = new Map<string, PieceBlock>();
  for (const [ref, members] of byRef) {
    if (members.length < 2) continue;
    const principal = principalPart(members);
    if (!principal) continue;
    const block: PieceBlock = { ref, principal, others: members.filter((m) => m !== principal) };
    for (const m of members) out.set(m.id, block);
  }
  return out;
}

/** `next` con el vínculo de `from` (un objeto reconstruido que conserva su identidad, p. ej. Aplicar restas). */
export function keepPieceRef<T extends Pick<SceneObject, 'pieceRef'>>(next: T, from: Pick<SceneObject, 'pieceRef'>): T {
  if (next.pieceRef === from.pieceRef) return next;
  return from.pieceRef === undefined ? withoutPieceRef(next) : { ...next, pieceRef: from.pieceRef };
}

/** El objeto sin vínculo (misma referencia si no lo tenía). */
export function withoutPieceRef<T extends Pick<SceneObject, 'pieceRef'>>(o: T): T {
  if (o.pieceRef === undefined) return o;
  const { pieceRef: _drop, ...rest } = o;
  return rest as T;
}

/**
 * Vínculos de unas copias (`pairs[i].copy` sale de `pairs[i].source`): ninguna queda vinculada a su original; las que
 * salen de dos o más partes de un mismo vínculo quedan vinculadas entre sí con un id nuevo. Devuelve las copias en el
 * mismo orden.
 */
export function relinkCopies<T extends Pick<SceneObject, 'pieceRef'>>(
  pairs: ReadonlyArray<{ source: Pick<SceneObject, 'pieceRef'>; copy: T }>, makeId: () => string,
): T[] {
  const counts = new Map<string, number>();
  for (const { source } of pairs) if (source.pieceRef !== undefined) counts.set(source.pieceRef, (counts.get(source.pieceRef) ?? 0) + 1);
  const fresh = new Map<string, string>();
  return pairs.map(({ source, copy }) => {
    const ref = source.pieceRef;
    if (ref === undefined || (counts.get(ref) ?? 0) < 2) return withoutPieceRef(copy);
    let id = fresh.get(ref);
    if (!id) {
      id = makeId();
      fresh.set(ref, id);
    }
    return { ...copy, pieceRef: id };
  });
}

/**
 * Partes a soltar entre las movidas (`ids`): todas las que tienen vínculo, en el orden de `ids` (también la que quedó
 * sola en su vínculo tras otro reparto). `pieces`: cuántas piezas de dos o más partes (`pieceBlocks`) se separan. Lo
 * usa Repartir con «Mantener juntas las partes» desmarcada.
 */
export function releasedParts(objects: readonly SceneObject[], ids: Iterable<string>): { parts: string[]; pieces: number } {
  const blocks = pieceBlocks(objects);
  const byId = new Map(objects.map((o) => [o.id, o]));
  const parts: string[] = [];
  const touched = new Set<PieceBlock>();
  for (const id of new Set(ids)) {
    if (byId.get(id)?.pieceRef === undefined) continue;
    parts.push(id);
    const block = blocks.get(id);
    if (block) touched.add(block);
  }
  return { parts, pieces: touched.size };
}

/** Objetos con las partes `ids` sin vínculo (el resto, misma referencia). */
export function unlinkParts<T extends Pick<SceneObject, 'id' | 'pieceRef'>>(objects: readonly T[], ids: ReadonlySet<string>): T[] {
  return ids.size === 0 ? [...objects] : objects.map((o) => (ids.has(o.id) ? withoutPieceRef(o) : o));
}

/** Una parte del bloque recibe la placa del bloque si es sólida o si ya tenía placa (los negativos sueltos, no). */
export const partGetsPlate = (o: SceneObject) => o.role === 'solid' || o.plateRef !== undefined;
