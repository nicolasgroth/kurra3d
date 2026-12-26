/**
 * @file src/engine/repair/meshRepair.ts
 * @description Reparación determinística de mallas por etapas: soldar vértices (`repairWeld.ts`), quitar
 * caras degeneradas y duplicadas, separar aristas y vértices con más de dos caras, orientar las
 * normales de forma coherente, cerrar agujeros (`repairHoles.ts`: coser las grietas sin área, tapar el resto), quitar los restos
 * que no se pueden imprimir y orientar cada cáscara hacia fuera (o hacia dentro si es cavidad), en
 * `repairShells.ts`. Las tolerancias se miden contra el tamaño del modelo (`repairScale.ts`). Si no
 * queda ninguna parte lanza `MESH_REPAIR_EMPTY`. Devuelve la malla y un informe de lo hecho y de lo
 * que no se pudo; los agujeros cerrados y los triángulos agregados son los que quedan en la malla final (`holeLedger.ts`).
 * JavaScript puro y síncrono: corre en el Worker del motor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { computeVertexNormals } from '../manifoldKernel';
import { EngineError, isEngineError } from '../engineErrors';
import { diagnoseMesh, diagnosisSummary, type MeshDiagnosis, type MeshDiagnosisSummary, type MeshHole } from './meshDiagnose';
import { pairEdgeFan } from './edgeFanPairs';
import type { NestingOptions } from './nestingDefaults';
import { buildEdgeTable, heFrom, heTo } from './meshTopology';
import { chooseRepair, isPerfect, onlyOversizedHolesLeft, reliableVolumeMm3 } from './repairChoice';
import { keepCleanMesh, takesCleanPath } from './repairClean';
import { removeDegenerateAndDuplicates } from './repairDegenerate';
import { HoleLedger, NO_HOLE } from './holeLedger';
import { fillHoles } from './repairHoles';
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

export type { MeshDiagnosisSummary } from './meshDiagnose';

/** Informe de la reparación. */
export interface MeshRepairReport {
  before: MeshDiagnosisSummary;
  after: MeshDiagnosisSummary;
  mergedVertices: number;
  /** Caras colapsadas y repetidas que ya traía la malla: las tapas propias que la reparación puso y quitó no cuentan. En
   * `removedDuplicate` van también las de `removedLoose`. */
  removedDegenerate: number;
  removedDuplicate: number;
  /** Incluidas en `removedDuplicate`: no eran copias, sino caras sin volumen. Las dos de un par en sentidos opuestos, o un
   * triángulo suelto (al taparse queda así con su propia tapa). */
  removedLoose: number;
  splitVertices: number;
  /** Caras que sobraban en aristas de más de dos y que ya traía la malla (sin las tapas propias). */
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
  /** Mayor lado (mm) de cada agujero tapado triangulando; no cuenta las grietas cosidas ni las cerradas soldando. */
  cappedHoleSizesMm: number[];
  /** Agujeros que no se cerraron (más grandes que `maxHoleMm` o con borde que no forma bucle). */
  unfilledHoles: MeshHole[];
  /** Hubo algún cambio en la malla. */
  changed: boolean;
}

const MAX_PASSES = 3;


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

/**
 * Separa vértices pellizcados (un abanico por copia) y quita caras sobrantes de aristas con >2 caras. `droppedOriginal`:
 * las que ya traía la malla, sin las tapas y costuras que puso Reparar (`RepairWork.hole`).
 */
function resolveNonManifold(w: RepairWork, nudgeMm: number, fan: FanPairing): { split: number; dropped: number; droppedOriginal: number } {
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
  let droppedOriginal = 0;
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
        if ((w.hole?.[t] ?? NO_HOLE) === NO_HOLE) droppedOriginal++;
      }
    }
  }
  if (dropped > 0) compactWork(w, drop);
  return { split, dropped, droppedOriginal };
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
  const { mesh: out, report } = repairWithDiagnosis(mesh, options, nesting, fanMode);
  return { mesh: out, report };
}

/**
 * `repairMeshData` que además devuelve el diagnóstico completo de la entrada (`diagnosis`), para que el reintento de
 * `repairMeshVerified` no la vuelva a diagnosticar. No se exporta en `repair/index.ts`.
 */
export function repairWithDiagnosis(
  mesh: MeshData,
  options: MeshRepairOptions = {},
  nesting?: NestingOptions,
  fanMode: 'auto' | 'paired' | 'plain' = 'auto',
): RepairResult & { diagnosis: MeshDiagnosis } {
  (options.onProgress ?? (() => undefined))('repair:diagnose');
  const before = diagnoseMesh(mesh, undefined, nesting);
  // Una malla limpia no se toca (`repairClean.ts`); un `weldMm` explícito pide soldar y sigue el camino completo.
  const result = takesCleanPath(before, options)
    ? keepCleanMesh(mesh, before, options.removeTinyShells ?? false, nesting)
    : repairDiagnosed(mesh, options, nesting, fanMode, before);
  return { ...result, diagnosis: before };
}

