/**
 * @file src/engine/zones/zoneLeafRefine.ts
 * @description Lleva la frontera de una rama (hoja) a su unión con el cuerpo, como un plano. Los lazos de nivel de la
 * distancia desde la raíz quedan inclinados en las extremidades (en el muñeco, la pierna llegaba de z 0 a 63 y el brazo
 * se llevaba parte del torso), así que se mide desde la punta de la rama: los centros de sus lazos de nivel dan el eje
 * de la rama (sigue los codos), y en cada punto del eje se mide la sección plana perpendicular (`zoneSection.ts`).
 * Recorriendo desde la punta (desde el 40 % de la distancia de la fusión) hacia el cuerpo (hasta 1,6 veces
 * ella), la unión es la última sección de la rama antes del salto al cuerpo (`findJunction`). En cada punto se
 * busca la inclinación de la sección cerrada más corta con un paso grueso, y en la unión con todos (`tighten`); el
 * plano final se corre un cuarto de radio hacia la punta, para no cortar el acuerdo con el cuerpo. La zona es la parte conexa del lado de la punta. Si algo no cuadra, devuelve
 * `null` y se conserva la hoja tal cual. También la búsqueda del estrechamiento (codo, rodilla) para «Volver a
 * dividir».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { geodesicDistances, levelPerimeters } from './zoneGeodesic';
import { dot3, normalize3, type Plane } from './zoneLinalg';
import { planeSection, SectionScratch, type PlaneSection } from './zoneSection';
import { orderByKey } from './zoneSort';
import type { ZoneTopology } from './zoneTopology';

/** Niveles que se recorren en cada búsqueda. */
const LEVELS = 48;
/** Cuánto más allá de la fusión se busca la unión (veces la distancia de la fusión). */
const BEYOND_FUSION = 1.6;
/** Hasta dónde se mide la distancia desde la punta (más allá del último nivel, para que sus triángulos estén completos). */
const MEASURE_BEYOND = 1.75;
/** Hasta dónde hacia la punta: el 40 % de la distancia de la fusión. */
const TOWARD_TIP = 0.4;
/** Niveles a cada lado para estimar la dirección del eje. */
const AXIS_SPAN = 3;
/** Pasos de inclinación al buscar la sección más corta (grados) y cuánto puede alejarse del eje estimado. */
const TILT_STEPS_DEG = [16, 8, 4];
/** En el recorrido basta un paso (se afina con todos solo en la unión encontrada: es lo que más cuesta). */
const WALK_TILT_STEPS_DEG = [10];
const MAX_TILT_DEG = 40;
/** Una sección que dobla a la más corta vista desde la punta es el cuerpo. */
const BODY_JUMP = 2;
/** Un lazo de nivel que crece 2,5 veces es el cuerpo aunque la sección no cambie (rama sobre una cara plana). */
const LOOP_JUMP = 2.5;
/** Si la sección crece así respecto de la más corta sin un salto, la rama no tiene una unión clara. */
const NO_JUNCTION_GROWTH = 3;
/** Niveles seguidos sin sección cerrada que indican que el eje ya está sobre el cuerpo. */
const UNMEASURED_BODY = 4;
/** Una sección hasta un 20 % sobre la más corta sigue siendo de la rama. */
const BRANCH_SLACK = 1.2;

export interface RefinedLeaf {
  triangles: number[];
  plane: Plane;
}

const meanDist = (topo: ZoneTopology, d: Float64Array, t: number) =>
  (d[topo.indices[3 * t]] + d[topo.indices[3 * t + 1]] + d[topo.indices[3 * t + 2]]) / 3;

/** Triángulos conexos (por aristas) desde `seeds` que cumplen `inside`. */
export function floodTriangles(topo: ZoneTopology, seeds: Iterable<number>, inside: (t: number) => boolean): number[] {
  const seen = new Uint8Array(topo.triangleCount);
  const out: number[] = [];
  for (const s of seeds) {
    if (seen[s] || !inside(s)) continue;
    seen[s] = 1;
    out.push(s);
  }
  for (let head = 0; head < out.length; head++) {
    const t = out[head];
    for (let e = 0; e < 3; e++) {
      const u = topo.triNbr[3 * t + e];
      if (u >= 0 && !seen[u] && inside(u)) {
        seen[u] = 1;
        out.push(u);
      }
    }
  }
  return out;
}

