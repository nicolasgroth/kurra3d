/**
 * @file src/engine/repair/meshRepair.ts
 * @description Reparación determinística de mallas por etapas: soldar vértices (`repairWeld.ts`), quitar
 * caras degeneradas y duplicadas, separar aristas y vértices con más de dos caras, orientar las
 * normales de forma coherente, cerrar agujeros (triangulación del bucle de borde), quitar los restos
 * que no se pueden imprimir y orientar cada cáscara hacia fuera (o hacia dentro si es cavidad), en
 * `repairShells.ts`. Las tolerancias se miden contra el tamaño del modelo (`repairScale.ts`). Si no
 * queda ninguna parte lanza `MESH_REPAIR_EMPTY`. Devuelve la malla y un informe de lo hecho y de lo
 * que no se pudo. JavaScript puro y síncrono: corre en el Worker del motor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { computeVertexNormals } from '../manifoldKernel';
import { triangulateLoop } from './holeFill';
import { EngineError, isEngineError } from '../engineErrors';
import { diagnoseMesh, extentOf, faceKey, triangleArea, type MeshDiagnosis, type MeshHole } from './meshDiagnose';
import { pairEdgeFan } from './edgeFanPairs';
import { boundaryLoops } from './meshShells';
import type { NestingOptions } from './nestingDefaults';
import { buildEdgeTable, heFrom, heTo } from './meshTopology';
import { chooseRepair, isPerfect, reliableVolumeMm3 } from './repairChoice';
import { keepCleanMesh } from './repairClean';
import { compactWork, finishShells, type RepairWork } from './repairShells';
import { repairWeld } from './repairWeld';
import { autoWeldMm, coincidentFaceMm, degenerateAreaMm2, positionsExtent, splitNudgeMm } from './repairScale';

/** Opciones de la reparación. */
export interface MeshRepairOptions {
  /**
   * Tolerancia de soldadura (mm), respetada tal cual para todos los vértices. Por defecto se sueldan todos a 1e-6 mm y
   * solo los de borde abierto a `max(1e-6, min(1e-3, 1e-5 × L))`, con `L` el lado mayor del modelo: 0,001 mm de 100 mm
   * hacia arriba (`repairWeld.ts`).
   */
  weldMm?: number;
  /** Agujeros cuyo mayor lado supera esto (mm) no se cierran. Por defecto sin límite. */
  maxHoleMm?: number;
  /**
   * Quita también las partes diminutas cerradas (lado mayor bajo el 1 % del de la parte más grande, `repairScale.ts`).
   * Por defecto no: solo se quitan los restos (menos de 4 triángulos, diminutos abiertos y sin volumen, es decir con un
   * volumen menor que una milmillonésima del cubo del lado mayor de la parte más grande: con 1 000 mm, un cubo de 0,5 mm;
   * en una parte abierta, medido respecto del centro de su caja).
   */
  removeTinyShells?: boolean;
  onProgress?: (phase: string) => void;
}

/** Diagnóstico resumido (sin los segmentos del visor). */
export type MeshDiagnosisSummary = Omit<MeshDiagnosis, 'openEdgeSegments'>;

/** Informe de la reparación. */
export interface MeshRepairReport {
  before: MeshDiagnosisSummary;
  after: MeshDiagnosisSummary;
  mergedVertices: number;
  removedDegenerate: number;
  removedDuplicate: number;
  splitVertices: number;
  droppedFaces: number;
  flippedFaces: number;
  filledHoles: number;
  addedTriangles: number;
  /** Todas las partes quitadas (restos y, con `removeTinyShells`, diminutas cerradas). */
  removedShells: number;
  /** Partes diminutas cerradas quitadas solo por `removeTinyShells` (incluidas en `removedShells`). */
  removedTinyShells: number;
  reorientedShells: number;
  /** Partes cerradas cuya orientación no se alcanzó a verificar (no se dieron vuelta; `shellContainers.ts`). */
  unverifiedShells: number;
  /** Agujeros que no se cerraron (más grandes que `maxHoleMm` o con borde que no forma bucle). */
  unfilledHoles: MeshHole[];
  /** Hubo algún cambio en la malla. */
  changed: boolean;
}

const MAX_PASSES = 3;

const summary = (d: MeshDiagnosis): MeshDiagnosisSummary => {
  const { openEdgeSegments: _omit, ...rest } = d;
  return rest;
};

/**
 * Quita triángulos colapsados o de área menor que `minArea` (`degenerateAreaMm2`) y caras repetidas (dos opuestas =
 * aleta: se van ambas).
 */
