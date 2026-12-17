/**
 * @file src/engine/meshCavities.ts
 * @description Cavidades cerradas de un sólido separado en cuerpos. `Manifold.decompose()` entrega la cáscara de una
 * cavidad interior (un hueco cerrado, como el de un modelo ahuecado) como un cuerpo aparte de volumen negativo; quien
 * reparte cuerpos en piezas debe devolverla al cuerpo que la encierra, para que el hueco siga en esa pieza en vez de
 * salir como pieza propia o de quedar relleno. El cuerpo que la encierra es el de volumen positivo más chico que
 * contiene de verdad un punto de la cavidad (`shellNesting.ts`, compartido con la cuenta de cuerpos al importar).
 * Lo usan Dividir (`split/splitBodies.ts`) y el corte por zonas (`zones/zoneCavities.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { enclosingShells, pointInsideShell } from './shellNesting';

/**
 * Para cada cuerpo de `comps` (de `decompose()`), el índice del cuerpo que lo lleva: él mismo si su volumen no es
 * negativo, o el que encierra a la cavidad (ver cabecera y `shellNesting.ts`). Una cavidad sin cuerpo que la encierre
 * se lleva a sí misma.
 */
export function cavityHosts(comps: readonly Manifold[], volumes: readonly number[] = comps.map((c) => c.volume())): Int32Array {
  if (!volumes.some((v) => v < 0)) return Int32Array.from(comps, (_, i) => i);
  return enclosingShells({
    volumes,
    boxes: comps.map((c) => c.boundingBox()),
    pointOf: (h) => Array.from(comps[h].getMesh().vertProperties.subarray(0, 3)),
    contains: (i, p) => {
      const g = comps[i].getMesh();
      return pointInsideShell(g.vertProperties, g.numProp, g.triVerts, p);
    },
  });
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
 * nada y deja la cáscara tal cual). No libera `parts`. Cada temporal (composición de sólidos, tapones, composición de
 * tapones) se libera una sola vez, también si falla una construcción intermedia.
 */
export function composeWithCavities(wasm: ManifoldToplevel, parts: readonly Manifold[]): Manifold {
  const holes = parts.filter((m) => m.volume() < 0);
  const solids = parts.filter((m) => !holes.includes(m));
  if (holes.length === 0 || solids.length === 0) return wasm.Manifold.compose([...parts]);
  const temps: Manifold[] = [];
  const temp = (m: Manifold): Manifold => {
    temps.push(m);
    return m;
  };
  try {
    const base = temp(wasm.Manifold.compose(solids));
    const plugs = holes.map((h) => temp(filled(wasm, h)));
    const plug = plugs.length === 1 ? plugs[0] : temp(wasm.Manifold.compose(plugs));
    return base.subtract(plug);
  } finally {
    for (const m of temps) m.delete();
  }
}

/**
 * Los cuerpos de volumen positivo de `comps` (de `decompose()`), cada uno con las cavidades que encierra. Un cuerpo o
 * una cavidad de volumen absoluto bajo `minVolume` se descartan; una cavidad sin cuerpo que la encierre también, salvo
 * con `keepLooseCavities` (Separar cuerpos: un casco invertido suelto sigue siendo un cuerpo y no se pierde). Consume
 * `comps`: libera lo que no devuelve. Sin cavidades devuelve los mismos cuerpos, sin booleanos. `onLooseCavities` recibe
 * cuántas cavidades sueltas se descartaron (solo si hubo alguna; no cambia el resultado).
 */
export function bodiesWithCavities(
  wasm: ManifoldToplevel, comps: readonly Manifold[], minVolume: number,
  opts: { keepLooseCavities?: boolean; onLooseCavities?: (count: number) => void } = {},
): Manifold[] {
  const volumes = comps.map((c) => c.volume());
  const host = cavityHosts(comps, volumes);
  const groups = new Map<number, Manifold[]>();
  comps.forEach((c, i) => {
    const loose = opts.keepLooseCavities === true && volumes[i] < 0 && host[i] === i && volumes[i] <= -minVolume;
    if (volumes[i] >= minVolume || loose) groups.set(i, [c]);
  });
  let looseDropped = 0;
  comps.forEach((c, i) => {
    // Si el anfitrión se descartó por volumen bajo `minVolume`, no hay grupo y la cavidad se va con él (no cuenta
    // como suelta: no es una parte al revés, es el hueco de un cuerpo que tampoco entra).
    if (volumes[i] <= -minVolume && host[i] !== i) groups.get(host[i])?.push(c);
    else if (volumes[i] <= -minVolume && !groups.has(i)) looseDropped++;
  });
  if (looseDropped > 0) opts.onLooseCavities?.(looseDropped);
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
