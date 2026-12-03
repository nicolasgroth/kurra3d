/**
 * @file src/engine/zones/zonePlan.ts
 * @description Plan de corte por zonas, solo lectura y sin Manifold (diseño, sección 5). Por cada par de zonas
 * vecinas: el plano de su frontera (el del corte propio, o el de mejor ajuste por PCA), su planitud (RMS y máximo en
 * mm y relativos al tamaño del lazo, descontando el grano de los triángulos del borde, que no puede ser más fino que
 * ellos: medio lado contra el plano ajustado, que queda al medio del zigzag, y un lado entero contra el plano exacto
 * de un corte propio, que deja vértices hasta a un lado de distancia; plana si RMS ≤ 5 % y máximo ≤ 15 %), sus lazos, y la pieza prevista simulando el
 * corte sobre los triángulos (la zona menor, del lado del plano donde está, sin cruzarlo: la componente con más de su
 * superficie más las del mismo lado que son mayoritariamente suyas) con su pureza y completitud. Una frontera que no
 * es puente del grafo de zonas (contando cada lazo como una arista) está en un ciclo. Cada zona dice si su pieza
 * prevista cabe en la cama (`fittingRotation` sobre su caja orientada, con giro y sin diagonal).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { fittingRotation } from '../split/splitSections';
import { usableBed } from './zoneBed';
import { compareZoneIds, pairKey, type ZoneLabeling } from './zoneLabeling';
import { centroidOf, covarianceOf, eigenSym3, fitPlane, planeDeviation, type Plane } from './zoneLinalg';
import type { ZoneTopology } from './zoneTopology';
import type { ZoneBed, ZoneBoundary, ZoneInfo, ZonesPlan, ZoneWarning } from './zoneTypes';

/** Umbrales de la planitud y del corte limpio (diseño, sección 5). */
export const ZONE_FLAT_RMS_REL = 0.05;
export const ZONE_FLAT_MAX_REL = 0.15;
export const ZONE_CLEAN_PURITY = 0.9;
export const ZONE_CLEAN_COMPLETENESS = 0.85;

const PALETTE = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#f032e6', '#bfef45', '#469990', '#9a6324', '#800000', '#000075'];

/** Color estable de una zona: `z1…z12` toman colores distintos; las hijas se corren en la paleta. */
export function zoneColor(id: string): string {
  const parts = id.slice(1).split('.').map(Number);
  const index = parts.reduce((acc, n, depth) => acc + (depth === 0 ? n - 1 : 5 * n), 0);
  return PALETTE[((index % PALETTE.length) + PALETTE.length) % PALETTE.length];
}

const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d + 0;

/** Triángulos de cada etiqueta viva, en el orden de los ids. */
function zoneTriangles(topo: ZoneTopology, labeling: ZoneLabeling): { order: number[]; tris: Map<number, number[]> } {
  const tris = new Map<number, number[]>();
  for (let t = 0; t < topo.triangleCount; t++) {
    const l = labeling.labels[t];
    let list = tris.get(l);
    if (!list) tris.set(l, (list = []));
    list.push(t);
  }
  const order = [...tris.keys()].sort((a, b) => compareZoneIds(labeling.ids[a], labeling.ids[b]));
  return { order, tris };
}

function uniqueVertices(topo: ZoneTopology, tris: readonly number[]): number[] {
  const seen = new Uint8Array(topo.vertexCount);
  const out: number[] = [];
  for (const t of tris) {
    for (let k = 0; k < 3; k++) {
      const v = topo.indices[3 * t + k];
      if (!seen[v]) {
        seen[v] = 1;
        out.push(v);
      }
    }
  }
  return out;
}

