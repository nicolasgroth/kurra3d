/**
 * @file src/engine/zones/zoneCutExecute.ts
 * @description Corte local por zonas con Manifold (diseño, sección 5, pasos 1 a 3). El sólido del objeto lleva un grupo
 * por zona (`zoneSolid.ts`); cada árbol del grafo de zonas es un cuerpo (los cuerpos sueltos no se cortan: una zona sin
 * vecinas sale entera como pieza). En el orden del plan (de hojas a núcleo), cada frontera: `splitByPlane` del cuerpo,
 * `decompose` del lado de la hoja, y la pieza es el cuerpo con más superficie de la zona más los del mismo lado que son
 * mayoritariamente suyos y no son fragmentos. El resto es la otra mitad unida a los cuerpos no elegidos del lado de la
 * hoja (tocan esa mitad en las tapas del mismo `splitByPlane`, que coinciden exactamente), o la otra mitad tal cual si
 * todo el lado es pieza; si esa unión no funde las tapas (el plano pasa justo por vértices de la malla), el corte se
 * repite una vez con el plano corrido 1e-3 mm hacia la pieza (`zoneCutFuse.ts`). Calcularlo restando al cuerpo un
 * cortador (una caja recortada al plano) dejaba pliegues de ~1e-3 mm junto al plano que, al exportar en float32 y
 * releer, salían como cuerpos de volumen nulo (Saitama). Una
 * cavidad cerrada va con el cuerpo que la encierra (`zoneCavities.ts`): el hueco sigue en su pieza y la zona de su
 * cáscara queda con esa pieza. Los cuerpos de volumen absoluto bajo el umbral de descarte de Dividir
 * (`SPLIT_DISCARD_FRAGMENT_MM3`, `SPLIT_DISCARD_FRAGMENT_REL`) son astillas: se descartan y se informan. Una pieza bajo
 * `minFragmentMm3` no se separa (si el plan ya la estima bajo el umbral, ni se corta): su zona queda con la vecina
 * (`ZONES_PIECE_MERGED`). Cada corte comprueba el estado de Manifold y que los volúmenes cuadren en 1e-6 relativo, y al
 * final la suma de piezas y astillas contra el original: si algo falla, `ZONES_CUT_FAILED` y no se devuelve nada (quien
 * llama no toca la escena). El cortador se puede inyectar (pruebas).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../../types/kura';
import { EngineError, engineWarning, isEngineError, type EngineWarning } from '../engineErrors';
import { SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL } from '../split/splitBodies';
import type { Plane } from './zoneLinalg';
import { adoptCavityZones, assignCavities, composeWithCavities } from './zoneCavities';
import { nudgedPlane, unfusedAtPlane } from './zoneCutFuse';
import { buildZoneSolid, zoneAreas, type ZoneSolid } from './zoneSolid';
import { uniteZoneShells } from './zoneShellUnion';
import type { ShellUnionLimits } from '../operationLimits';
import type { ShellUnionOp } from '../split/splitShellUnion';
import type { SplitPaint } from '../split/splitPaint';
import type { ZoneBoundary, ZoneInfo } from './zoneTypes';

/** Volumen relativo con el que deben cuadrar los cortes (diseño, sección 5). */
export const ZONE_CUT_VOLUME_TOLERANCE = 1e-6;
/**
 * Fracción del umbral de fragmentos bajo la cual el volumen estimado por el plan (`pieceVolumeMm3`, que no se queda
 * corto salvo por los triángulos que cruzan el plano) basta para dejar la zona con su vecina sin cortarla.
 */
export const ZONE_MERGE_ESTIMATE = 0.8;

/** Corta `body` con el plano `normal · x = offset`: `[sobre, bajo]` (como `Manifold.splitByPlane`). */
export type ZoneCutter = (body: Manifold, normal: Vec3, offset: number) => [Manifold, Manifold];
export const splitByZonePlane: ZoneCutter = (body, normal, offset) => body.splitByPlane(normal, offset) as [Manifold, Manifold];

export interface ZoneCutInput {
  /** Malla del objeto en mundo (ejes internos). */
  mesh: MeshData;
  /** Zona (índice en `zones`) de cada triángulo de `mesh`. */
  labels: Int32Array;
  zones: readonly ZoneInfo[];
  boundaries: readonly ZoneBoundary[];
  /**
   * Color del objeto: con caras de otro color (pintura, `isPainted`) las piezas conservan la pintura de sus caras y lo
   * nuevo sale de este color. Sin él no se sigue la pintura.
   */
  color?: string;
}