export const planeSide = (topo: ZoneTopology, plane: Plane, t: number) =>
  plane.normal[0] * topo.triCentroid[3 * t] + plane.normal[1] * topo.triCentroid[3 * t + 1] + plane.normal[2] * topo.triCentroid[3 * t + 2] - plane.offset;

/**
 * Eje de una rama medido con un campo de distancia: triángulos ordenados por distancia (para tomar una franja de
 * niveles sin recorrer toda la malla), largo y centro de cada lazo de nivel y la dirección del eje en cada uno.
 */
class BranchAxis {
  readonly sorted: Int32Array;
  readonly sortedDist: Float64Array;
  readonly perimeters: Float64Array;
  readonly centers: Float64Array;

  constructor(private readonly topo: ZoneTopology, d: Float64Array, tris: ArrayLike<number>, readonly levels: readonly number[]) {
    const n = tris.length;
    const keys = new Float64Array(n);
    for (let i = 0; i < n; i++) keys[i] = meanDist(topo, d, tris[i]);
    const order = orderByKey(keys);
    this.sorted = new Int32Array(n);
    this.sortedDist = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      this.sorted[k] = tris[order[k]];
      this.sortedDist[k] = keys[order[k]];
    }
    this.centers = new Float64Array(3 * levels.length);
    this.perimeters = levelPerimeters(topo, d, levels, this.sorted, this.centers);
  }

  center(i: number): Vec3 | null {
    const c: Vec3 = [this.centers[3 * i], this.centers[3 * i + 1], this.centers[3 * i + 2]];
    return Number.isNaN(c[0]) ? null : c;
  }

  /** Dirección del eje en el nivel `i`, hacia los niveles menores. */
  direction(i: number): Vec3 | null {
    const n = this.levels.length;
    let lo = Math.max(0, i - AXIS_SPAN);
    let hi = Math.min(n - 1, i + AXIS_SPAN);
    while (lo < i && !this.center(lo)) lo++;
    while (hi > i && !this.center(hi)) hi--;
    const a = this.center(lo);
    const b = this.center(hi);
    if (!a || !b || lo === hi) return null;
    const v: Vec3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    return Math.hypot(v[0], v[1], v[2]) > 1e-9 ? normalize3(v) : null;
  }

  /** Triángulos con distancia media en [level − w, level + w]. */
  band(level: number, w: number): Int32Array {
    return this.sorted.subarray(lowerBound(this.sortedDist, level - w), lowerBound(this.sortedDist, level + w));
  }
}

function lowerBound(a: Float64Array, x: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] < x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/** Ancho de la franja de triángulos para medir una sección en el nivel `i`: dos radios del lazo, y al menos 3 niveles. */
function bandWidth(axis: BranchAxis, i: number): number {
  const step = axis.levels.length > 1 ? axis.levels[1] - axis.levels[0] : 1;
  return Math.max(axis.perimeters[i] / Math.PI, 3 * step);
}

interface AxisSection {
  /** Nivel del eje donde se midió. */
  index: number;
  section: PlaneSection;
  normal: Vec3;
  center: Vec3;
}

