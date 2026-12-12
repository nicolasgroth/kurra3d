/**
 * @file src/engine/split/splitShellUnion.ts
 * @description Une las cáscaras que se cruzan antes de dividir (`docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`).
 * Un modelo con dos o más cáscaras cerradas que se atraviesan (dos esferas metidas una en otra sin unir) deja, al
 * cortarlo, cuerpos que se solapan consigo mismos: Manifold cuenta dos veces lo solapado y la pieza informa más volumen
 * del que tiene. Aquí, en este orden:
 * 1. Cáscaras: `decompose()` y cada cuerpo con sus cavidades (`../meshCavities.ts`; una cavidad nunca es cáscara).
 * 2. Prefiltro barato por cajas: solo se miran los pares cuyas cajas comparten volumen. Sin pares, nada cambia y no hay
 *    aviso, aunque el modelo pase el tope.
 * 3. Tope (`SHELL_UNION_LIMITS`, inyectable): sobre él no se comprueba ni se une (aviso «no se unió», sin comprobar).
 * 4. Se cruzan: la intersección exacta del par supera `SPLIT_OVERLAP_EPS_MM3` (equivale a que la unión tenga menos
 *    volumen que la suma). Sin cruces, nada cambia.
 * 5. Con pintura por cara no se une (Dividir no conserva la pintura en la unión): aviso «no se unió».
 * 6. Se une cada grupo de cáscaras que se cruzan (`Manifold.union`, que conserva `runOriginalID`) y se junta con las
 *    demás; si la unión falla o el volumen no cuadra, Dividir sigue con el modelo original y el aviso «no se unió».
 * Una cavidad se respeta: cada cáscara entra con sus huecos restados, como el volumen real.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData } from '../../types/kura';
import { engineWarning, type EngineWarning } from '../engineErrors';
import { meshDataToManifold } from '../manifoldKernel';
import { bodiesWithCavities } from '../meshCavities';
import { SHELL_UNION_LIMITS, type ShellUnionLimits } from '../operationLimits';
import { boxesOverlap, overlapVolume, SPLIT_OVERLAP_EPS_MM3 } from './splitOverlaps';

export type { ShellUnionLimits } from '../operationLimits';

/** Volumen bajo el que un cuerpo de `decompose` es ruido (como en `splitBodies.ts`). */
const MIN_BODY_MM3 = 1e-6;
/** Diferencia relativa admitida entre el volumen unido y la suma de sus partes (grupos unidos + cáscaras sueltas). */
const COMPOSE_TOLERANCE = 1e-6;

/** Por qué no se unió: tope (sin comprobar), pintura por cara o fallo de la unión. */
export type ShellUnionSkip = 'limit' | 'paint' | 'failed';

/** Resultado de `uniteCrossedShells`. */
export interface ShellUnionResult {
  /** Sólido a cortar: el mismo `source` si no cambió, o la unión (el llamador lo libera). */
  solid: Manifold;
  /** Volumen del modelo original como lo mide Manifold (con lo que se cruza contado dos veces). */
  originalVolume: number;
  /** Volumen del sólido unido, solo si se unió (es el volumen real del modelo). */
  realVolume?: number;
  /** `SPLIT_SHELLS_UNITED` o `SPLIT_SHELLS_NOT_UNITED`; sin cáscaras que se crucen (o cajas separadas), ninguno. */
  warning?: EngineWarning;
}

export interface ShellUnionOptions {
  /** Tope de cáscaras y triángulos para comprobar y unir (por defecto `SHELL_UNION_LIMITS`). */
  limits?: ShellUnionLimits;
  /** El modelo tiene pintura por cara: si hay cruces, no se une (aviso). */
  painted?: boolean;
}

/** Pares de índices cuyas cajas comparten volumen (barrido por X). */
function boxPairs(bodies: readonly Manifold[]): Array<[number, number]> {
  const boxes = bodies.map((b) => b.boundingBox());
  const order = bodies.map((_, i) => i).sort((p, q) => boxes[p].min[0] - boxes[q].min[0]);
  const pairs: Array<[number, number]> = [];
  for (let s = 0; s < order.length; s++) {
    const i = order[s];
    for (let r = s + 1; r < order.length && boxes[order[r]].min[0] < boxes[i].max[0]; r++) {
      const j = order[r];
      if (boxesOverlap(bodies[i], bodies[j])) pairs.push(i < j ? [i, j] : [j, i]);
    }
  }
  return pairs;
}