/** Caja alineada y caja orientada (PCA) de los vértices de una zona. */
function zoneBoxes(topo: ZoneTopology, vertices: readonly number[]): { aabb: Vec3; obb: Vec3 } {
  const P = topo.positions;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const v of vertices) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], P[3 * v + k]);
      max[k] = Math.max(max[k], P[3 * v + k]);
    }
  }
  const c = centroidOf(P, vertices);
  const axes = eigenSym3(covarianceOf(P, vertices, c)).vectors;
  const ext = axes.map((a) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of vertices) {
      const s = a[0] * P[3 * v] + a[1] * P[3 * v + 1] + a[2] * P[3 * v + 2];
      lo = Math.min(lo, s);
      hi = Math.max(hi, s);
    }
    return hi - lo;
  });
  // Se usa la menor (en volumen) de la caja orientada y la alineada: en piezas rectas la alineada ajusta mejor.
  const aabb: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const obb = ext.sort((a, b) => b - a) as Vec3;
  const sortedAabb = [...aabb].sort((a, b) => b - a) as Vec3;
  const pick = obb[0] * obb[1] * obb[2] <= sortedAabb[0] * sortedAabb[1] * sortedAabb[2] ? obb : sortedAabb;
  return { aabb, obb: pick };
}

interface PairEdges {
  a: number;
  b: number;
  edges: number[];
}

/** Aristas entre zonas distintas, por par (cada arista una vez). */
function boundaryEdges(topo: ZoneTopology, labeling: ZoneLabeling): Map<string, PairEdges> {
  const out = new Map<string, PairEdges>();
  const { labels, ids } = labeling;
  for (let t = 0; t < topo.triangleCount; t++) {
    for (let e = 0; e < 3; e++) {
      const u = topo.triNbr[3 * t + e];
      if (u < 0 || u < t || labels[u] === labels[t]) continue;
      const key = pairKey(ids[labels[t]], ids[labels[u]]);
      let entry = out.get(key);
      if (!entry) {
        const [la, lb] = compareZoneIds(ids[labels[t]], ids[labels[u]]) <= 0 ? [labels[t], labels[u]] : [labels[u], labels[t]];
        out.set(key, (entry = { a: la, b: lb, edges: [] }));
      }
      entry.edges.push(topo.indices[3 * t + e], topo.indices[3 * t + ((e + 1) % 3)]);
    }
  }
  return out;
}

/** Lazos (componentes conexas) de una lista de aristas `[v0, v1, v0, v1…]`. */
function countLoops(edges: readonly number[]): number {
  const local = new Map<number, number>();
  const parent: number[] = [];
  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  const id = (v: number) => {
    let i = local.get(v);
    if (i === undefined) {
      i = parent.length;
      local.set(v, i);
      parent.push(i);
    }
    return i;
  };
  for (let k = 0; k < edges.length; k += 2) {
    const ra = find(id(edges[k]));
    const rb = find(id(edges[k + 1]));
    if (ra !== rb) parent[ra] = rb;
  }
  let roots = 0;
  for (let i = 0; i < parent.length; i++) if (find(i) === i) roots++;
  return roots;
}

/** Pureza y completitud del corte simulado de la zona `piece` con `plane` (sin cruzar el plano). */
function simulateCut(topo: ZoneTopology, labeling: ZoneLabeling, piece: number, pieceTris: readonly number[], plane: Plane, stamp: Int32Array, mark: number) {
  const C = topo.triCentroid;
  const s = (t: number) => plane.normal[0] * C[3 * t] + plane.normal[1] * C[3 * t + 1] + plane.normal[2] * C[3 * t + 2] - plane.offset;
  let cx = 0;
  let total = 0;
  for (const t of pieceTris) {
    cx += topo.triArea[t] * s(t);
    total += topo.triArea[t];
  }
  const sign = cx >= 0 ? 1 : -1;
  const comps: Array<{ area: number; own: number }> = [];
  const queue: number[] = [];
  for (const seed of pieceTris) {
    if (stamp[seed] === mark || sign * s(seed) <= 0) continue;
    stamp[seed] = mark;
    queue.length = 0;
    queue.push(seed);
    let area = 0;
    let own = 0;
    for (let h = 0; h < queue.length; h++) {
      const t = queue[h];
      area += topo.triArea[t];
      if (labeling.labels[t] === piece) own += topo.triArea[t];
      for (let e = 0; e < 3; e++) {
        const u = topo.triNbr[3 * t + e];
        if (u >= 0 && stamp[u] !== mark && sign * s(u) > 0) {
          stamp[u] = mark;
          queue.push(u);
        }
      }
    }
    comps.push({ area, own });
  }
  if (comps.length === 0 || total === 0) return { purity: 0, completeness: 0 };
  const top = comps.reduce((a, b) => (b.own > a.own ? b : a));
  const chosen = comps.filter((c) => c === top || c.own > 0.5 * c.area);
  const own = chosen.reduce((acc, c) => acc + c.own, 0);
  const area = chosen.reduce((acc, c) => acc + c.area, 0);
  return { purity: area > 0 ? own / area : 0, completeness: own / total };
}

