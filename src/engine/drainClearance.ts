/**
 * @file src/engine/drainClearance.ts
 * @description ¿El orificio de drenaje atraviesa solo la pared, o se lleva una pata, un tallo o un cuello macizo? El
 * hueco nunca entra en una parte más angosta que dos paredes, y justo encima de ella es donde queda más bajo: ahí iría
 * el orificio, y si es más ancho que esa parte, la corta.
 * Se mira por columnas verticales (marco de impresión, Z = altura sobre la cama). En cada columna, lo macizo que hay bajo
 * el hueco es pared hasta el espesor pedido visto en vertical (espesor ÷ inclinación de su cara); lo que pasa de ahí
 * sobra: es de una parte maciza.
 * - `drainStart`: desde dónde perforar, o que no se puede porque atravesaría una parte maciza, aunque sea angosta. Un
 *   saliente de menos de 3/4 de espesor cuenta como pared. Lo que queda alrededor lo mira `drainSections.ts`.
 * - `FloorMap`: mapa del piso del hueco con la distancia de cada punto a lo que no se puede perforar; de ahí salen los
 *   otros lugares para el orificio.
 * Geometría pura sobre las mallas, sin booleanos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Mesh } from 'manifold-3d';
import { noiseAreaMm2, type Pt, type Spot } from './drainSpot';

/** Separación buscada entre las columnas del círculo del orificio (mm), y cuántas por lado como mínimo y máximo. */
const DISC_CELL_MM = 0.25;
const MIN_DISC_CELLS = 24;
const MAX_DISC_CELLS = 240;
/**
 * Mapa del piso: columnas en su lado mayor como mínimo; si así quedan muy separadas (piezas grandes, o largas y angostas),
 * se juntan hasta `FLOOR_CELL_MM` mientras el mapa no pase de `MAX_FLOOR_COLUMNS`.
 */
const FLOOR_CELLS = 96;
const FLOOR_CELL_MM = 0.6;
const MAX_FLOOR_COLUMNS = 30_000;
/** Cuánto más de lo que dice el mapa puede medir el radio libre, en celdas. */
const FREE_SLACK_CELLS = 1.5;
/**
 * Lo que puede sobrar en una columna, en espesores. En piezas sin partes macizas (cajas, conos, esferas y prismas, de pie
 * y girados) sobra hasta 0,57 por lo aproximado de la cuenta; una pata de un espesor de largo ya da 1.
 */
const MAX_EXTRA_WALLS = 0.75;
/** Un tramo aparte más delgado que esta fracción del espesor es ruido, y también lo es esa diferencia en la altura del piso. */
const SLIVER_WALLS = 0.1;
/**
 * Sección desde la que una parte maciza cuenta (mm²): menos es ruido de la rejilla y no se podría imprimir. En un orificio
 * muy angosto, esta fracción del suyo.
 */
const MIN_PART_MM2 = 0.5;
const MIN_PART_OF_BORE = 0.25;
/** Aire mínimo (mm) bajo la pared para terminar ahí el orificio sin tocar la parte de abajo. */
const MIN_AIR_MM = 0.2;
/** Fracción de columnas ilegibles (rozan una arista) desde la que no se puede decidir. */
const MAX_UNREAD = 0.05;
/** Inclinación mínima de una cara al medir la pared en vertical: más empinada cuenta como esta (4 veces el espesor). */
const MIN_FACE_SLOPE = 0.25;
/** Inclinación mínima de la cara del hueco para que sea piso (seno del ángulo con la vertical): más empinada es una pared. */
const MIN_FLOOR_SLOPE = 0.4;
/** Corrimiento de las columnas (fracción de celda) para que no caigan justo sobre aristas de piezas alineadas. */
const SHIFT = [0.4871, 0.5113] as const;

/** Rejilla de columnas en planta. */
interface Grid { x0: number; y0: number; step: number; nx: number; ny: number }
/** Cruces de cada columna con la malla: altura y componente vertical de la normal, de a pares. */
type Crossings = Array<number[] | undefined>;

const columnAt = (g: Grid, i: number, j: number): Pt => [g.x0 + (i + SHIFT[0]) * g.step, g.y0 + (j + SHIFT[1]) * g.step];

