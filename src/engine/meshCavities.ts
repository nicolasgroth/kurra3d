/**
 * @file src/engine/meshCavities.ts
 * @description Cavidades cerradas de un sólido separado en cuerpos. `Manifold.decompose()` entrega la cáscara de una
 * cavidad interior (un hueco cerrado, como el de un modelo ahuecado) como un cuerpo aparte de volumen negativo; quien
 * reparte cuerpos en piezas debe devolverla al cuerpo que la encierra, para que el hueco siga en esa pieza en vez de
 * salir como pieza propia o de quedar relleno. Qué cuerpo la encierra lo decide `cavityAssignment.ts`, también con
 * partes que se cruzan sin unir.
 * Lo usan Dividir (`split/splitBodies.ts`) y el corte por zonas (`zones/zoneCavities.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { assignCavities, filledCavity } from './cavityAssignment';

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
    const plugs = holes.map((h) => temp(filledCavity(wasm, h)));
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
 * cuántas cavidades sueltas se descartaron y `onUndecidedCavities`, cuántas se cruzan sin una parte propia que las
 * lleve (`assignCavities`: el volumen es aproximado); los dos solo si hubo alguna, y no cambian el resultado.
 */
export function bodiesWithCavities(
  wasm: ManifoldToplevel, comps: readonly Manifold[], minVolume: number,
  opts: { keepLooseCavities?: boolean; onLooseCavities?: (count: number) => void; onUndecidedCavities?: (count: number) => void } = {},
): Manifold[] {
  const out: Manifold[] = [];
  try {
    const volumes = comps.map((c) => c.volume());
    const { host, undecided } = assignCavities(wasm, comps, volumes);
    if (undecided > 0) opts.onUndecidedCavities?.(undecided);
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
