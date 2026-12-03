/**
 * @file src/engine/zones/zoneCutExecute.ts
 * @description Corte local por zonas con Manifold (diseño, sección 5, pasos 1 a 3). El sólido del objeto lleva un grupo
 * por zona (`zoneSolid.ts`); cada árbol del grafo de zonas es un cuerpo (los cuerpos sueltos no se cortan: una zona sin
 * vecinas sale entera como pieza). En el orden del plan (de hojas a núcleo), cada frontera: `splitByPlane` del cuerpo,
 * `decompose` del lado de la hoja, y la pieza es el cuerpo con más superficie de la zona más los del mismo lado que son
 * mayoritariamente suyos y no son fragmentos. El resto es el cuerpo menos un cortador local (la caja de la pieza de su
 * lado del plano: sin superficies coincidentes), o menos la pieza si esa caja alcanza otro cuerpo, salvo que todo el
 * lado sea pieza (entonces el resto es la otra mitad tal cual). Los cuerpos bajo el umbral de descarte de Dividir
 * (`SPLIT_DISCARD_FRAGMENT_MM3`, `SPLIT_DISCARD_FRAGMENT_REL`) son astillas: se descartan y se informan. Una pieza bajo
 * `minFragmentMm3` no se separa (si el plan ya la estima bajo el umbral, ni se corta): su zona queda con la vecina
 * (`ZONES_PIECE_MERGED`). Cada corte comprueba el estado de
 * Manifold y que los volúmenes cuadren en 1e-6 relativo, y al final la suma de piezas y astillas contra el original: si
 * algo falla, `ZONES_CUT_FAILED` y no se devuelve nada (quien llama no toca la escena). Comprobado el corte, quien
 * divide fija cada pieza a float32, la precisión de la malla que se entrega (`settleZonePieces`: los pliegues de
 * milésimas de mm que esa precisión separa en cuerpos de volumen casi nulo se descartan como astillas). El cortador se
 * puede inyectar (pruebas).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../../types/kura';
import { EngineError, engineWarning, type EngineWarning } from '../engineErrors';
import { meshDataToManifold } from '../manifoldKernel';
import { SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL } from '../split/splitBodies';
import type { Plane } from './zoneLinalg';
import { buildZoneSolid, zoneAreas, type ZoneSolid } from './zoneSolid';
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
}

export interface ZoneCutOptions {
  minFragmentMm3: number;
  cutter?: ZoneCutter;
  onProgress?: (done: number, total: number) => void;
}

/** Un corte hecho: la frontera `boundary` separó la zona `piece` (del lado `side` de `plane`) de `other`. */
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
  discarded: { count: number; volume: number };
  /** Grupos de zona de los sólidos (`runOriginalID`): la zona k es `baseId + k`; lo demás son tapas de corte. */
  groups: { baseId: number; zoneCount: number };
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

/** Cuerpo de cada árbol: un solo cuerpo si hay un solo árbol; si no, los cuerpos sueltos por su zona mayoritaria. */
function bodiesByTree(wasm: ManifoldToplevel, zs: ZoneSolid, tree: Int32Array): Map<number, Manifold> {
  const roots = new Set(tree);
  if (roots.size === 1) return new Map([[tree[0], zs.solid]]);
  const groups = new Map<number, Manifold[]>();
  for (const c of zs.solid.decompose()) {
    const { byZone } = zoneAreas(c, zs);
    let best = 0;
    for (let k = 1; k < byZone.length; k++) if (byZone[k] > byZone[best]) best = k;
    const list = groups.get(tree[best]) ?? [];
    list.push(c);
    groups.set(tree[best], list);
  }
  zs.solid.delete();
  const out = new Map<number, Manifold>();
  for (const [root, list] of [...groups].sort((p, q) => p[0] - q[0])) {
    if (list.length === 1) out.set(root, list[0]);
    else {
      out.set(root, wasm.Manifold.compose(list));
      for (const m of list) m.delete();
    }
  }
  return out;
}

/**
 * Quita del sólido los cuerpos de menos de `below` mm³ en valor absoluto (astillas; una cavidad interior real, de
 * volumen negativo grande, se conserva). Devuelve el sólido limpio (puede ser el mismo).
 */