/** Cruces de las columnas de `g` con la malla (cada triángulo, sobre las columnas que cubre su caja). */
function crossingsOf(mesh: Mesh, g: Grid): Crossings {
  const out: Crossings = new Array(g.nx * g.ny);
  const { vertProperties: P, triVerts: T, numProp } = mesh;
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * numProp, b = T[t + 1] * numProp, c = T[t + 2] * numProp;
    const x0 = Math.min(P[a], P[b], P[c]), x1 = Math.max(P[a], P[b], P[c]);
    const y0 = Math.min(P[a + 1], P[b + 1], P[c + 1]), y1 = Math.max(P[a + 1], P[b + 1], P[c + 1]);
    const i0 = Math.max(0, Math.ceil((x0 - g.x0) / g.step - SHIFT[0])), i1 = Math.min(g.nx - 1, Math.floor((x1 - g.x0) / g.step - SHIFT[0]));
    const j0 = Math.max(0, Math.ceil((y0 - g.y0) / g.step - SHIFT[1])), j1 = Math.min(g.ny - 1, Math.floor((y1 - g.y0) / g.step - SHIFT[1]));
    if (i0 > i1 || j0 > j1) continue;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nz = ux * vy - uy * vx;
    if (nz === 0) continue;
    const slope = nz / Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, nz);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const [px, py] = columnAt(g, i, j);
        const s = ((px - P[a]) * vy - (py - P[a + 1]) * vx) / nz;
        const r = (ux * (py - P[a + 1]) - uy * (px - P[a])) / nz;
        if (s < 0 || r < 0 || s + r > 1) continue;
        (out[j * g.nx + i] ??= []).push(P[a + 2] + s * uz + r * vz, slope);
      }
    }
  }
  return out;
}

/** Pares (altura, inclinación) de una columna, de arriba hacia abajo. */
function fromTop(column: readonly number[]): Pt[] {
  const list: Pt[] = [];
  for (let k = 0; k < column.length; k += 2) list.push([column[k], column[k + 1]]);
  return list.sort((p, q) => q[0] - p[0]);
}

/** Lo que hay en una columna bajo el hueco. */
interface Below {
  /** Lo macizo que sobra además de la pared (mm). */
  extraMm: number;
  /** Altura donde termina la pared del hueco; `Infinity` si la columna no la cruza. */
  exitZ: number;
  /** Altura de la primera parte aparte, con aire entre medio (un travesaño, una placa); `-Infinity` si no hay. */
  nextZ: number;
}

/**
 * Lo macizo bajo `topZ` en la columna: solo el tramo que parte en el hueco puede ser su pared. `floorZ`: altura del fondo
 * del hueco en el orificio; donde el orificio parte dentro de una pared lateral se mide desde ahí, porque lo que entra en
 * el hueco no es pared atravesada. `null` si los cruces no cuadran (la columna rozó una arista): no dice nada.
 */
function solidBelow(column: readonly number[] | undefined, topZ: number, floorZ: number, wallMm: number): Below | null {
  const out: Below = { extraMm: 0, exitZ: Infinity, nextZ: -Infinity };
  let depth = 0;
  let enterZ = 0, enterSlope = 1;
  for (const [z, slope] of fromTop(column ?? [])) {
    const before = depth;
    // Bajando, se entra al sólido por una cara que mira hacia arriba y se sale por una que mira hacia abajo.
    depth += slope > 0 ? 1 : -1;
    if (before <= 0 && depth > 0) [enterZ, enterSlope] = [z, slope];
    if (before <= 0 || depth > 0 || z >= topZ) continue;
    const startsInside = enterZ > topZ;
    // Si parte dentro del material, manda la cara de salida, paralela a la del hueco.
    const tilt = Math.max(MIN_FACE_SLOPE, startsInside ? -slope : Math.min(enterSlope, -slope));
    const run = Math.max(0, (startsInside ? floorZ : enterZ) - z);
    const sliver = SLIVER_WALLS * wallMm;
    if (startsInside || enterZ >= floorZ - sliver) {
      out.extraMm += Math.max(0, run - wallMm / tilt);
      out.exitZ = z;
    } else if (run > sliver) {
      out.nextZ = Math.max(out.nextZ, enterZ);
    }
  }
  return depth === 0 ? out : null;
}

