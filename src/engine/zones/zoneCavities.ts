/**
 * @file src/engine/zones/zoneCavities.ts
 * @description Cavidades cerradas en el corte por zonas. `decompose()` separa la cáscara de una cavidad interior (un
 * cuerpo de volumen negativo) del cuerpo que la encierra; el corte las vuelve a juntar para que el hueco siga en la
 * pieza que le corresponde, en vez de salir como pieza propia de volumen negativo o de quedar relleno. El cuerpo que
 * la encierra es el de volumen positivo más chico que contiene de verdad un punto de la cavidad (paridad de cruces de
 * un rayo con su superficie, en tres direcciones; la caja solo descarta candidatos): un vecino cuya caja también
 * contiene la cavidad no la encierra, y con cuerpos anidados (un cuerpo dentro de la cavidad de otro) el más chico que
 * la contiene es el que la rodea de cerca. La cáscara de la cavidad es una superficie aparte, así que su zona no
 * tiene fronteras: no se corta y queda con la pieza que lleva el hueco. La lógica de cavidades es la común de
 * `../cavityAssignment.ts` y `../meshCavities.ts` (la misma que usa Dividir); aquí queda solo la parte de zonas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { zoneAreas, type ZoneSolid } from './zoneSolid';

export { assignCavities } from '../cavityAssignment';
export { composeWithCavities } from '../meshCavities';

/**
 * Deja cada zona sin pieza (la de la cáscara de una cavidad) con la pieza que lleva su superficie. Una zona sin
 * superficie en ninguna pieza queda como estaba.
 */
export function adoptCavityZones(pieces: ReadonlyMap<number, Manifold>, owner: Int32Array, zs: Pick<ZoneSolid, 'baseId' | 'zoneCount' | 'colorCount'>): void {
  const orphans = [...owner.keys()].filter((z) => !pieces.has(owner[z]));
  if (orphans.length === 0) return;
  const areas = [...pieces].map(([zone, m]) => ({ zone, byZone: zoneAreas(m, zs).byZone }));
  for (const z of orphans) {
    const holder = areas.find((a) => a.byZone[z] > 0);
    if (holder) owner[z] = holder.zone;
  }
}