/** Grupos (índices) de cáscaras unidas por pares que se cruzan; solo los de dos o más. */
function crossingGroups(n: number, crossing: Array<[number, number]>): number[][] {
  const root = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const [i, j] of crossing) root[find(j)] = find(i);
  const groups = new Map<number, number[]>();
  for (const [i, j] of crossing) {
    for (const k of [i, j]) {
      const g = groups.get(find(k)) ?? [];
      if (!g.includes(k)) g.push(k);
      groups.set(find(k), g);
    }
  }
  return [...groups.values()];
}

/** Aviso «no se unió»; con motivo `limit` el texto dice que no se pudo comprobar si había cruce. */
const notUnited = (count: number, reason: ShellUnionSkip): EngineWarning => engineWarning('SPLIT_SHELLS_NOT_UNITED', { count, reason });

/**
 * Une las cáscaras de `source` que se cruzan (ver cabecera). No consume `source`: si `solid` es otro sólido, el
 * llamador libera los dos.
 */
export function uniteCrossedShells(wasm: ManifoldToplevel, source: Manifold, opts: ShellUnionOptions = {}): ShellUnionResult {
  const originalVolume = source.volume();
  const same = (warning?: EngineWarning): ShellUnionResult => ({ solid: source, originalVolume, ...(warning ? { warning } : {}) });
  const comps = source.decompose();
  if (comps.length < 2) {
    for (const c of comps) c.delete();
    return same();
  }
  const bodies = bodiesWithCavities(wasm, comps, MIN_BODY_MM3);
  try {
    if (bodies.length < 2) return same();
    const pairs = boxPairs(bodies);
    if (pairs.length === 0) return same();
    // Tope antes de cualquier intersección: una unión de Manifold no se interrumpe a la mitad
    const limits = opts.limits ?? SHELL_UNION_LIMITS;
    const involved = new Set(pairs.flat());
    let triangles = 0;
    for (const i of involved) triangles += bodies[i].numTri();
    if (involved.size > limits.maxShells || triangles > limits.maxTriangles) return same(notUnited(involved.size, 'limit'));
    const crossing = pairs.filter(([i, j]) => overlapVolume(bodies[i], bodies[j]) > SPLIT_OVERLAP_EPS_MM3);
    if (crossing.length === 0) return same();
    const groups = crossingGroups(bodies.length, crossing);
    const count = groups.reduce((s, g) => s + g.length, 0);
    if (opts.painted) return same(notUnited(count, 'paint'));
    const united = unite(wasm, bodies, groups);
    if (!united) return same(notUnited(count, 'failed'));
    return { solid: united, originalVolume, realVolume: united.volume(), warning: engineWarning('SPLIT_SHELLS_UNITED', { count }) };
  } finally {
    for (const b of bodies) b.delete();
  }
}

/** Une cada grupo y lo junta con las cáscaras sueltas; `null` si la unión falla o el volumen no cuadra. */
function unite(wasm: ManifoldToplevel, bodies: readonly Manifold[], groups: number[][]): Manifold | null {
  const grouped = new Set(groups.flat());
  const made: Manifold[] = [];
  try {
    let expected = 0;
    for (const g of groups) {
      const u = wasm.Manifold.union(g.map((i) => bodies[i]));
      made.push(u);
      if (u.status() !== 'NoError' || u.isEmpty()) return null;
      expected += u.volume();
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
}

/** El modelo tiene pintura: algún color por cara distinto del color base (sin `color`, distinto del de la primera cara). */
export function isPainted(mesh: MeshData, color: string | undefined): boolean {
  const fc = mesh.faceColors;
  if (!fc?.length) return false;
  const base = (color ?? fc[0] ?? '').toLowerCase();
  return fc.some((c) => (c ?? base).toLowerCase() !== base);
}

/**
 * Sólido que corta Dividir por cama y con cortes a mano: la malla de mundo `world` en Manifold, con las cáscaras que se
 * cruzan unidas (`uniteCrossedShells`). `paintSource` es la malla con la pintura (la del objeto). El llamador libera
 * `solid`.
 */
export function splitSourceSolid(
  wasm: ManifoldToplevel, world: MeshData, color: string | undefined, paintSource: MeshData, limits?: ShellUnionLimits,
): ShellUnionResult {
  const source = meshDataToManifold(wasm, world, undefined, color);
  let r: ShellUnionResult;
  try {
    r = uniteCrossedShells(wasm, source, { limits, painted: isPainted(paintSource, color) });
  } catch (err) {
    source.delete();
    throw err;
  }
  if (r.solid !== source) source.delete();
  return r;
}

/** Parte de la huella del corte que decide la unión (tope y pintura): con otra, el mismo modelo corta otro sólido. */
export function unionKey(paintSource: MeshData, color: string | undefined, limits?: ShellUnionLimits): string {
  return `${limits ? `${limits.maxShells}/${limits.maxTriangles}` : ''}|${isPainted(paintSource, color) ? 1 : 0}`;
}
