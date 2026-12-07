/**
 * @file src/engine/meshCavities.ts
 * @description Cavidades cerradas de un sólido separado en cuerpos. `Manifold.decompose()` entrega la cáscara de una
 * cavidad interior (un hueco cerrado, como el de un modelo ahuecado) como un cuerpo aparte de volumen negativo; quien
 * reparte cuerpos en piezas debe devolverla al cuerpo que la encierra, para que el hueco siga en esa pieza en vez de
 * salir como pieza propia o de quedar relleno. El cuerpo que la encierra es el de volumen positivo más chico que
 * contiene de verdad un punto de la cavidad (paridad de cruces de un rayo con su superficie, en tres direcciones; la
 * caja solo descarta candidatos): un vecino cuya caja también contiene la cavidad no la encierra, y con cuerpos
 * anidados (un cuerpo dentro de la cavidad de otro) el más chico que la contiene es el que la rodea de cerca.
 * Lo usan Dividir (`split/splitBodies.ts`) y el corte por zonas (`zones/zoneCavities.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';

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

/** La cavidad `hole` (volumen negativo) rellena: la misma cáscara con los triángulos al revés, con sus grupos. */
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
 * Los cuerpos de volumen positivo de `comps` (de `decompose()`), cada uno con las cavidades que encierra. Un cuerpo o
 * una cavidad de volumen absoluto bajo `minVolume`, y una cavidad sin cuerpo que la encierre, se descartan. Consume
 * `comps`: libera lo que no devuelve. Sin cavidades devuelve los mismos cuerpos, sin booleanos.
 */
export function bodiesWithCavities(wasm: ManifoldToplevel, comps: readonly Manifold[], minVolume: number): Manifold[] {
  const volumes = comps.map((c) => c.volume());
  const host = cavityHosts(comps, volumes);
  const groups = new Map<number, Manifold[]>();
  comps.forEach((c, i) => {
    if (volumes[i] >= minVolume) groups.set(i, [c]);
  });
  comps.forEach((c, i) => {
    if (volumes[i] <= -minVolume && host[i] !== i) groups.get(host[i])?.push(c);
  });
  const out: Manifold[] = [];
  try {
    for (const list of groups.values()) out.push(list.length === 1 ? list[0] : composeWithCavities(wasm, list));
  } catch (err) {
    for (const m of out) if (!comps.includes(m)) m.delete();
    out.length = 0;
    throw err;
  } finally {
    const kept = new Set(out);
    for (const c of comps) if (!kept.has(c)) c.delete();
  }
  return out;
}

/** Cuántos cuerpos de volumen no negativo tiene un sólido (sus cavidades no cuentan). */
export function solidBodyCount(m: Manifold): number {
  const parts = m.decompose();
  let n = 0;
  for (const p of parts) {
    if (!(p.volume() < 0)) n++;
    p.delete();
  }
  return n;
}