function removeDegenerateAndDuplicates(w: RepairWork, minArea: number): { degenerate: number; duplicate: number } {
  const nT = w.src.length;
  const drop = new Uint8Array(nT);
  const firstOf = new Map<string, number>();
  let degenerate = 0;
  let duplicate = 0;
  for (let t = 0; t < nT; t++) {
    const a = w.tris[t * 3];
    const b = w.tris[t * 3 + 1];
    const c = w.tris[t * 3 + 2];
    if (a === b || b === c || a === c || triangleArea(w.p, a, b, c) < minArea) {
      drop[t] = 1;
      degenerate++;
      continue;
    }
    const key = faceKey(a, b, c);
    const prev = firstOf.get(key);
    if (prev === undefined) {
      firstOf.set(key, t);
      continue;
    }
    drop[t] = 1;
    duplicate++;
    // Mismo sentido de giro: copia exacta. Sentido opuesto: lámina sin espesor, se quitan ambas.
    const pa = w.tris[prev * 3];
    const pb = w.tris[prev * 3 + 1];
    const same = (pa === a && pb === b) || (pa === b && pb === c) || (pa === c && pb === a);
    if (!same && !drop[prev]) {
      drop[prev] = 1;
      duplicate++;
    }
  }
  compactWork(w, drop);
  return { degenerate, duplicate };
}

/**
 * Corre cada copia `nudgeMm` (dos veces la soldadura automática, `splitNudgeMm`; 2 µm de 100 mm hacia arriba) hacia el
 * centro de sus vecinos: así las dos cáscaras dejan de compartir posición y ninguna soldadura posterior (lector STL,
 * `isMeshClosed`) las vuelve a unir.
 */
function nudgeCopies(w: RepairWork, created: number[], nudgeMm: number): void {
  const isCopy = new Map(created.map((v, i) => [v, i]));
  const acc = new Float64Array(created.length * 4);
  for (let t = 0; t < w.tris.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const i = isCopy.get(w.tris[t + c]);
      if (i === undefined) continue;
      for (const o of [w.tris[t + ((c + 1) % 3)], w.tris[t + ((c + 2) % 3)]]) {
        for (let k = 0; k < 3; k++) acc[i * 4 + k] += w.p[o * 3 + k];
        acc[i * 4 + 3]++;
      }
    }
  }
  created.forEach((v, i) => {
    const n = acc[i * 4 + 3];
    if (n === 0) return;
    const d = [0, 1, 2].map((k) => acc[i * 4 + k] / n - w.p[v * 3 + k]);
    const len = Math.hypot(d[0], d[1], d[2]);
    if (len < 1e-12) return;
    for (let k = 0; k < 3; k++) w.p[v * 3 + k] += (d[k] / len) * Math.min(nudgeMm, len / 4);
  });
}

/** Emparejamiento de caras por cuerpo en las aristas con más de dos caras: tolerancia, si se usa y cuántas aristas emparejó. */
interface FanPairing {
  tolMm: number;
  enabled: boolean;
  paired: number;
}

/**
 * Abanicos de cada vértice: las esquinas (triángulo, vértice) unidas a través de aristas de exactamente
 * dos caras, y de las parejas de caras de un mismo cuerpo en las aristas con más (`pairEdgeFan`). Un vértice
 * con más de un abanico está "pellizcado" (dos láminas o dos cuerpos que se tocan en una arista o un punto)
 * y recibe una copia por abanico; así cada cuerpo que toca a otro conserva todas sus caras.
 */

