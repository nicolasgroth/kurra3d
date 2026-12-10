/**
 * @file src/engine/__tests__/pieceFixtures.ts
 * @description 3MF sintético de piezas de varias partes para las pruebas del vínculo de partes (lote
 * fix/repartir-partes-juntas): el archivo (`pieceFixture3mf.ts`) y la medición de la posición de cada logo respecto
 * de su base, por geometría (sin leer el vínculo).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { poseBounds } from '../../core/scene/plateArrange';
import type { SceneObject } from '../../types/kura';
import { LOGO_COLOR } from './pieceFixture3mf';

export { LOGO_COLOR, multiPart3mf } from './pieceFixture3mf';

type Box = NonNullable<ReturnType<typeof poseBounds>>;
const boxOf = (o: SceneObject): Box => poseBounds(o.mesh, o.position, o.rotation, o.scale)!;
const isLogo = (o: SceneObject) => o.color.toLowerCase() === LOGO_COLOR;

/** Pares (logo, base) por geometría: la base cuya caja XZ contiene el centro del logo y lo toca en altura. */
export function logoPairs(objects: readonly SceneObject[]): Array<{ logo: string; base: string | null }> {
  const bases = objects.filter((o) => !isLogo(o));
  return objects.filter(isLogo).map((logo) => {
    const l = boxOf(logo);
    const cx = (l.minX + l.maxX) / 2, cz = (l.minZ + l.maxZ) / 2;
    const base = bases.find((b) => {
      const k = boxOf(b);
      return cx >= k.minX && cx <= k.maxX && cz >= k.minZ && cz <= k.maxZ && l.minY <= k.maxY + 1e-6 && l.maxY >= k.maxY - 1e-6;
    });
    return { logo: logo.id, base: base?.id ?? null };
  });
}

/** Diferencia de los mínimos de caja (logo − base) por par; null si falta alguno. */
export function relativeOffsets(objects: readonly SceneObject[], pairs: ReadonlyArray<{ logo: string; base: string | null }>): Array<[number, number, number] | null> {
  const byId = new Map(objects.map((o) => [o.id, o]));
  return pairs.map((p) => {
    const l = byId.get(p.logo), b = p.base ? byId.get(p.base) : undefined;
    if (!l || !b) return null;
    const lb = boxOf(l), bb = boxOf(b);
    return [lb.minX - bb.minX, lb.minY - bb.minY, lb.minZ - bb.minZ];
  });
}

/** Cuántos pares conservan su posición relativa (diferencia ≤ `tol` mm en cada eje). */
export function keptPairs(before: ReadonlyArray<[number, number, number] | null>, after: ReadonlyArray<[number, number, number] | null>, tol = 1e-6): number {
  return before.filter((b, i) => {
    const a = after[i];
    return b !== null && a !== null && b.every((v, k) => Math.abs(v - a[k]) <= tol);
  }).length;
}