/**
 * El camino completo aunque la malla esté limpia: lo usa `repairMeshVerified` cuando Manifold no acepta la malla limpia
 * tal cual, con el diagnóstico de la entrada que ya tiene (`repairWithDiagnosis`). No se exporta en `repair/index.ts`.
 */
export function repairMeshFull(mesh: MeshData, options: MeshRepairOptions, before: MeshDiagnosis): RepairResult {
  return repairDiagnosed(mesh, options, undefined, 'auto', before);
}

function repairDiagnosed(
  mesh: MeshData,
  options: MeshRepairOptions,
  nesting: NestingOptions | undefined,
  fanMode: 'auto' | 'paired' | 'plain',
  before: MeshDiagnosis,
): RepairResult {
  const fine = repairWithFan(mesh, options, nesting, fanMode, before);
  // Respaldo de la soldadura en dos tiempos (`repairWeld.ts`): si no quedó perfecta, se repara también soldando todos los
  // vértices con la tolerancia según el tamaño (como antes) y se devuelve la mejor; empatadas, la de soldadura fina. No
  // corre si lo único que falta son agujeros mayores que `maxHoleMm` (un modelo abierto a propósito): no hay qué ganar.
  const settled = isPerfect(fine.result) || onlyOversizedHolesLeft(fine.result, options.maxHoleMm ?? Infinity);
  if (options.weldMm !== undefined || fanMode !== 'auto' || settled) return unwrap(fine);
  const coarse = repairWithFan(mesh, { ...options, weldMm: autoWeldMm(positionsExtent(mesh.positions)) }, nesting, fanMode, before);
  return unwrap(chooseRepair(fine, coarse, reliableVolumeMm3(before, mesh)));
}

/** Repara emparejando caras y, si hace falta, también sin emparejar (ver la garantía en `repairMeshData`). */
function repairWithFan(
  mesh: MeshData,
  options: MeshRepairOptions,
  nesting: NestingOptions | undefined,
  fanMode: 'auto' | 'paired' | 'plain',
  before: MeshDiagnosis,
): { result: RepairResult | null; error: unknown } {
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
  if (fanMode !== 'auto' || paired.fan.paired === 0 || isPerfect(paired.result)) return paired;
  const plain = attempt(false);
  return chooseRepair(paired, plain, reliableVolumeMm3(before, mesh));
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
  const nT = mesh.indices.length / 3;
  const w: RepairWork = { p: [], tris: Array.from(mesh.indices, (i) => canon[i]), src: Array.from({ length: nT }, (_, t) => t), hole: new Array<number>(nT).fill(NO_HOLE) };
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
  // `r` cuenta todo lo hecho (decide `same` y `changed`, como siempre); el informe dice los agujeros que quedaron cerrados
  // en la malla final (`ledger.tally`) y las caras quitadas que ya traía la original (`fromSource`), no las tapas propias.
  const fromSource = { degenerate: 0, duplicate: 0, loose: 0, dropped: 0 };
  const clean = () => {
    const d = removeDegenerateAndDuplicates(w, minArea);
    r.removedDegenerate += d.degenerate;
    r.removedDuplicate += d.duplicate;
    fromSource.degenerate += d.original.degenerate;
    fromSource.duplicate += d.original.duplicate;
    fromSource.loose += d.original.loose;
    return d;
  };
  const ledger = new HoleLedger();
  const holes = () => {
    const h = fillHoles(w, maxHoleMm, fan.tolMm, ledger);
    r.filledHoles += h.filled;
    r.addedTriangles += h.added;
    unfilled = h.unfilled;
    return h;
  };
  let settled = false;
  for (let pass = 0; pass < MAX_PASSES && !settled; pass++) {
    progress(`repair:clean:${pass + 1}`);
    const d = clean();
    const nm = resolveNonManifold(w, nudgeMm, fan);
    r.splitVertices += nm.split;
    r.droppedFaces += nm.dropped;
    fromSource.dropped += nm.droppedOriginal;
    progress(`repair:orient:${pass + 1}`);
    r.flippedFaces += orientCoherently(w);
    progress(`repair:holes:${pass + 1}`);
    const h = holes();
    settled = h.filled === 0 && nm.dropped === 0 && d.duplicate === 0;
  }
  // El bucle no termina en una pasada que cerró agujeros sin revisar lo que dejó: se revisa una vez más y, si la revisión
  // quitó caras (abriendo agujeros), se cierran de nuevo.
  if (!settled) {
    const d = clean();
    if (d.degenerate + d.duplicate > 0) holes();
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
  const kept = ledger.tally(w);
  const report: MeshRepairReport = {
    before: diagnosisSummary(before),
    after: diagnosisSummary(after),
    ...r,
    removedDegenerate: fromSource.degenerate,
    removedDuplicate: fromSource.duplicate,
    removedLoose: fromSource.loose,
    droppedFaces: fromSource.dropped,
    filledHoles: kept.filled,
    addedTriangles: kept.added,
    unverifiedShells: s.unverified,
    cappedHoleSizesMm: kept.cappedSizesMm,
    unfilledHoles: unfilled,
    changed,
  };
  return { mesh: changed ? out : mesh, report };
}