function dropSlivers(wasm: ManifoldToplevel, m: Manifold, below: number, discarded: { count: number; volume: number }): Manifold {
  const comps = m.decompose();
  const isSliver = (c: Manifold) => Math.abs(c.volume()) < below;
  const tiny = comps.filter(isSliver);
  if (tiny.length === 0 || tiny.length === comps.length) {
    for (const c of comps) c.delete();
    return m;
  }
  const kept = comps.filter((c) => !isSliver(c));
  for (const c of tiny) {
    discarded.count++;
    discarded.volume += c.volume();
    c.delete();
  }
  const out = kept.length === 1 ? kept[0] : wasm.Manifold.compose(kept);
  if (kept.length > 1) for (const c of kept) c.delete();
  m.delete();
  return out;
}

/** Relecturas como máximo al fijar una pieza a float32 (en el muñeco y en los modelos reales basta una o dos). */
const FLOAT32_ROUNDS = 3;

/**
 * Pieza fijada a la precisión de la malla que se entrega (float32): Manifold trabaja en doble precisión y el corte puede
 * dejar pliegues de milésimas de mm unidos al cuerpo por un estrangulamiento; al pasar a float32 y releer (lo que hace
 * cualquier operación posterior), ese estrangulamiento se cierra y el pliegue queda como un cuerpo suelto de volumen
 * casi nulo. Se relee la pieza como la leerá quien la use y se descartan esas astillas (informadas), hasta que una
 * relectura no separa nada más (como mucho `FLOAT32_ROUNDS` veces). Libera `m`.
 */
export function settleToFloat32(wasm: ManifoldToplevel, m: Manifold, below: number, discarded: { count: number; volume: number }): Manifold {
  let cur = m;
  for (let round = 0; round < FLOAT32_ROUNDS; round++) {
    const g = cur.getMesh();
    const positions = g.numProp === 3 ? new Float32Array(g.vertProperties) : new Float32Array(g.numVert * 3).map((_, i) => g.vertProperties[Math.floor(i / 3) * g.numProp + (i % 3)]);
    const back = meshDataToManifold(wasm, { positions, indices: new Uint32Array(g.triVerts) });
    cur.delete();
    const before = discarded.count;
    cur = dropSlivers(wasm, back, below, discarded);
    if (discarded.count === before) break;
  }
  return cur;
}

/**
 * Fija cada pieza de un corte ya comprobado a float32 (`settleToFloat32`) y suma lo que eso descarte a las astillas
 * informadas (`SPLIT_FRAGMENTS_DISCARDED`). Las piezas fijadas ya no llevan los grupos de zona (`groups`).
 */
export function settleZonePieces(wasm: ManifoldToplevel, outcome: ZoneCutOutcome, warnings: EngineWarning[]): void {
  const below = Math.max(SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL * outcome.sourceVolume);
  const { discarded } = outcome;
  const before = discarded.count;
  for (const [zone, m] of outcome.pieces) outcome.pieces.set(zone, settleToFloat32(wasm, m, below, discarded));
  if (discarded.count === before) return;
  const warning = engineWarning('SPLIT_FRAGMENTS_DISCARDED', { count: discarded.count, volume: Math.round(discarded.volume * 100) / 100 });
  const i = warnings.findIndex((w) => w.code === 'SPLIT_FRAGMENTS_DISCARDED');
  if (i < 0) warnings.push(warning);
  else warnings[i] = warning;
}

/** Corta el objeto por las fronteras del plan, en su orden (ver cabecera). */
export function cutZones(wasm: ManifoldToplevel, input: ZoneCutInput, options: ZoneCutOptions, warnings: EngineWarning[]): ZoneCutOutcome {
  const { zones, boundaries, labels, mesh } = input;
  const cutter = options.cutter ?? splitByZonePlane;
  const index = new Map(zones.map((z, i) => [z.id, i]));
  const zs = buildZoneSolid(wasm, mesh, labels, zones.length);
  const sourceVolume = zs.solid.volume();
  const discardBelow = Math.max(SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL * sourceVolume);
  const tree = treeOf(zones.length, boundaries, index);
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
        cuts.push({ boundary: i, piece, other, plane: b.plane, side });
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
    let total = discarded.volume;
    for (const m of pieces.values()) total += m.volume();
    if (!close(total, sourceVolume, sourceVolume)) {
      throw new EngineError('ZONES_CUT_FAILED', { zones: '*', reason: 'volume' });
    }
    if (discarded.count > 0) {
      warnings.push(engineWarning('SPLIT_FRAGMENTS_DISCARDED', { count: discarded.count, volume: Math.round(discarded.volume * 100) / 100 }));
    }
    return { pieces, owner, cuts, sourceVolume, discarded, groups: { baseId: zs.baseId, zoneCount: zs.zoneCount } };
  } catch (err) {
    for (const m of [...pieces.values(), ...bodies.values()]) m.delete();
    throw err;
  }
}