export interface ZoneCutOptions {
  minFragmentMm3: number;
  /** Tope de la unión de cáscaras que se cruzan antes de cortar (`zoneShellUnion.ts`; por defecto el de Dividir). */
  shellUnionLimits?: ShellUnionLimits;
  /** Solo pruebas: reemplaza la unión de Manifold de esas cáscaras. */
  shellUnionOp?: ShellUnionOp;
  cutter?: ZoneCutter;
  onProgress?: (done: number, total: number) => void;
}

/**
 * Un corte hecho: la frontera `boundary` separó la zona `piece` (del lado `side` de `plane`) de `other`. `plane` es el
 * del corte (el de la frontera, o corrido 1e-3 mm si hubo que repetirlo).
 */
export interface ZoneCutRecord {
  boundary: number;
  piece: number;
  other: number;
  plane: Plane;
  side: 1 | -1;
}

export interface ZoneCutOutcome {
  /** Sólido de cada zona que quedó como pieza (las fundidas con una vecina no están). El llamador libera. */
  pieces: Map<number, Manifold>;
  /** Zona cuya pieza se llevó cada zona (la misma, o la vecina si se fundió). */
  owner: Int32Array;
  cuts: ZoneCutRecord[];
  sourceVolume: number;
  /** Volumen del sólido unido, solo si las cáscaras que se cruzan se unieron antes de cortar (es el real). */
  solidVolume?: number;
  discarded: { count: number; volume: number };
  /**
   * Grupos de zona de los sólidos (`runOriginalID`): la zona k y el color c son `baseId + k·colorCount + c`; lo demás
   * son tapas de corte.
   */
  groups: { baseId: number; zoneCount: number; colorCount: number };
  /** Registro de colores de los grupos, si el modelo está pintado. */
  paint?: SplitPaint;
}

const failed = (b: ZoneBoundary, reason: string) => new EngineError('ZONES_CUT_FAILED', { zones: b.zones.join('–'), reason });

/** Lado del plano (±1) donde está la zona: signo del centroide de área de sus triángulos (como la simulación). */
function zoneSide(mesh: MeshData, labels: Int32Array, zone: number, plane: Plane): 1 | -1 {
  const { positions: P, indices: I } = mesh;
  const [nx, ny, nz] = plane.normal;
  let acc = 0;
  for (let t = 0; t < labels.length; t++) {
    if (labels[t] !== zone) continue;
    const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const s = (nx * (P[a] + P[b] + P[c]) + ny * (P[a + 1] + P[b + 1] + P[c + 1]) + nz * (P[a + 2] + P[b + 2] + P[c + 2])) / 3 - plane.offset;
    acc += area * s;
  }
  return acc >= 0 ? 1 : -1;
}

const close = (a: number, b: number, ref: number) => Math.abs(a - b) <= ZONE_CUT_VOLUME_TOLERANCE * Math.max(ref, 1e-9);