/** Largo medio de las aristas `edges` (pares de vértices seguidos). */
function meanEdgeLength(topo: ZoneTopology, edges: readonly number[]): number {
  const P = topo.positions;
  let sum = 0;
  for (let i = 0; i + 1 < edges.length; i += 2) {
    const a = 3 * edges[i], b = 3 * edges[i + 1];
    sum += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
  }
  return edges.length >= 2 ? sum / (edges.length / 2) : 0;
}

/** Pares que no son puente del multigrafo de zonas (cada lazo de una frontera es una arista). */
function cyclePairs(pairs: ReadonlyArray<{ key: string; a: number; b: number; loops: number }>): Set<string> {
  const out = new Set<string>();
  for (const p of pairs) {
    if (p.loops > 1) {
      out.add(p.key);
      continue;
    }
    // ¿Siguen conectadas a y b sin esta arista?
    const adj = new Map<number, number[]>();
    for (const q of pairs) {
      if (q === p) continue;
      (adj.get(q.a) ?? adj.set(q.a, []).get(q.a)!).push(q.b);
      (adj.get(q.b) ?? adj.set(q.b, []).get(q.b)!).push(q.a);
    }
    const seen = new Set([p.a]);
    const queue = [p.a];
    while (queue.length > 0) {
      const x = queue.pop()!;
      for (const y of adj.get(x) ?? []) {
        if (!seen.has(y)) {
          seen.add(y);
          queue.push(y);
        }
      }
    }
    if (seen.has(p.b)) out.add(p.key);
  }
  return out;
}