type Box = { min: ArrayLike<number>; max: ArrayLike<number> };
const overlaps = (p: Box, q: Box) => [0, 1, 2].every((k) => p.min[k] <= q.max[k] && q.min[k] <= p.max[k]);

/**
 * Cortador local para calcular el resto: la caja de los cuerpos elegidos (con holgura) recortada al lado de la pieza.
 * Restarla al cuerpo quita exactamente la pieza sin superficies coincidentes (restar la pieza misma comparte con el
 * cuerpo toda su superficie lateral y deja triángulos degenerados), y solo toca el cuerpo cerca de la pieza. `null` si
 * la caja alcanza a un cuerpo no elegido del mismo lado (entonces se resta la pieza).
 */
function localCutter(
  wasm: ManifoldToplevel, b: ZoneBoundary, side: 1 | -1, chosen: ReadonlyArray<{ m: Manifold }>, all: ReadonlyArray<{ m: Manifold }>, temps: Manifold[],
): Manifold | null {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { m } of chosen) {
    const bb = m.boundingBox();
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], bb.min[k]);
      max[k] = Math.max(max[k], bb.max[k]);
    }
  }
  const pad = Math.max(0.5, 1e-3 * Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]));
  const box: Box = { min: min.map((v) => v - pad), max: max.map((v) => v + pad) };
  if (all.some((c) => !chosen.includes(c) && overlaps(c.m.boundingBox(), box))) return null;
  const cube = wasm.Manifold.cube([0, 1, 2].map((k) => box.max[k] - box.min[k]) as Vec3, false).translate(box.min as unknown as Vec3);
  temps.push(cube);
  const n = b.plane.normal;
  const cutter = cube.trimByPlane([side * n[0], side * n[1], side * n[2]], side * b.plane.offset);
  temps.push(cutter);
  return cutter;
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

/**
 * Un corte: la pieza de la zona `ctx.piece` y el resto del cuerpo, o `null` si la pieza queda bajo el umbral de
 * fragmentos (no se separa). No libera `body`.
 */
function cutOne(wasm: ManifoldToplevel, body: Manifold, b: ZoneBoundary, ctx: CutContext): { piece: Manifold; rest: Manifold } | null {
  const bodyVolume = body.volume();
  const [above, below] = ctx.cutter(body, b.plane.normal, b.plane.offset);
  const half = ctx.side > 0 ? above : below;
  const opposite = ctx.side > 0 ? below : above;
  const temps: Manifold[] = [above, below];
  try {
    if (above.status() !== 'NoError' || below.status() !== 'NoError') throw failed(b, 'status');
    if (!close(above.volume() + below.volume(), bodyVolume, bodyVolume)) throw failed(b, 'volume');
    const comps = half.decompose();
    temps.push(...comps);
    const info = comps.map((m) => {
      const { byZone, total } = zoneAreas(m, ctx.zs);
      let own = 0;
      for (let z = 0; z < byZone.length; z++) if (ctx.owner[z] === ctx.piece) own += byZone[z];
      return { m, own, area: total, volume: m.volume() };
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
    } else {
      rest = body.subtract(localCutter(wasm, b, ctx.side, chosen, info, temps) ?? piece);
      temps.push(rest);
      if (rest.status() !== 'NoError') throw failed(b, 'status');
      if (!close(pieceVolume + rest.volume(), bodyVolume, bodyVolume)) throw failed(b, 'volume');
      temps.pop();
    }
    const clean = dropSlivers(wasm, rest, ctx.discardBelow, ctx.discarded);
    temps.splice(temps.indexOf(piece), 1);
    return { piece, rest: clean };
  } finally {
    for (const m of temps) m.delete();
  }
}
