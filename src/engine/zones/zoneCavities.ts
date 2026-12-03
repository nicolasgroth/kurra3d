/**
 * @file src/engine/zones/zoneCavities.ts
 * @description Cavidades cerradas en el corte por zonas. `decompose()` separa la cáscara de una cavidad interior (un
 * cuerpo de volumen negativo) del cuerpo que la encierra; el corte las vuelve a juntar para que el hueco siga en la
 * pieza que le corresponde, en vez de salir como pieza propia de volumen negativo o de quedar relleno. El cuerpo que
 * la encierra es el de volumen positivo más chico que contiene de verdad un punto de la cavidad (paridad de cruces de
 * un rayo con su superficie, en tres direcciones; la caja solo descarta candidatos): un vecino cuya caja también
 * contiene la cavidad no la encierra, y con cuerpos anidados (un cuerpo dentro de la cavidad de otro) el más chico que
 * la contiene es el que la rodea de cerca. La cáscara de la cavidad es una superficie aparte, así que su zona no
 * tiene fronteras: no se corta y queda con la pieza que lleva el hueco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { zoneAreas, type ZoneSolid } from './zoneSolid';

type Box = { min: ArrayLike<number>; max: ArrayLike<number> };
const inside = (inner: Box, outer: Box) => [0, 1, 2].every((k) => outer.min[k] <= inner.min[k] && inner.max[k] <= outer.max[k]);

/** Direcciones de los rayos: oblicuas, para no rozar aristas ni caras alineadas con los ejes. */
const RAYS: ReadonlyArray<readonly [number, number, number]> = [[0.5377, 0.6213, 0.5702], [-0.6871, 0.2311, 0.6889], [0.3109, -0.7953, 0.5204]];

/** Cruces del rayo `p + t·d` (t > 0) con los triángulos de la malla (Möller–Trumbore). */
function crossings(P: ArrayLike<number>, stride: number, T: ArrayLike<number>, p: ArrayLike<number>, d: readonly number[]): number {
  let n = 0;
  for (let i = 0; i < T.length; i += 3) {
    const a = stride * T[i], b = stride * T[i + 1], c = stride * T[i + 2];
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
    const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-15) continue;
    const sx = p[0] - P[a], sy = p[1] - P[a + 1], sz = p[2] - P[a + 2];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) / det > 0) n++;
  }
  return n;
}

/** Si el punto `p` está dentro del sólido `body` (mayoría de tres rayos con un número impar de cruces). */
function contains(body: Manifold, p: ArrayLike<number>): boolean {
  const g = body.getMesh();
  const odd = RAYS.filter((d) => crossings(g.vertProperties, g.numProp, g.triVerts, p, d) % 2 === 1).length;
  return odd >= 2;
}

/**
 * Para cada cuerpo de `comps` (de `decompose()`), el índice del cuerpo que lo lleva: él mismo si su volumen no es
 * negativo, o el que encierra a la cavidad (ver cabecera). Una cavidad sin cuerpo que la encierre se lleva a sí misma.
 */
export function cavityHosts(comps: readonly Manifold[], volumes: readonly number[] = comps.map((c) => c.volume())): Int32Array {
  const host = Int32Array.from(comps, (_, i) => i);
  if (!volumes.some((v) => v < 0)) return host;
  const boxes = comps.map((c) => c.boundingBox());
  for (let h = 0; h < comps.length; h++) {
    if (!(volumes[h] < 0)) continue;
    const g = comps[h].getMesh();
    const point = Array.from(g.vertProperties.subarray(0, 3));
    let best = -1;
    for (let i = 0; i < comps.length; i++) {
      if (!(volumes[i] > 0) || !inside(boxes[h], boxes[i]) || (best >= 0 && volumes[i] >= volumes[best])) continue;
      if (contains(comps[i], point)) best = i;
    }
    if (best >= 0) host[h] = best;
  }
  return host;
}

/** La cavidad `hole` (volumen negativo) rellena: la misma cáscara con los triángulos al revés, con sus grupos de zona. */
function filled(wasm: ManifoldToplevel, hole: Manifold): Manifold {
  const g = hole.getMesh();
  const triVerts = Uint32Array.from(g.triVerts);
  for (let i = 0; i < triVerts.length; i += 3) [triVerts[i + 1], triVerts[i + 2]] = [triVerts[i + 2], triVerts[i + 1]];
  const mesh = new wasm.Mesh({ numProp: g.numProp, vertProperties: g.vertProperties, triVerts, runIndex: g.runIndex, runOriginalID: g.runOriginalID });
  return new wasm.Manifold(mesh);
}

/**
 * `Manifold.compose` que conserva las cavidades: `compose` descarta los cuerpos de volumen negativo, así que se juntan
 * los demás y se les resta cada cavidad rellena (está dentro de su cuerpo sin tocar su superficie: la resta no corta
 * nada y deja la cáscara tal cual). No libera `parts`.
 */
export function composeWithCavities(wasm: ManifoldToplevel, parts: readonly Manifold[]): Manifold {
  const holes = parts.filter((m) => m.volume() < 0);
  const solids = parts.filter((m) => !holes.includes(m));
  if (holes.length === 0 || solids.length === 0) return wasm.Manifold.compose([...parts]);
  const base = wasm.Manifold.compose(solids);
  const plugs = holes.map((h) => filled(wasm, h));
  const plug = plugs.length === 1 ? plugs[0] : wasm.Manifold.compose(plugs);
  try {
    return base.subtract(plug);
  } finally {
    for (const m of new Set([base, plug, ...plugs])) m.delete();
  }
}

/**
 * Deja cada zona sin pieza (la de la cáscara de una cavidad) con la pieza que lleva su superficie. Una zona sin
 * superficie en ninguna pieza queda como estaba.
 */
export function adoptCavityZones(pieces: ReadonlyMap<number, Manifold>, owner: Int32Array, zs: Pick<ZoneSolid, 'baseId' | 'zoneCount'>): void {
  const orphans = [...owner.keys()].filter((z) => !pieces.has(owner[z]));
  if (orphans.length === 0) return;
  const areas = [...pieces].map(([zone, m]) => ({ zone, byZone: zoneAreas(m, zs).byZone }));
  for (const z of orphans) {
    const holder = areas.find((a) => a.byZone[z] > 0);
    if (holder) owner[z] = holder.zone;
  }
}