/** Rejilla de columnas que cubre el círculo del orificio. */
function discGrid(at: Pt, r: number): Grid {
  const n = Math.min(MAX_DISC_CELLS, Math.max(MIN_DISC_CELLS, Math.ceil((2 * r) / DISC_CELL_MM)));
  return { x0: at[0] - r, y0: at[1] - r, step: (2 * r) / n, nx: n, ny: n };
}

/** Altura más baja del hueco dentro del círculo: la de sus vértices ahí y la de las columnas. `Infinity` si no hay hueco. */
export function lowestInDisc(cavity: Mesh, at: Pt, radiusMm: number): number {
  const { vertProperties: P, numProp } = cavity;
  let low = Infinity;
  for (let v = 0; v < P.length; v += numProp) if (P[v + 2] < low && Math.hypot(P[v] - at[0], P[v + 1] - at[1]) <= radiusMm) low = P[v + 2];
  const g = discGrid(at, radiusMm);
  crossingsOf(cavity, g).forEach((column, k) => {
    const [x, y] = columnAt(g, k % g.nx, Math.floor(k / g.nx));
    if (column && Math.hypot(x - at[0], y - at[1]) <= radiusMm) for (let c = 0; c < column.length; c += 2) low = Math.min(low, column[c]);
  });
  return low;
}

/** Zonas conectadas (por sus lados) de las celdas marcadas de una rejilla de `nx` columnas. Desmarca lo que recorre. */
function patchesOf(marked: Uint8Array, nx: number): number[][] {
  const out: number[][] = [];
  for (let start = 0; start < marked.length; start++) {
    if (!marked[start]) continue;
    const cells = [start];
    marked[start] = 0;
    for (let k = 0; k < cells.length; k++) {
      const c = cells[k], i = c % nx;
      for (const next of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) {
        if (!marked[next]) continue;
        marked[next] = 0;
        cells.push(next);
      }
    }
    out.push(cells);
  }
  return out;
}

/**
 * Altura desde donde perforar hacia arriba sin llevarse nada más que la pared: `-Infinity` si debajo no hay otra parte, o
 * una altura en el aire que la separa de ella. `null` si no se puede: una zona conectada de columnas donde sobra bastante.
 * Se mira la zona y no el promedio del círculo, porque una pata angosta pesa poco en un orificio ancho y se corta igual.
 * `body`: la pieza ya ahuecada, en el marco de impresión.
 */
export function drainStart(body: Mesh, { at, floorZ, topZ }: Spot, r: number, wallMm: number): number | null {
  const g = discGrid(at, r);
  const n = g.nx;
  const columns = crossingsOf(body, g);
  const solidPart = new Uint8Array(n * n);
  const apart = new Uint8Array(n * n);
  let total = 0, unread = 0;
  let exitZ = Infinity, nextZ = -Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [x, y] = columnAt(g, i, j);
      if (Math.hypot(x - at[0], y - at[1]) > r) continue;
      total++;
      const below = solidBelow(columns[j * n + i], topZ, floorZ, wallMm);
      if (!below) {
        unread++;
        continue;
      }
      if (below.extraMm > MAX_EXTRA_WALLS * wallMm) solidPart[j * n + i] = 1;
      if (below.nextZ > -Infinity) apart[j * n + i] = 1;
      exitZ = Math.min(exitZ, below.exitZ);
      nextZ = Math.max(nextZ, below.nextZ);
    }
  }
  // Ante la duda (columnas que no se pudieron leer), no se perfora ahí.
  const minPart = Math.min(MIN_PART_MM2, MIN_PART_OF_BORE * Math.PI * r * r);
  const isPart = (marked: Uint8Array) => patchesOf(marked, n).some((cells) => cells.length * g.step ** 2 >= minPart);
  if (unread > MAX_UNREAD * total || isPart(solidPart)) return null;
  if (!isPart(apart)) return -Infinity;
  return exitZ - nextZ >= MIN_AIR_MM ? (exitZ + nextZ) / 2 : null;
}

/** Un punto del piso del hueco donde podría ir el orificio. */
export interface FloorSpot {
  at: Pt;
  /** Altura del piso ahí. */
  floorZ: number;
  /** Radio libre alrededor (mm): hasta el borde del piso o lo primero que no se puede perforar. */
  freeMm: number;
}