function splitPinchedVertices(w: RepairWork, edges: ReturnType<typeof buildEdgeTable>, fan: FanPairing): number[] {
  const nC = w.tris.length;
  const parent = new Int32Array(nC);
  for (let i = 0; i < nC; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra < rb ? rb : ra] = ra < rb ? ra : rb;
  };
  const cornerOf = (t: number, v: number) => {
    for (let c = 0; c < 3; c++) if (w.tris[t * 3 + c] === v) return t * 3 + c;
    return -1;
  };
  const join = (h1: number, h2: number, e: number) => {
    const t1 = (h1 / 3) | 0;
    const t2 = (h2 / 3) | 0;
    for (const v of [edges.lo[e], edges.hi[e]]) union(cornerOf(t1, v), cornerOf(t2, v));
  };
  const apex = (h: number) => w.tris[h - (h % 3) + ((h % 3) + 2) % 3];
  for (let e = 0; e < edges.numEdges; e++) {
    if (edges.count[e] === 2) join(edges.he0[e], edges.he1[e], e);
    else if (edges.count[e] > 2 && fan.enabled) {
      // Partes que se tocan en la arista: cada cara se une con la de su mismo cuerpo (`edgeFanPairs.ts`).
      const hes = [edges.he0[e], edges.he1[e], ...(edges.extra.get(e) ?? [])];
      const pairs = pairEdgeFan(w.p, edges.lo[e], edges.hi[e], hes, (h) => heFrom(w.tris, h), apex, fan.tolMm);
      if (pairs) fan.paired++;
      for (const [h1, h2] of pairs ?? []) join(h1, h2, e);
    }
  }
  const fanOf = new Int32Array(w.p.length / 3).fill(-1);
  const copyOfRoot = new Map<number, number>();
  const created: number[] = [];
  for (let k = 0; k < nC; k++) {
    const v = w.tris[k];
    const root = find(k);
    if (fanOf[v] < 0) fanOf[v] = root;
    if (fanOf[v] === root) continue;
    let copy = copyOfRoot.get(root);
    if (copy === undefined) {
      copy = w.p.length / 3;
      w.p.push(w.p[v * 3], w.p[v * 3 + 1], w.p[v * 3 + 2]);
      copyOfRoot.set(root, copy);
      created.push(copy);
    }
    w.tris[k] = copy;
  }
  return created;
}

/** Separa vértices pellizcados (un abanico por copia) y quita caras sobrantes de aristas con >2 caras. */
function resolveNonManifold(w: RepairWork, nudgeMm: number, fan: FanPairing): { split: number; dropped: number } {
  let edges = buildEdgeTable(w.tris);
  let split = 0;
  {
    const created = splitPinchedVertices(w, edges, fan);
    split = created.length;
    if (split > 0) {
      nudgeCopies(w, created, nudgeMm);
      edges = buildEdgeTable(w.tris);
    }
  }
  const drop = new Uint8Array(w.src.length);
  let dropped = 0;
  for (const [e, rest] of edges.extra) {
    // Se conserva la primera cara y una opuesta a ella; el resto se quita (el agujero se cierra luego).
    const all = [edges.he0[e], edges.he1[e], ...rest];
    const keep0 = all[0];
    const from0 = heFrom(w.tris, keep0);
    const keep1 = all.find((h, i) => i > 0 && heFrom(w.tris, h) !== from0) ?? all[1];
    for (const h of all) {
      const t = (h / 3) | 0;
      if (h !== keep0 && h !== keep1 && !drop[t]) {
        drop[t] = 1;
        dropped++;
      }
    }
  }
  if (dropped > 0) compactWork(w, drop);
  return { split, dropped };
}

/** Orienta cada cáscara de forma coherente (BFS); por cáscara se voltea el grupo menor. */
function orientCoherently(w: RepairWork): number {
  const edges = buildEdgeTable(w.tris);
  const nT = w.src.length;
  const flip = new Int8Array(nT).fill(-1);
  const adj = (t: number, c: number): number => {
    const h = t * 3 + c;
    const e = edges.edgeOfHe[h];
    if (e < 0 || edges.count[e] !== 2) return -1;
    return edges.he0[e] === h ? edges.he1[e] : edges.he0[e];
  };
  const effFrom = (h: number, f: number) => (f ? heTo(w.tris, h) : heFrom(w.tris, h));
  let flipped = 0;
  const queue: number[] = [];
  for (let s = 0; s < nT; s++) {
    if (flip[s] >= 0) continue;
    const members: number[] = [];
    flip[s] = 0;
    queue.push(s);
    while (queue.length) {
      const t = queue.pop()!;
      members.push(t);
      for (let c = 0; c < 3; c++) {
        const h2 = adj(t, c);
        if (h2 < 0) continue;
        const u = (h2 / 3) | 0;
        if (flip[u] >= 0) continue;
        // Las dos semi-aristas deben ir en sentidos opuestos.
        const want = effFrom(t * 3 + c, flip[t]);
        flip[u] = heFrom(w.tris, h2) === want ? 1 : 0;
        queue.push(u);
      }
    }
    const ones = members.reduce((n, t) => n + flip[t], 0);
    const invert = ones * 2 > members.length;
    for (const t of members) {
      if ((flip[t] === 1) !== invert) {
        const b = w.tris[t * 3 + 1];
        w.tris[t * 3 + 1] = w.tris[t * 3 + 2];
        w.tris[t * 3 + 2] = b;
        flipped++;
      }
    }
  }
  return flipped;
}

