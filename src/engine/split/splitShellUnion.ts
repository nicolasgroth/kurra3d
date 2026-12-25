/**
 * @file src/engine/split/splitShellUnion.ts
 * @description Une las cáscaras que se cruzan antes de dividir (`docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`).
 * Un modelo con dos o más cáscaras cerradas que se atraviesan (dos esferas metidas una en otra sin unir) deja, al
 * cortarlo, cuerpos que se solapan consigo mismos: Manifold cuenta dos veces lo solapado y la pieza informa más volumen
 * del que tiene. Aquí, en este orden:
 * 1. Cáscaras: `decompose()` y cada cuerpo con sus cavidades (`../meshCavities.ts`; una cavidad nunca es cáscara).
 * 2. Prefiltro barato por cajas: solo se miran los pares cuyas cajas comparten volumen. Sin pares, nada cambia y no hay
 *    aviso, aunque el modelo pase el tope.
 * 3. Tope (`SHELL_UNION_LIMITS`, inyectable): cáscaras y triángulos de las que se tocan por caja, y pares de cajas
 *    (cada uno costaría una intersección exacta). Sobre él no se comprueba ni se une (aviso «no se unió», sin comprobar).
 * 4. Se cruzan: la intersección exacta del par supera `SPLIT_OVERLAP_EPS_MM3` (equivale a que la unión tenga menos
 *    volumen que la suma). Sin cruces, nada cambia.
 * 5. Se une cada grupo de cáscaras que se cruzan (`Manifold.union`, que conserva `runOriginalID`: también la pintura
 *    por cara, ver `splitPaint.ts`) y se junta con las demás; si la unión falla o el volumen no cuadra, Dividir sigue
 *    con el modelo original y el aviso «no se unió».
 * Una cavidad se respeta: cada cáscara entra con sus huecos restados, como el volumen real. Una cáscara de volumen
 * negativo que no está dentro de ninguna otra no es una cavidad sino una parte al revés: no entra en las piezas y sale
 * el aviso `SPLIT_SHELLS_INVERTED` con cuántas (`invertedWarning`), para que el usuario repare la malla. Dos huecos que
 * se cruzan dentro de una misma parte dejan el volumen sin decidir (`../cavityAssignment.ts`): aviso `CAVITIES_CROSSED`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData } from '../../types/kura';
import { engineWarning, type EngineWarning } from '../engineErrors';
import { bodiesWithCavities } from '../meshCavities';
import { SHELL_UNION_LIMITS, type ShellUnionLimits } from '../operationLimits';
import { boxesOverlap, overlapVolume, SPLIT_OVERLAP_EPS_MM3 } from './splitOverlaps';
import { isPainted, paintedSolid, paintKey, splitPaintOf, type SplitPaint } from './splitPaint';

export type { ShellUnionLimits } from '../operationLimits';
export { isPainted };

/** Volumen bajo el que un cuerpo de `decompose` es ruido (como en `splitBodies.ts`). */
const MIN_BODY_MM3 = 1e-6;
/** Diferencia relativa admitida entre el volumen unido y la suma de sus partes (grupos unidos + cáscaras sueltas). */
const COMPOSE_TOLERANCE = 1e-6;

/** Por qué no se unió: tope (sin comprobar) o fallo de la unión. */
export type ShellUnionSkip = 'limit' | 'failed';

/** Resultado de `uniteCrossedShells`. */
export interface ShellUnionResult {
  /** Sólido a cortar: el mismo `source` si no cambió, o la unión o `source` sin sus partes al revés sueltas (el llamador lo libera). */
  solid: Manifold;
  /** Volumen del modelo original como lo mide Manifold (con lo que se cruza contado dos veces). */
  originalVolume: number;
  /** Volumen del sólido unido, solo si se unió (es el volumen real del modelo). */
  realVolume?: number;
  /** `SPLIT_SHELLS_UNITED` o `SPLIT_SHELLS_NOT_UNITED`; sin cáscaras que se crucen (o cajas separadas), ninguno. */
  warning?: EngineWarning;
  /** Registro de colores con que se armó el sólido (solo si el modelo está pintado; `splitSourceSolid`). */
  paint?: SplitPaint;
  /** `SPLIT_SHELLS_INVERTED`: cáscaras al revés sueltas (fuera de toda otra) que no entran en las piezas. */
  invertedWarning?: EngineWarning;
  /** `CAVITIES_CROSSED`: huecos que se cruzan dentro de una misma parte; el volumen del modelo es aproximado. */
  cavitiesWarning?: EngineWarning;
}

/** Unión de un grupo de cáscaras (por defecto `Manifold.union`; inyectable en pruebas para forzar el fallo). */
export type ShellUnionOp = (parts: Manifold[]) => Manifold;

