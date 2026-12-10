/**
 * @file src/engine/__tests__/pieceFixtures.ts
 * @description 3MF sintético de piezas de varias partes para las pruebas del vínculo de partes (lote
 * fix/repartir-partes-juntas): 3 objetos de 2 partes (base negra de 20 mm y logo amarillo de 6 mm hundido 3 mm en
 * su cara superior) y 2 objetos de 1 parte (cubo gris de 12 mm), con placas del laminador opcionales. Incluye la
 * medición de la posición de cada logo respecto de su base, por geometría (sin leer el vínculo).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cubeMeshXml, modelXml, pack3mf, translate } from './ioFixtures';
import { poseBounds } from '../../core/scene/plateArrange';
import type { SceneObject } from '../../types/kura';

export const LOGO_COLOR = '#ffff00';

/**
 * 3 objetos de dos partes (ítems 10, 11, 12) y 2 de una parte (ítems 20, 21). Con `plates`, dos placas del
 * laminador: la 1 con los ítems 10, 11 y 20; la 2 con 12 y 21.
 */
export function multiPart3mf(opts: { plates?: boolean } = {}): ArrayBuffer {
  const res =
    `<basematerials id="1"><base name="negro" displaycolor="#000000FF"/><base name="amarillo" displaycolor="#FFFF00FF"/><base name="gris" displaycolor="#808080FF"/></basematerials>` +
    `<object id="1" type="model" pid="1" pindex="0">${cubeMeshXml(20)}</object>` +
    `<object id="2" type="model" pid="1" pindex="1">${cubeMeshXml(6, [7, 4, 17])}</object>` +
    `<object id="3" type="model" pid="1" pindex="2">${cubeMeshXml(12)}</object>` +
    [10, 11, 12].map((id) => `<object id="${id}" type="model"><components><component objectid="1" transform="${translate(0, 0, 0)}"/><component objectid="2" transform="${translate(0, 0, 0)}"/></components></object>`).join('') +
    [20, 21].map((id) => `<object id="${id}" type="model"><components><component objectid="3" transform="${translate(0, 0, 0)}"/></components></object>`).join('');
  const build = [10, 11, 12, 20, 21].map((id, i) => `<item objectid="${id}" transform="${translate(i * 40, 0, 0)}"/>`).join('');
  const files: Record<string, string> = { '3D/3dmodel.model': modelXml(res, build) };
  if (opts.plates) {
    const inst = (id: number) => `<model_instance><metadata key="object_id" value="${id}"/><metadata key="instance_id" value="0"/></model_instance>`;
    files['Metadata/model_settings.config'] =
      `<?xml version="1.0"?><config>` +
      `<plate><metadata key="plater_id" value="1"/>${inst(10)}${inst(11)}${inst(20)}</plate>` +
      `<plate><metadata key="plater_id" value="2"/>${inst(12)}${inst(21)}</plate></config>`;
  }
  return pack3mf(files);
}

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