/** Cierra los bucles de borde que no superan `maxHoleMm`. */
function fillHoles(w: RepairWork, maxHoleMm: number): { filled: number; added: number; unfilled: MeshHole[] } {
  const edges = buildEdgeTable(w.tris);
  const loops = boundaryLoops(w.tris, edges);
  let filled = 0;
  let added = 0;
  const unfilled: MeshHole[] = [];
  const addVertex = (x: number, y: number, z: number) => {
    w.p.push(x, y, z);
    return w.p.length / 3 - 1;
  };
  for (const loop of loops) {
    const ext = extentOf(w.p, loop.vertices);
    if (!loop.closed || ext.size > maxHoleMm || loop.vertices.length < 3) {
      unfilled.push({ vertices: loop.vertices.length, perimeterMm: 0, sizeMm: ext.size, center: ext.center });
      continue;
    }
    // La tapa recorre el borde al revés que las caras vecinas.
    const cap = triangulateLoop(w.p, [...loop.vertices].reverse(), addVertex);
    for (let i = 0; i < cap.length; i += 3) {
      w.tris.push(cap[i], cap[i + 1], cap[i + 2]);
      w.src.push(w.src[loop.triangle]);
    }
    filled++;
    added += cap.length / 3;
  }
  return { filled, added, unfilled };
}

function toMeshData(w: RepairWork, source: MeshData): MeshData {
  const remap = new Int32Array(w.p.length / 3).fill(-1);
  const pos: number[] = [];
  const idx = new Uint32Array(w.tris.length);
  for (let i = 0; i < w.tris.length; i++) {
    const v = w.tris[i];
    if (remap[v] < 0) {
      remap[v] = pos.length / 3;
      pos.push(w.p[v * 3], w.p[v * 3 + 1], w.p[v * 3 + 2]);
    }
    idx[i] = remap[v];
  }
  const positions = new Float32Array(pos);
  const out: MeshData = { positions, indices: idx, normals: computeVertexNormals(positions, idx) };
  if (source.faceColors) out.faceColors = w.src.map((t) => source.faceColors![t]);
  return out;
}

type RepairResult = { mesh: MeshData; report: MeshRepairReport };

/**
 * Repara la malla (coordenadas locales). Síncrona y determinística. No verifica con Manifold: eso lo
 * hace `repairMeshVerified`. `nesting`: opciones internas del anidamiento (solo pruebas; no se exponen en
 * `repair/index.ts` ni en MCP). Una malla limpia según el diagnóstico sale igual (`repairClean.ts`), salvo un `weldMm`
 * explícito.
 *
 * Garantía del emparejamiento de caras (`pairEdgeFan`): si emparejó alguna arista y el resultado no quedó cerrado,
 * sin aristas con más de dos caras y limpio, se repara también sin emparejar y se devuelve el mejor (`repairChoice.ts`).
 * Así el emparejamiento nunca deja una malla peor que sin él; sin aristas de más de dos caras se repara una sola vez.
 * `fanMode` (solo pruebas de la garantía): `paired` repara solo emparejando, sin el segundo intento; `plain`, solo sin
 * emparejar.
 */
export function repairMeshData(
  mesh: MeshData,
  options: MeshRepairOptions = {},
  nesting?: NestingOptions,
  fanMode: 'auto' | 'paired' | 'plain' = 'auto',
): RepairResult {
  (options.onProgress ?? (() => undefined))('repair:diagnose');
  const before = diagnoseMesh(mesh, undefined, nesting);
  // Una malla limpia no se toca (`repairClean.ts`); un `weldMm` explícito pide soldar y sigue el camino completo.
  if (before.clean && options.weldMm === undefined) return keepCleanMesh(mesh, before, options.removeTinyShells ?? false, nesting);
  return repairDiagnosed(mesh, options, nesting, fanMode, before);
}

/**
 * El camino completo aunque la malla esté limpia: lo usa `repairMeshVerified` cuando Manifold no acepta la malla limpia
 * tal cual. No se exporta en `repair/index.ts`.
 */
export function repairMeshFull(mesh: MeshData, options: MeshRepairOptions = {}): RepairResult {
  (options.onProgress ?? (() => undefined))('repair:diagnose');
  return repairDiagnosed(mesh, options, undefined, 'auto', diagnoseMesh(mesh));
}