/** `normal` inclinado `a`° y `b`° en dos ejes perpendiculares a él. */
function tilt(normal: Vec3, a: number, b: number): Vec3 {
  const helper: Vec3 = Math.abs(normal[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = normalize3([
    normal[1] * helper[2] - normal[2] * helper[1],
    normal[2] * helper[0] - normal[0] * helper[2],
    normal[0] * helper[1] - normal[1] * helper[0],
  ]);
  const v: Vec3 = [normal[1] * u[2] - normal[2] * u[1], normal[2] * u[0] - normal[0] * u[2], normal[0] * u[1] - normal[1] * u[0]];
  const ta = Math.tan((a * Math.PI) / 180);
  const tb = Math.tan((b * Math.PI) / 180);
  return normalize3([normal[0] + ta * u[0] + tb * v[0], normal[1] + ta * u[1] + tb * v[1], normal[2] + ta * u[2] + tb * v[2]]);
}

/**
 * Sección más corta por el centro del lazo del nivel `i`: parte de la mejor entre la perpendicular al eje y la
 * dirección de la sección anterior (`prior`), y se inclina de a pasos de `TILT_STEPS_DEG` mientras acorte (hasta
 * `MAX_TILT_DEG` de alguna de las dos). En un tubo da la sección recta aunque el eje estimado venga torcido.
 */
function sectionAt(
  topo: ZoneTopology,
  axis: BranchAxis,
  i: number,
  scratch: SectionScratch,
  prior?: Vec3,
  steps: readonly number[] = TILT_STEPS_DEG,
): AxisSection | null {
  const center = axis.center(i);
  const start = axis.direction(i);
  if (!center || !start) return null;
  const tris = axis.band(axis.levels[i], bandWidth(axis, i));
  const measure = (n: Vec3) => {
    const s = planeSection(topo, tris, { normal: n, offset: dot3(n, center) }, center, scratch);
    return s && s.closed ? s : null;
  };
  let normal = start;
  let section = measure(normal);
  // La dirección de la sección anterior sigue la rama donde los centros de los lazos se desvían (cerca del cuerpo).
  const fromPrior = prior ? measure(prior) : null;
  if (prior && fromPrior && (!section || fromPrior.perimeter < section.perimeter)) {
    normal = prior;
    section = fromPrior;
  }
  if (!section) return null;
  const minCos = Math.cos((MAX_TILT_DEG * Math.PI) / 180);
  for (const step of steps) {
    for (let round = 0; round < 3; round++) {
      let moved = false;
      for (const [a, b] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const n = tilt(normal, a, b);
        if (Math.abs(dot3(n, start)) < minCos && (!prior || Math.abs(dot3(n, prior)) < minCos)) continue;
        const s = measure(n);
        if (s && s.perimeter < section.perimeter - 1e-9) {
          section = s;
          normal = n;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }
  return { index: i, section, normal, center };
}

/**
 * Recorre desde la punta: la unión es la última sección «de rama» (hasta un 20 % sobre la más corta de los dos radios
 * anteriores) antes de la primera que dobla a esa más corta (el cuerpo). Un estrechamiento dentro de la rama (codo) no
 * la corta: pasados dos radios, la ventana ya no lo ve. También es el cuerpo un lazo de nivel que crece 2,5 veces o
 * varios niveles seguidos sin sección cerrada (la rama sale de una cara plana). `null` si no hay un salto claro.
 */
function findJunction(topo: ZoneTopology, axis: BranchAxis, scratch: SectionScratch): AxisSection | null {
  const seen: Array<{ level: number; perimeter: number; loop: number }> = [];
  let junction: AxisSection | null = null;
  let prior: Vec3 | undefined;
  let last = 0;
  let unmeasured = 0;
  let minSeen = Infinity;
  for (let i = 0; i < axis.levels.length; i++) {
    const level = axis.levels[i];
    const loop = axis.perimeters[i];
    let windowMin = Infinity;
    let loopMin = loop;
    for (let k = seen.length - 1; k >= 0 && level - seen[k].level <= Math.max(seen[k].perimeter, seen[seen.length - 1].perimeter) / Math.PI; k--) {
      windowMin = Math.min(windowMin, seen[k].perimeter);
      loopMin = Math.min(loopMin, seen[k].loop);
    }
    if (junction && loop > LOOP_JUMP * loopMin) return tighten(topo, axis, junction, scratch);
    const s = sectionAt(topo, axis, i, scratch, prior, WALK_TILT_STEPS_DEG);
    if (!s) {
      // Sin sección cerrada por varios niveles seguidos: el eje ya está sobre el cuerpo (una cara plana).
      if (junction && ++unmeasured >= UNMEASURED_BODY) return tighten(topo, axis, junction, scratch);
      continue;
    }
    unmeasured = 0;
    prior = dot3(s.normal, axis.direction(i) ?? s.normal) < 0 ? [-s.normal[0], -s.normal[1], -s.normal[2]] : s.normal;
    const p = s.section.perimeter;
    windowMin = Math.min(windowMin, p);
    if (junction && p > BODY_JUMP * windowMin) return tighten(topo, axis, junction, scratch);
    // Creció más del triple sin un salto claro (un cono, una capa): no hay unión que buscar.
    if (p > NO_JUNCTION_GROWTH * minSeen) return null;
    minSeen = Math.min(minSeen, p);
    if (p <= BRANCH_SLACK * windowMin) junction = s;
    seen.push({ level, perimeter: p, loop });
    last = p;
  }
  return junction && last >= 1.5 * junction.section.perimeter ? tighten(topo, axis, junction, scratch) : null;
}

/** La sección de la unión con la búsqueda de inclinación completa, partiendo de la del recorrido. */
function tighten(topo: ZoneTopology, axis: BranchAxis, found: AxisSection, scratch: SectionScratch): AxisSection {
  const fine = sectionAt(topo, axis, found.index, scratch, found.normal);
  return fine && fine.section.perimeter <= found.section.perimeter ? fine : found;
}

export interface RefineLeafInput {
  /** Triángulos de la hoja (de la detección por persistencia). */
  leafTris: readonly number[];
  /** Vértice de la punta. */
  tip: number;
  /** Vértices por donde se puede medir (el cuerpo suelto o la zona que se vuelve a dividir). */
  allowedVertices: Uint8Array;
  /** Triángulos que la zona puede tomar. */
  allowedTriangle: (t: number) => boolean;
  /** Área del conjunto permitido: una zona que se lleve más de la mitad no es una rama. */
  allowedArea: number;
}

/** Triángulos permitidos con sus tres vértices alcanzados, en orden de índice (se recorren solo los vértices alcanzados). */
function reachedTriangles(topo: ZoneTopology, g: Float64Array, allowed: (t: number) => boolean): Int32Array {
  const I = topo.indices;
  let out = new Int32Array(1024);
  let n = 0;
  for (let v = 0; v < topo.vertexCount; v++) {
    if (g[v] === Infinity) continue;
    for (let k = topo.vtStart[v]; k < topo.vtStart[v + 1]; k++) {
      const t = topo.vtTri[k];
      // Cada triángulo se visita una vez: desde su primer vértice.
      if (I[3 * t] !== v || g[I[3 * t + 1]] === Infinity || g[I[3 * t + 2]] === Infinity || !allowed(t)) continue;
      if (n === out.length) {
        const grown = new Int32Array(2 * n);
        grown.set(out);
        out = grown;
      }
      out[n++] = t;
    }
  }
  return out.subarray(0, n).sort();
}

/** Frontera plana de una rama en su unión con el cuerpo; `null` si no se encuentra una clara. */
export function refineLeaf(topo: ZoneTopology, input: RefineLeafInput, scratch = new SectionScratch(topo)): RefinedLeaf | null {
  const inLeaf = new Uint8Array(topo.triangleCount);
  for (const t of input.leafTris) inLeaf[t] = 1;
  const boundary = new Set<number>();
  for (const t of input.leafTris) {
    for (let e = 0; e < 3; e++) {
      const u = topo.triNbr[3 * t + e];
      if (u < 0 || inLeaf[u]) continue;
      boundary.add(topo.indices[3 * t + e]);
      boundary.add(topo.indices[3 * t + ((e + 1) % 3)]);
    }
  }
  if (boundary.size === 0) return null;
  const g = geodesicDistances(topo, [input.tip], {
    allowed: input.allowedVertices,
    until: { vertices: [...boundary].filter((v) => input.allowedVertices[v]), beyond: (d) => MEASURE_BEYOND * d },
  });
  let fusion = 0;
  for (const v of boundary) if (Number.isFinite(g[v]) && g[v] > fusion) fusion = g[v];
  if (!(fusion > 0)) return null;
  const levels = Array.from({ length: LEVELS }, (_, i) => fusion * (TOWARD_TIP + ((BEYOND_FUSION - TOWARD_TIP) * i) / (LEVELS - 1)));
  const reached = reachedTriangles(topo, g, input.allowedTriangle);
  const axis = new BranchAxis(topo, g, reached, levels);
  const found = findJunction(topo, axis, scratch);
  if (!found) return null;
  const radius = found.section.perimeter / (2 * Math.PI);
  const P = topo.positions;
  const tipPos: Vec3 = [P[3 * input.tip], P[3 * input.tip + 1], P[3 * input.tip + 2]];
  let n = found.normal;
  if (dot3(n, tipPos) < dot3(n, found.center)) n = [-n[0], -n[1], -n[2]];
  const plane: Plane = { normal: n, offset: dot3(n, found.center) + 0.25 * radius };
  if (dot3(n, tipPos) <= plane.offset) return null;
  const seeds: number[] = [];
  for (let k = topo.vtStart[input.tip]; k < topo.vtStart[input.tip + 1]; k++) seeds.push(topo.vtTri[k]);
  const triangles = floodTriangles(topo, seeds, (t) => input.allowedTriangle(t) && planeSide(topo, plane, t) > 0);
  let area = 0;
  for (const t of triangles) area += topo.triArea[t];
  if (triangles.length === 0 || area > 0.5 * input.allowedArea) return null;
  return { triangles, plane };
}

export interface NarrowingResult {
  /** Plano del estrechamiento, o el motivo por el que no hay. */
  plane: Plane | null;
  reason?: 'compact' | 'no-narrowing';
}

/**
 * Estrechamiento de una zona (codo, rodilla, muñeca): secciones perpendiculares al eje de la distancia desde su
 * frontera, la más corta entre el 25 % y el 75 % del largo de la zona (el medio del tramo más corto). Compacta
 * (largo < 1,5 × ancho) o sin una sección claramente más corta (menos del 8 % bajo la mediana): sin plano.
 */
export function findNarrowing(topo: ZoneTopology, fromBoundary: Float64Array, zoneTris: readonly number[]): NarrowingResult {
  let length = 0;
  for (const t of zoneTris) {
    for (let k = 0; k < 3; k++) {
      const d = fromBoundary[topo.indices[3 * t + k]];
      if (Number.isFinite(d) && d > length) length = d;
    }
  }
  if (!(length > 0)) return { plane: null, reason: 'compact' };
  const levels = Array.from({ length: LEVELS }, (_, i) => length * (0.25 + (0.5 * i) / (LEVELS - 1)));
  const axis = new BranchAxis(topo, fromBoundary, zoneTris.filter((t) => Number.isFinite(meanDist(topo, fromBoundary, t))), levels);
  const scratch = new SectionScratch(topo);
  const sections = levels.map((_, i) => sectionAt(topo, axis, i, scratch));
  const perimeters = sections.map((s) => s?.section.perimeter ?? 0);
  const valid = perimeters.filter((p) => p > 0).sort((a, b) => a - b);
  if (valid.length === 0) return { plane: null, reason: 'compact' };
  const median = valid[Math.floor(valid.length / 2)];
  if (length < 1.5 * (median / Math.PI)) return { plane: null, reason: 'compact' };
  let at = -1;
  for (let i = 0; i < perimeters.length; i++) if (perimeters[i] > 0 && (at < 0 || perimeters[i] < perimeters[at])) at = i;
  if (at < 0 || perimeters[at] > 0.92 * median) return { plane: null, reason: 'no-narrowing' };
  // El medio del tramo de secciones a menos de un 3 % de la más corta.
  let lo = at;
  let hi = at;
  while (lo > 0 && perimeters[lo - 1] > 0 && perimeters[lo - 1] <= perimeters[at] * 1.03) lo--;
  while (hi < perimeters.length - 1 && perimeters[hi + 1] > 0 && perimeters[hi + 1] <= perimeters[at] * 1.03) hi++;
  const mid = sections[Math.round((lo + hi) / 2)] ?? sections[at]!;
  return { plane: { normal: mid.normal, offset: dot3(mid.normal, mid.center) } };
}
