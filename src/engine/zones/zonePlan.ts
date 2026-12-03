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
import { zoneCutOrder, type ZoneCutPair } from './zoneCutOrder';
import { centroidOf, fitPlane, planeDeviation, principalAxesOf, type Plane } from './zoneLinalg';
import { refineZonePlane, type RefinedPlane } from './zonePlaneRefine';
import { CutSimulator } from './zoneSimulate';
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
  const axes = principalAxesOf(P, vertices, c);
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

type PlanPair = ZoneCutPair & { edges: number[] };

/** Plano de una frontera (el del corte propio o el de PCA) y su planitud descontando el grano del borde (ver cabecera). */
function flatness(topo: ZoneTopology, labeling: ZoneLabeling, p: PlanPair) {
  const vertices = [...new Set(p.edges)].sort((x, y) => x - y);
  const cutPlane = labeling.cutPlanes.get(p.key);
  const fit = cutPlane ? planeDeviation(topo.positions, vertices, cutPlane) : fitPlane(topo.positions, vertices);
  const size = fit.sizeMm || 1;
  const grain = (cutPlane ? 1 : 0.5) * meanEdgeLength(topo, p.edges);
  const rmsRel = Math.max(0, fit.rmsMm - grain) / size;
  const maxRel = Math.max(0, fit.maxMm - grain) / size;
  return { fit, cutPlane, vertices, rmsRel, maxRel, flat: rmsRel <= ZONE_FLAT_RMS_REL && maxRel <= ZONE_FLAT_MAX_REL };
}

/**
 * Corte simulado de cada frontera en el orden de la ejecución (de hojas a núcleo, `zoneCutOrder`): cada uno sin las
 * zonas ya separadas, con la hoja como pieza y el plano afinado (`refineZonePlane`; el de un corte propio queda tal
 * cual). Las fronteras de un ciclo, fuera del orden, se simulan con la zona menor como pieza sobre la malla entera.
 */
function simulateInCutOrder(
  topo: ZoneTopology, labeling: ZoneLabeling, pairs: readonly PlanPair[], tris: Map<number, number[]>, areaOfLabel: Map<number, number>,
  fits: ReadonlyMap<string, ReturnType<typeof flatness>>,
): Map<string, PlannedCut> {
  const simulator = new CutSimulator(topo, labeling.labels);
  const removed = new Uint8Array(labeling.ids.length);
  // Un ciclo no se corta: su plano queda el de PCA (o el propio), sin afinar.
  const run = (p: PlanPair, piece: number, mask: Uint8Array | null, refine: boolean): PlannedCut['sim'] => {
    const { fit, cutPlane, vertices } = fits.get(p.key)!;
    const simulate = (plane: Plane) => simulator.simulate(piece, tris.get(piece)!, plane, mask);
    const sim = cutPlane ? { plane: cutPlane, ...simulate(cutPlane), refined: false }
      : refine ? refineZonePlane(fit.plane, centroidOf(topo.positions, vertices), fit.sizeMm, simulate)
      : { plane: fit.plane, ...simulate(fit.plane), refined: false };
    return { ...sim, volume: simulator.pieceVolume(piece, tris.get(piece)!, sim.plane) };
  };
  const out = new Map<string, PlannedCut>();
  zoneCutOrder(pairs, labeling.ids, (l) => areaOfLabel.get(l) ?? 0).forEach((step, i) => {
    out.set(step.pair.key, { piece: step.piece, step: i + 1, sim: run(step.pair as PlanPair, step.piece, removed, true) });
    removed[step.piece] = 1;
  });
  for (const p of pairs) {
    if (out.has(p.key)) continue;
    const piece = areaOfLabel.get(p.a)! <= areaOfLabel.get(p.b)! ? p.a : p.b;
    out.set(p.key, { piece, step: null, sim: run(p, piece, null, false) });
  }
  return out;
}

/** Corte previsto de una frontera: su pieza, su paso, el plano con su simulación y el volumen estimado de la pieza. */
interface PlannedCut {
  piece: number;
  step: number | null;
  sim: RefinedPlane & { volume: number };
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
  const fits = new Map(pairs.map((p) => [p.key, flatness(topo, labeling, p)]));
  const cuts = simulateInCutOrder(topo, labeling, pairs, tris, areaOfLabel, fits);
  const boundaries: ZoneBoundary[] = pairs.map((p) => {
    const { fit, cutPlane, rmsRel, maxRel, flat } = fits.get(p.key)!;
    const cut = cuts.get(p.key)!;
    const sim = cut.sim;
    const clean = sim.purity >= ZONE_CLEAN_PURITY && sim.completeness >= ZONE_CLEAN_COMPLETENESS;
    const ids: [string, string] = [labeling.ids[p.a], labeling.ids[p.b]];
    const cycle = cycles.has(p.key);
    if (cycle) warnings.push({ code: 'ZONES_CYCLE', zones: ids, params: { loops: p.loops } });
    if (!flat) warnings.push({ code: 'ZONES_BOUNDARY_NOT_FLAT', zones: ids, params: { rmsMm: round(fit.rmsMm, 2), maxMm: round(fit.maxMm, 2) } });
    if (!clean) warnings.push({ code: 'ZONES_CUT_DIRTY', zones: ids, params: { purity: round(sim.purity), completeness: round(sim.completeness) } });
    return {
      zones: ids, piece: labeling.ids[cut.piece], plane: sim.plane, planeSource: cutPlane ? 'cut' : sim.refined ? 'refined' : 'fit',
      cutStep: cut.step, rmsMm: round(fit.rmsMm), maxMm: round(fit.maxMm), loopSizeMm: round(fit.sizeMm, 2), rmsRel: round(rmsRel, 4), maxRel: round(maxRel, 4),
      flat, loops: p.loops, purity: round(sim.purity), completeness: round(sim.completeness), pieceVolumeMm3: round(sim.volume, 1),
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