/** Plan de las zonas de `labeling` (ver cabecera). `names`: nombres propios por id. */
export function planZones(
  topo: ZoneTopology,
  labeling: ZoneLabeling,
  options: { bed?: ZoneBed; names?: ReadonlyMap<string, string> } = {},
): ZonesPlan & { order: number[] } {
  const { order, tris } = zoneTriangles(topo, labeling);
  const usable = options.bed ? usableBed(options.bed) : null;
  const warnings: ZoneWarning[] = [];
  const areaOfLabel = new Map<number, number>();
  const zones: ZoneInfo[] = order.map((label) => {
    const list = tris.get(label)!;
    const area = list.reduce((s, t) => s + topo.triArea[t], 0);
    areaOfLabel.set(label, area);
    const { aabb, obb } = zoneBoxes(topo, uniqueVertices(topo, list));
    const fits = usable ? fittingRotation(obb, usable, true, false) !== null : null;
    const id = labeling.ids[label];
    if (fits === false) warnings.push({ code: 'ZONES_PIECE_TOO_BIG', zones: [id] });
    return {
      id, name: options.names?.get(id) ?? null, color: zoneColor(id), areaMm2: round(area, 2),
      areaPct: round((100 * area) / (topo.totalArea || 1), 2), triangles: list.length,
      sizeMm: aabb.map((v) => round(v, 2)) as Vec3, pieceSizeMm: obb.map((v) => round(v, 2)) as Vec3,
      fits, status: fits === false ? 'too-big' : 'ok',
    };
  });

  const pairs = [...boundaryEdges(topo, labeling)].map(([key, p]) => ({ key, ...p, loops: countLoops(p.edges) }));
  pairs.sort((p, q) => compareZoneIds(labeling.ids[p.a], labeling.ids[q.a]) || compareZoneIds(labeling.ids[p.b], labeling.ids[q.b]));
  const cycles = cyclePairs(pairs);
  const stamp = new Int32Array(topo.triangleCount).fill(-1);
  const boundaries: ZoneBoundary[] = pairs.map((p, i) => {
    const vertices = [...new Set(p.edges)].sort((x, y) => x - y);
    const cutPlane = labeling.cutPlanes.get(p.key);
    const fit = cutPlane ? planeDeviation(topo.positions, vertices, cutPlane) : fitPlane(topo.positions, vertices);
    const size = fit.sizeMm || 1;
    // Una frontera hecha de triángulos enteros no puede ser más fina que ellos (ver cabecera).
    const grain = (cutPlane ? 1 : 0.5) * meanEdgeLength(topo, p.edges);
    const rmsRel = Math.max(0, fit.rmsMm - grain) / size;
    const maxRel = Math.max(0, fit.maxMm - grain) / size;
    const flat = rmsRel <= ZONE_FLAT_RMS_REL && maxRel <= ZONE_FLAT_MAX_REL;
    const piece = areaOfLabel.get(p.a)! <= areaOfLabel.get(p.b)! ? p.a : p.b;
    const sim = simulateCut(topo, labeling, piece, tris.get(piece)!, fit.plane, stamp, i);
    const clean = sim.purity >= ZONE_CLEAN_PURITY && sim.completeness >= ZONE_CLEAN_COMPLETENESS;
    const ids: [string, string] = [labeling.ids[p.a], labeling.ids[p.b]];
    const cycle = cycles.has(p.key);
    if (cycle) warnings.push({ code: 'ZONES_CYCLE', zones: ids, params: { loops: p.loops } });
    if (!flat) warnings.push({ code: 'ZONES_BOUNDARY_NOT_FLAT', zones: ids, params: { rmsMm: round(fit.rmsMm, 2), maxMm: round(fit.maxMm, 2) } });
    if (!clean) warnings.push({ code: 'ZONES_CUT_DIRTY', zones: ids, params: { purity: round(sim.purity), completeness: round(sim.completeness) } });
    return {
      zones: ids, piece: labeling.ids[piece], plane: fit.plane, planeSource: cutPlane ? 'cut' : 'fit',
      rmsMm: round(fit.rmsMm), maxMm: round(fit.maxMm), loopSizeMm: round(fit.sizeMm, 2), rmsRel: round(rmsRel, 4), maxRel: round(maxRel, 4),
      flat, loops: p.loops, purity: round(sim.purity), completeness: round(sim.completeness),
      status: cycle ? 'cycle' : !flat ? 'not-flat' : !clean ? 'dirty' : 'ok',
    };
  });

  const closed = topo.openEdges === 0;
  if (!closed) warnings.push({ code: 'MESH_INVALID', params: { openEdges: topo.openEdges } });
  const cutBlockers: ZonesPlan['cutBlockers'] = [];
  if (!closed) cutBlockers.push('MESH_INVALID');
  if (cycles.size > 0) cutBlockers.push('ZONES_CYCLE');
  if (zones.length < 2) cutBlockers.push('ZONES_SINGLE');
  return {
    order, zones, boundaries, warnings, canCut: cutBlockers.length === 0, cutBlockers,
    mesh: { triangles: topo.originalIndices.length / 3, detectedTriangles: topo.originalIndices.length / 3, shells: topo.shellCount, openEdges: topo.openEdges, nonManifoldEdges: topo.nonManifoldEdges, closed },
  };
}