export interface ShellUnionOptions {
  /** Tope de cáscaras, triángulos y pares para comprobar y unir (por defecto `SHELL_UNION_LIMITS`). */
  limits?: ShellUnionLimits;
  /** Solo pruebas: reemplaza `Manifold.union`. */
  union?: ShellUnionOp;
}

/**
 * Pares de índices cuyas cajas comparten volumen (barrido por X). Con más de `maxPairs` pares deja de buscar y
 * devuelve `null`: cada par costaría una intersección exacta.
 */
function boxPairs(bodies: readonly Manifold[], maxPairs: number): Array<[number, number]> | null {
  const boxes = bodies.map((b) => b.boundingBox());
  const order = bodies.map((_, i) => i).sort((p, q) => boxes[p].min[0] - boxes[q].min[0]);
  const pairs: Array<[number, number]> = [];
  for (let s = 0; s < order.length; s++) {
    const i = order[s];
    for (let r = s + 1; r < order.length && boxes[order[r]].min[0] < boxes[i].max[0]; r++) {
      const j = order[r];
      if (!boxesOverlap(bodies[i], bodies[j])) continue;
      if (pairs.length >= maxPairs) return null;
      pairs.push(i < j ? [i, j] : [j, i]);
    }
  }
  return pairs;
}

/** Grupos (índices) de cáscaras unidas por pares que se cruzan; solo los de dos o más. */
function crossingGroups(n: number, crossing: Array<[number, number]>): number[][] {
  const root = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const [i, j] of crossing) root[find(j)] = find(i);
  const groups = new Map<number, Set<number>>();
  for (const [i, j] of crossing) {
    for (const k of [i, j]) {
      const g = groups.get(find(k)) ?? new Set<number>();
      g.add(k);
      groups.set(find(k), g);
    }
  }
  return [...groups.values()].map((g) => [...g]);
}

/** Aviso de partes al revés sueltas, si hubo (`count` cáscaras). */
const invertedOf = (count: number): { invertedWarning?: EngineWarning } =>
  count > 0 ? { invertedWarning: engineWarning('SPLIT_SHELLS_INVERTED', { count }) } : {};

/** Aviso de huecos que se cruzan sin poder repartirlos (`count` huecos). */
const cavitiesOf = (count: number): { cavitiesWarning?: EngineWarning } =>
  count > 0 ? { cavitiesWarning: engineWarning('CAVITIES_CROSSED', { count }) } : {};

/** Aviso «no se unió»; con motivo `limit` el texto dice que no se pudo comprobar si había cruce. */
const notUnited = (count: number, reason: ShellUnionSkip): EngineWarning => engineWarning('SPLIT_SHELLS_NOT_UNITED', { count, reason });

/**
 * Une las cáscaras de `source` que se cruzan (ver cabecera). No consume `source`: si `solid` es otro sólido, el
 * llamador libera los dos.
 */
export function uniteCrossedShells(wasm: ManifoldToplevel, source: Manifold, opts: ShellUnionOptions = {}): ShellUnionResult {
  const originalVolume = source.volume();
  let inverted = 0;
  let undecided = 0;
  let bodies: Manifold[] = [];
  // Sin unir: el mismo sólido, salvo que traiga partes al revés sueltas; esas restarían volumen a lo que cruzan al
  // cortar, así que se corta lo demás (los cuerpos con sus cavidades), y ese es el volumen real.
  const same = (warning?: EngineWarning): ShellUnionResult => {
    const tail = { ...(warning ? { warning } : {}), ...invertedOf(inverted), ...cavitiesOf(undecided) };
    if (inverted === 0 || bodies.length === 0) return { solid: source, originalVolume, ...tail };
    const solid = wasm.Manifold.compose(bodies);
    return { solid, originalVolume, realVolume: solid.volume(), ...tail };
  };
  const comps = source.decompose();
  if (comps.length < 2) {
    for (const c of comps) c.delete();
    return same();
  }
  bodies = bodiesWithCavities(wasm, comps, MIN_BODY_MM3, {
    onLooseCavities: (n) => (inverted = n), onUndecidedCavities: (n) => (undecided = n),
  });
  try {
    if (bodies.length < 2) return same();
    // Tope antes de cualquier intersección: una unión de Manifold no se interrumpe a la mitad
    const limits = opts.limits ?? SHELL_UNION_LIMITS;
    const pairs = boxPairs(bodies, limits.maxPairs);
    if (pairs === null) return same(notUnited(bodies.length, 'limit'));
    if (pairs.length === 0) return same();
    const involved = new Set(pairs.flat());
    let triangles = 0;
    for (const i of involved) triangles += bodies[i].numTri();
    if (involved.size > limits.maxShells || triangles > limits.maxTriangles) return same(notUnited(involved.size, 'limit'));
    const crossing = pairs.filter(([i, j]) => overlapVolume(bodies[i], bodies[j]) > SPLIT_OVERLAP_EPS_MM3);
    if (crossing.length === 0) return same();
    const groups = crossingGroups(bodies.length, crossing);
    const count = groups.reduce((s, g) => s + g.length, 0);
    const united = unite(wasm, bodies, groups, opts.union ?? ((parts) => wasm.Manifold.union(parts)));
    if (!united) return same(notUnited(count, 'failed'));
    return {
      solid: united, originalVolume, realVolume: united.volume(), warning: engineWarning('SPLIT_SHELLS_UNITED', { count }),
      ...invertedOf(inverted), ...cavitiesOf(undecided),
    };
  } finally {
    for (const b of bodies) b.delete();
  }
}