/** Piso de un hueco por columnas. `body` y `cavity` en el marco de impresión; `box`: la caja del hueco. */
export class FloorMap {
  private readonly grid: Grid | null;
  /** Altura del piso que se puede perforar en cada columna; `Infinity` si no se puede y `NaN` si no se sabe. */
  private readonly floorZ: Float64Array;
  private readonly known = new Map<number, readonly FloorSpot[]>();

  constructor(body: Mesh, readonly cavity: Mesh, box: { min: ArrayLike<number>; max: ArrayLike<number> }, wallMm: number) {
    const width = box.max[0] - box.min[0], depth = box.max[1] - box.min[1];
    const step = Math.min(Math.max(width, depth) / FLOOR_CELLS, Math.max(FLOOR_CELL_MM, Math.sqrt((width * depth) / MAX_FLOOR_COLUMNS)));
    // Con una columna de margen por lado: fuera de la caja no hay piso.
    this.grid = step > 0
      ? { x0: box.min[0] - step, y0: box.min[1] - step, step, nx: Math.ceil(width / step) + 2, ny: Math.ceil(depth / step) + 2 }
      : null;
    this.floorZ = this.grid ? this.read(body, this.grid, wallMm) : new Float64Array(0);
  }

  private read(body: Mesh, g: Grid, wallMm: number): Float64Array {
    const inside = crossingsOf(this.cavity, g), through = crossingsOf(body, g);
    const out = new Float64Array(g.nx * g.ny).fill(Infinity);
    const empty = new Uint8Array(out.length);
    for (let k = 0; k < out.length; k++) {
      const column = inside[k];
      if (!column) {
        empty[k] = 1;
        continue;
      }
      const [lowZ, slope] = fromTop(column).at(-1)!;
      // Las paredes empinadas del hueco no son piso: un orificio ahí saldría por el costado.
      if (-slope < MIN_FLOOR_SLOPE) continue;
      // Apenas sobre el piso: lo macizo se mide desde la cara del hueco.
      const below = solidBelow(through[k], lowZ + 1e-3, lowZ, wallMm);
      if (!below) out[k] = NaN;
      else if (below.extraMm <= MAX_EXTRA_WALLS * wallMm) out[k] = lowZ;
    }
    // Las columnitas de ruido entre el piso y el techo de un hueco muy bajo no estorban.
    for (const cells of patchesOf(empty, g.nx)) if (cells.length * g.step ** 2 < noiseAreaMm2(wallMm)) for (const k of cells) out[k] = NaN;
    return out;
  }

  /** Cuánto más (mm) de lo que dice `freeMm` puede haber. */
  get slackMm(): number {
    return FREE_SLACK_CELLS * (this.grid?.step ?? 0);
  }

  /**
   * Los puntos del piso hasta la altura `topZ`, con su radio libre: queda corto en hasta una celda y media, nunca promete
   * más de lo que hay.
   */
  spots(topZ: number): readonly FloorSpot[] {
    let found = this.known.get(topZ);
    if (!found) this.known.set(topZ, found = this.findSpots(topZ));
    return found;
  }

  private findSpots(topZ: number): FloorSpot[] {
    const g = this.grid;
    if (!g) return [];
    const isClosed = (k: number) => this.floorZ[k] === Infinity || this.floorZ[k] > topZ;
    const open: FloorSpot[] = [];
    const edge: Pt[] = [];
    for (let k = 0; k < this.floorZ.length; k++) {
      const i = k % g.nx, j = Math.floor(k / g.nx);
      // De lo cerrado basta el borde: lo de más adentro siempre queda más lejos.
      if (!isClosed(k)) {
        if (!Number.isNaN(this.floorZ[k])) open.push({ at: columnAt(g, i, j), floorZ: this.floorZ[k], freeMm: Infinity });
      } else if ([i > 0 ? k - 1 : -1, i < g.nx - 1 ? k + 1 : -1, k - g.nx, k + g.nx].some((q) => q >= 0 && q < this.floorZ.length && !isClosed(q))) edge.push(columnAt(g, i, j));
    }
    for (const spot of open) {
      let best = Infinity;
      for (const p of edge) best = Math.min(best, (p[0] - spot.at[0]) ** 2 + (p[1] - spot.at[1]) ** 2);
      spot.freeMm = Math.max(0, Math.sqrt(best) - g.step);
    }
    return open;
  }
}