/** Árbol del grafo de zonas al que pertenece cada zona (unión de las fronteras). */
function treeOf(zoneCount: number, boundaries: readonly ZoneBoundary[], index: Map<string, number>): Int32Array {
  const parent = Int32Array.from({ length: zoneCount }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  for (const b of boundaries) parent[find(index.get(b.zones[0])!)] = find(index.get(b.zones[1])!);
  return Int32Array.from({ length: zoneCount }, (_, i) => find(i));
}

/**
 * Cuerpo de cada árbol: un solo cuerpo si hay un solo árbol; si no, los cuerpos sueltos por su zona mayoritaria. Se
 * queda con `zs.solid` (lo devuelve o lo libera), también si falla.
 */
function bodiesByTree(wasm: ManifoldToplevel, zs: ZoneSolid, tree: Int32Array): Map<number, Manifold> {
  const roots = new Set(tree);
  if (roots.size === 1) return new Map([[tree[0], zs.solid]]);
  let comps: Manifold[];
  try {
    comps = zs.solid.decompose();
  } finally {
    zs.solid.delete();
  }
  const out = new Map<number, Manifold>();
  try {
    // Una cavidad va con el cuerpo que la encierra; la zona mayoritaria es la de ese cuerpo, sin la cáscara del hueco.
    const { host } = assignCavities(wasm, comps);
    const rootOf = new Int32Array(comps.length);
    comps.forEach((c, i) => {
      if (host[i] !== i) return;
      const { byZone } = zoneAreas(c, zs);
      let best = 0;
      for (let k = 1; k < byZone.length; k++) if (byZone[k] > byZone[best]) best = k;
      rootOf[i] = tree[best];
    });
    const groups = new Map<number, Manifold[]>();
    comps.forEach((c, i) => {
      const root = rootOf[host[i]];
      const list = groups.get(root) ?? [];
      list.push(c);
      groups.set(root, list);
    });
    for (const [root, list] of [...groups].sort((p, q) => p[0] - q[0])) {
      out.set(root, list.length === 1 ? list[0] : composeWithCavities(wasm, list));
    }
    const kept = new Set(out.values());
    for (const c of comps) if (!kept.has(c)) c.delete();
    return out;
  } catch (err) {
    for (const m of new Set([...comps, ...out.values()])) m.delete();
    throw err;
  }
}

/**
 * Quita del sólido los cuerpos de volumen absoluto bajo `below` mm³ (astillas; una cavidad mayor, de volumen negativo,
 * se queda). Devuelve el sólido limpio (puede ser el mismo).
 */
function dropSlivers(wasm: ManifoldToplevel, m: Manifold, below: number, discarded: { count: number; volume: number }): Manifold {
  const comps = m.decompose();
  let out = m;
  try {
    const volumes = comps.map((c) => c.volume());
    const tiny = volumes.filter((v) => Math.abs(v) < below);
    if (tiny.length === 0 || tiny.length === comps.length) return m;
    const kept = comps.filter((_, i) => !(Math.abs(volumes[i]) < below));
    out = kept.length === 1 ? kept[0] : composeWithCavities(wasm, kept);
    discarded.count += tiny.length;
    for (const v of tiny) discarded.volume += v;
    m.delete();
    return out;
  } finally {
    // Los cuerpos que no son el resultado; si algo falló, `m` sigue siendo de quien llama.
    for (const c of comps) if (c !== out) c.delete();
  }
}

/**
 * Corta el objeto por las fronteras del plan, en su orden (ver cabecera). Toda excepción que no sea un error tipado
 * del motor (de Manifold o del cortador) llega como `ZONES_CUT_FAILED` con motivo `unexpected`.
 */
export function cutZones(wasm: ManifoldToplevel, input: ZoneCutInput, options: ZoneCutOptions, warnings: EngineWarning[]): ZoneCutOutcome {
  try {
    return cutAll(wasm, input, options, warnings);
  } catch (err) {
    if (isEngineError(err)) throw err;
    throw new EngineError('ZONES_CUT_FAILED', { zones: '*', reason: 'unexpected', detail: err instanceof Error ? err.message : String(err) });
  }
}

function cutAll(wasm: ManifoldToplevel, input: ZoneCutInput, options: ZoneCutOptions, warnings: EngineWarning[]): ZoneCutOutcome {
  const { zones, boundaries, labels, mesh, color } = input;
  const cutter = options.cutter ?? splitByZonePlane;
  const index = new Map(zones.map((z, i) => [z.id, i]));
  // Las cáscaras que se cruzan se unen antes de cortar; dos árboles en un mismo cuerpo pasan a ser uno
  const united = uniteZoneShells(wasm, buildZoneSolid(wasm, mesh, labels, zones.length, color), treeOf(zones.length, boundaries, index), {
    limits: options.shellUnionLimits, union: options.shellUnionOp,
  });
  const { zs, tree } = united;
  if (united.warning) warnings.push(united.warning);
  if (united.cavitiesWarning) warnings.push(united.cavitiesWarning);
  const sourceVolume = united.originalVolume;
  const realVolume = united.realVolume ?? sourceVolume;
  const discardBelow = Math.max(SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL * realVolume);
  // Desde aquí `zs.solid` es de `bodiesByTree`: lo devuelve como cuerpo o lo libera, también si falla.
  const bodies = bodiesByTree(wasm, zs, tree);
  const owner = Int32Array.from({ length: zones.length }, (_, i) => i);
  const pieces = new Map<number, Manifold>();
  const cuts: ZoneCutRecord[] = [];
  const discarded = { count: 0, volume: 0 };
  const steps = boundaries.map((b, i) => ({ b, i })).filter((s) => s.b.cutStep !== null).sort((p, q) => p.b.cutStep! - q.b.cutStep!);
  try {
    steps.forEach(({ b, i }, done) => {
      const piece = index.get(b.piece)!;
      const other = index.get(b.zones[0] === b.piece ? b.zones[1] : b.zones[0])!;
      const body = bodies.get(tree[piece])!;
      const side = zoneSide(mesh, labels, piece, b.plane);
      // Una pieza que el plan estima claramente bajo el umbral ni se corta (cortar el cuerpo entero cuesta segundos).
      const hopeless = b.pieceVolumeMm3 < ZONE_MERGE_ESTIMATE * options.minFragmentMm3;
      const made = hopeless ? null : cutOne(wasm, body, b, { piece, owner, side, cutter, minFragment: options.minFragmentMm3, discardBelow, zs, discarded });
      if (made) {
        pieces.set(piece, made.piece);
        bodies.set(tree[piece], made.rest);
        body.delete();
        cuts.push({ boundary: i, piece, other, plane: made.plane, side });
      } else {
        for (let z = 0; z < owner.length; z++) if (owner[z] === piece) owner[z] = other;
        warnings.push(engineWarning('ZONES_PIECE_MERGED', { zone: b.piece, into: zones[other].id, minFragmentMm3: options.minFragmentMm3 }));
      }
      options.onProgress?.(done + 1, steps.length);
    });
    // Lo que queda de cada árbol es la pieza de la zona que nunca se separó (su raíz en el orden de corte).
    for (const [root, body] of bodies) {
      const zone = zones.findIndex((_, z) => tree[z] === root && owner[z] === z && !pieces.has(z));
      if (zone < 0) throw new EngineError('ZONES_CUT_FAILED', { zones: zones[root].id, reason: 'empty' });
      pieces.set(zone, body);
      bodies.delete(root);
    }
    // Astillas de volumen nulo que traiga el modelo o deje un corte: fuera de toda pieza (informadas).
    for (const [zone, m] of pieces) pieces.set(zone, dropSlivers(wasm, m, discardBelow, discarded));
    adoptCavityZones(pieces, owner, zs);
    let total = discarded.volume;
    for (const m of pieces.values()) total += m.volume();
    if (!close(total, realVolume, realVolume)) {
      throw new EngineError('ZONES_CUT_FAILED', { zones: '*', reason: 'total' });
    }
    if (discarded.count > 0) {
      warnings.push(engineWarning('SPLIT_FRAGMENTS_DISCARDED', { count: discarded.count, volume: Math.round(discarded.volume * 100) / 100 }));
    }
    const solid = united.realVolume !== undefined ? { solidVolume: united.realVolume } : {};
    return { pieces, owner, cuts, sourceVolume, ...solid, discarded,
      groups: { baseId: zs.baseId, zoneCount: zs.zoneCount, colorCount: zs.colorCount }, ...(zs.paint ? { paint: zs.paint } : {}) };
  } catch (err) {
    for (const m of [...pieces.values(), ...bodies.values()]) m.delete();
    throw err;
  }
}

interface CutContext {
  piece: number;
  owner: Int32Array;
  side: 1 | -1;
  cutter: ZoneCutter;
  minFragment: number;
  discardBelow: number;
  zs: ZoneSolid;
  discarded: { count: number; volume: number };
}

interface CutMade {
  piece: Manifold;
  rest: Manifold;
  /** Plano con el que se cortó: el de la frontera, o corrido si sus tapas no se fundieron (`zoneCutFuse.ts`). */
  plane: Plane;
}

/** El resto no quedó fundido: hay que repetir el corte con el plano corrido. */
const UNFUSED = 'unfused';

/**
 * Un corte: la pieza de la zona `ctx.piece` y el resto del cuerpo, o `null` si la pieza queda bajo el umbral de
 * fragmentos (no se separa). Si `add` no funde las tapas del resto (el plano pasa justo por vértices de la malla), se
 * repite una vez con el plano corrido hacia la pieza (`zoneCutFuse.ts`); si tampoco, `ZONES_CUT_FAILED`. No libera `body`.
 */
function cutOne(wasm: ManifoldToplevel, body: Manifold, b: ZoneBoundary, ctx: CutContext): CutMade | null {
  const made = cutAt(wasm, body, b, b.plane, ctx);
  if (made !== UNFUSED) return made;
  const again = cutAt(wasm, body, b, nudgedPlane(b.plane, ctx.side), ctx);
  if (again === UNFUSED) throw failed(b, 'status');
  return again;
}

/** `cutOne` con el plano `plane`; `UNFUSED` si el resto quedó con tapas sin fundir (sin efectos: no descarta nada). */
function cutAt(wasm: ManifoldToplevel, body: Manifold, b: ZoneBoundary, plane: Plane, ctx: CutContext): CutMade | null | typeof UNFUSED {
  const bodyVolume = body.volume();
  const [above, below] = ctx.cutter(body, plane.normal, plane.offset);
  const half = ctx.side > 0 ? above : below;
  const opposite = ctx.side > 0 ? below : above;
  const temps: Manifold[] = [above, below];
  try {
    if (above.status() !== 'NoError' || below.status() !== 'NoError') throw failed(b, 'status');
    if (!close(above.volume() + below.volume(), bodyVolume, bodyVolume)) throw failed(b, 'volume');
    const comps = half.decompose();
    temps.push(...comps);
    // Cada cuerpo con sus cavidades (`zoneCavities.ts`); la superficie que cuenta es la del cuerpo, sin la del hueco.
    const { host } = assignCavities(wasm, comps);
    const info = comps.flatMap((c, i) => {
      if (host[i] !== i) return [];
      const { byZone, total } = zoneAreas(c, ctx.zs);
      let own = 0;
      for (let z = 0; z < byZone.length; z++) if (ctx.owner[z] === ctx.piece) own += byZone[z];
      const holes = comps.filter((_, h) => h !== i && host[h] === i);
      const m = holes.length === 0 ? c : composeWithCavities(wasm, [c, ...holes]);
      if (m !== c) temps.push(m);
      return [{ m, own, area: total, volume: m.volume() }];
    });
    const top = info.reduce<(typeof info)[number] | null>((best, c) => (!best || c.own > best.own ? c : best), null);
    if (!top || !(top.own > 0)) throw failed(b, 'empty');
    const chosen = info.filter((c) => c === top || (c.own > 0.5 * c.area && c.volume >= Math.max(ctx.minFragment, ctx.discardBelow)));
    const piece = chosen.length === 1 ? chosen[0].m.translate([0, 0, 0]) : wasm.Manifold.compose(chosen.map((c) => c.m));
    temps.push(piece);
    const pieceVolume = piece.volume();
    if (pieceVolume < ctx.minFragment) return null;
    let rest: Manifold;
    if (chosen.length === info.length) {
      rest = opposite.translate([0, 0, 0]);
      temps.push(rest);
    } else {
      // La otra mitad más los cuerpos no elegidos de este lado (ver cabecera: sin resta, sin pliegues).
      const others = info.filter((c) => !chosen.includes(c)).map((c) => c.m);
      const loose = others.length === 1 ? others[0] : wasm.Manifold.compose(others);
      if (others.length > 1) temps.push(loose);
      rest = opposite.add(loose);
      temps.push(rest);
      if (rest.status() !== 'NoError') throw failed(b, 'status');
      if (!close(pieceVolume + rest.volume(), bodyVolume, bodyVolume)) throw failed(b, 'volume');
    }
    // `dropSlivers` devuelve `rest` o lo libera; si falla, `rest` sigue en `temps` y se libera abajo.
    const slivers = { count: 0, volume: 0 };
    const clean = dropSlivers(wasm, rest, ctx.discardBelow, slivers);
    temps.splice(temps.indexOf(rest), 1);
    // Tapas que `add` no fundió (ver `zoneCutFuse.ts`): quien llama repite el corte; las astillas aún no se descartan.
    if (chosen.length < info.length && unfusedAtPlane(clean, plane)) {
      clean.delete();
      return UNFUSED;
    }
    ctx.discarded.count += slivers.count;
    ctx.discarded.volume += slivers.volume;
    temps.splice(temps.indexOf(piece), 1);
    return { piece, rest: clean, plane };
  } finally {
    for (const m of temps) m.delete();
  }
}