function repairDiagnosed(
  mesh: MeshData,
  options: MeshRepairOptions,
  nesting: NestingOptions | undefined,
  fanMode: 'auto' | 'paired' | 'plain',
  before: MeshDiagnosis,
): RepairResult {
  const tolMm = coincidentFaceMm(mesh.positions);
  const attempt = (enabled: boolean) => {
    const fan: FanPairing = { tolMm, enabled, paired: 0 };
    try {
      return { result: repairOnce(mesh, options, nesting, before, fan) as RepairResult | null, fan, error: null as unknown };
    } catch (error) {
      // Solo un error del motor (p. ej. `MESH_REPAIR_EMPTY`) cuenta como intento fallido; otro error es un fallo real.
      if (!isEngineError(error)) throw error;
      return { result: null, fan, error };
    }
  };
  const paired = attempt(fanMode !== 'plain');
  if (fanMode !== 'auto' || paired.fan.paired === 0 || isPerfect(paired.result)) return unwrap(paired);
  const plain = attempt(false);
  return unwrap(chooseRepair(paired, plain, reliableVolumeMm3(before, mesh)));
}

function unwrap(a: { result: RepairResult | null; error: unknown }): RepairResult {
  if (a.result) return a.result;
  throw a.error;
}

function repairOnce(mesh: MeshData, options: MeshRepairOptions, nesting: NestingOptions | undefined, before: MeshDiagnosis, fan: FanPairing): RepairResult {
  const progress = options.onProgress ?? (() => undefined);
  const modelSize = positionsExtent(mesh.positions);
  const nudgeMm = splitNudgeMm(modelSize);
  const minArea = degenerateAreaMm2(modelSize);
  const maxHoleMm = options.maxHoleMm ?? Infinity;
  progress('repair:weld');
  // Fina en todos los vértices, gruesa solo en los de borde abierto (`repairWeld.ts`); un `weldMm` explícito, tal cual.
  const { canon, first, unique } = repairWeld(mesh.positions, mesh.indices, autoWeldMm(modelSize), options.weldMm);
  const w: RepairWork = { p: [], tris: Array.from(mesh.indices, (i) => canon[i]), src: Array.from({ length: mesh.indices.length / 3 }, (_, t) => t) };
  for (let u = 0; u < unique; u++) w.p.push(mesh.positions[first[u] * 3], mesh.positions[first[u] * 3 + 1], mesh.positions[first[u] * 3 + 2]);
  const r = {
    mergedVertices: mesh.positions.length / 3 - unique,
    removedDegenerate: 0,
    removedDuplicate: 0,
    splitVertices: 0,
    droppedFaces: 0,
    flippedFaces: 0,
    filledHoles: 0,
    addedTriangles: 0,
    removedShells: 0,
    removedTinyShells: 0,
    reorientedShells: 0,
  };
  let unfilled: MeshHole[] = [];
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    progress(`repair:clean:${pass + 1}`);
    const d = removeDegenerateAndDuplicates(w, minArea);
    r.removedDegenerate += d.degenerate;
    r.removedDuplicate += d.duplicate;
    const nm = resolveNonManifold(w, nudgeMm, fan);
    r.splitVertices += nm.split;
    r.droppedFaces += nm.dropped;
    progress(`repair:orient:${pass + 1}`);
    r.flippedFaces += orientCoherently(w);
    progress(`repair:holes:${pass + 1}`);
    const h = fillHoles(w, maxHoleMm);
    r.filledHoles += h.filled;
    r.addedTriangles += h.added;
    unfilled = h.unfilled;
    if (h.filled === 0 && nm.dropped === 0 && d.duplicate === 0) break;
  }
  progress('repair:shells');
  const s = finishShells(w, options.removeTinyShells ?? false, nesting);
  // Nunca se borra todo: sin ninguna parte, la reparación falla y la malla del objeto no cambia.
  if (w.tris.length === 0 && mesh.indices.length > 0) throw new EngineError('MESH_REPAIR_EMPTY');
  r.removedShells = s.removed;
  r.removedTinyShells = s.removedTiny;
  r.reorientedShells = s.reoriented;
  const out = toMeshData(w, mesh);
  // Sin ningún cambio (ni vértices soldados ni sueltos quitados) la malla de salida es la misma: no se diagnostica dos veces.
  const same = Object.values(r).every((v) => v === 0) && out.positions.length === mesh.positions.length;
  const after = same ? before : diagnoseMesh(out, undefined, nesting);
  // Soldar solo cambia la representación; cuenta como cambio si con eso la malla pasó a cerrar.
  const changed = before.closed !== after.closed || Object.entries(r).some(([k, v]) => k !== 'mergedVertices' && v > 0);
  return { mesh: changed ? out : mesh, report: { before: summary(before), after: summary(after), ...r, unverifiedShells: s.unverified, unfilledHoles: unfilled, changed } };
}