/**
 * Une cada grupo y lo junta con las cáscaras sueltas; `null` si la unión lanza, deja un estado malo, o su volumen no
 * cuadra: la de un grupo no puede tener menos que su cáscara mayor ni más que la suma, y el sólido final es la suma de
 * los grupos unidos y las cáscaras sueltas.
 */
function unite(wasm: ManifoldToplevel, bodies: readonly Manifold[], groups: number[][], union: ShellUnionOp): Manifold | null {
  const grouped = new Set(groups.flat());
  const made: Manifold[] = [];
  try {
    let expected = 0;
    for (const g of groups) {
      const parts = g.map((i) => bodies[i]);
      const u = union(parts);
      made.push(u);
      const v = u.volume();
      const sum = parts.reduce((s, m) => s + m.volume(), 0);
      const biggest = Math.max(...parts.map((m) => m.volume()));
      const tol = COMPOSE_TOLERANCE * sum;
      if (u.status() !== 'NoError' || u.isEmpty() || v < biggest - tol || v > sum + tol) return null;
      expected += v;
    }
    const loose = bodies.filter((_, i) => !grouped.has(i));
    for (const b of loose) expected += b.volume();
    const out = wasm.Manifold.compose([...made, ...loose]);
    const v = out.volume();
    if (out.status() !== 'NoError' || !(v > 0) || Math.abs(v - expected) > COMPOSE_TOLERANCE * expected) {
      out.delete();
      return null;
    }
    return out;
  } catch {
    return null;
  } finally {
    for (const m of made) m.delete();
  }
}

/** Lo que la ejecución necesita de la unión cuando reutiliza el corte del plan (`splitCutCache.ts`). */
export interface ShellUnionInfo {
  realVolume?: number;
  warning?: EngineWarning;
  invertedWarning?: EngineWarning;
  cavitiesWarning?: EngineWarning;
  /** Registro de colores de las celdas guardadas: sus `runOriginalID` son los de este registro. */
  paint?: SplitPaint;
}

/** Lo que se guarda de la unión para la ejecución (sin el sólido): volumen real, avisos y pintura. */
export const unionInfoOf = (r: ShellUnionResult): ShellUnionInfo => ({
  realVolume: r.realVolume, warning: r.warning, invertedWarning: r.invertedWarning, cavitiesWarning: r.cavitiesWarning, paint: r.paint,
});

/**
 * Sólido que corta Dividir por cama y con cortes a mano: la malla de mundo `world` en Manifold, con las cáscaras que se
 * cruzan unidas (`uniteCrossedShells`). `paintSource` es la malla con la pintura (la del objeto, en el mismo orden de
 * triángulos que `world`): si está pintada, el sólido lleva un grupo por color y `paint` su registro. El llamador
 * libera `solid`.
 */
export function splitSourceSolid(
  wasm: ManifoldToplevel, world: MeshData, color: string, paintSource: MeshData, limits?: ShellUnionLimits, union?: ShellUnionOp,
): ShellUnionResult {
  const paint = splitPaintOf(wasm, paintSource, color);
  const source = paintedSolid(wasm, paint ? { ...world, faceColors: paintSource.faceColors } : world, color, paint);
  let r: ShellUnionResult;
  try {
    r = uniteCrossedShells(wasm, source, { limits, union });
  } catch (err) {
    source.delete();
    throw err;
  }
  if (r.solid !== source) source.delete();
  return paint ? { ...r, paint } : r;
}

/**
 * Parte de la huella del corte que no está en la geometría: tope de la unión y pintura (`paintKey`). Con otra, el mismo
 * modelo corta otro sólido o con otros colores.
 */
export function unionKey(paintSource: MeshData, color: string, limits?: ShellUnionLimits, union?: ShellUnionOp): string {
  const tope = limits ? `${limits.maxShells}/${limits.maxTriangles}/${limits.maxPairs}` : '';
  return `${tope}|${paintKey(paintSource, color)}|${union ? 'op' : ''}`;
}
