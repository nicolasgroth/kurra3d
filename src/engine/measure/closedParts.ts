/**
 * @file src/engine/measure/closedParts.ts
 * @description Filtro lineal del volumen real (`realVolume.ts`): separa una malla en sus partes cerradas, sin Manifold,
 * y dice si alguna podría cruzarse con otra. Una malla sin bordes puede traer varias partes soldadas entre sí: al
 * importar un STL, dos partes que comparten una cara, una arista o un punto quedan con los mismos vértices, y cada
 * arista común tiene cuatro caras o más. Esa malla no es «cerrada» para las estadísticas (`isMeshClosed`), pero encierra
 * volumen: cada arista dirigida aparece tantas veces como su opuesta (`closedOriented`). Las partes se separan por
 * aristas (`partsByEdges.ts`); si dos se superponen de modo que no se pueden separar, o si comprobar una malla soldada
 * costaría más que `MAX_WELDED_WORK`, queda `unchecked`. Una malla con bordes o con caras incoherentes es `open`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { closedOriented } from '../io/meshBodies';
import { CLOSURE_WELD_MM, weldGrid } from '../repair/meshTopology';
import { partsByEdges } from './partsByEdges';

type MeshLike = Pick<MeshData, 'positions' | 'indices'>;

/** Volumen bajo el que una parte es ruido (como `MIN_BODY_MM3` de Dividir). */
const MIN_PART_MM3 = 1e-6;

/**
 * Tope de trabajo para comprobar una malla con aristas de más de dos caras (una cerrada solo tiene los topes de Dividir,
 * `SHELL_UNION_LIMITS`). Unidad: un triángulo de una pareja de partes cuyas cajas se cruzan, porque Manifold recorre las
 * dos partes enteras por cada pareja. Armar y repartir la malla cuesta como `WORK_PER_TRIANGLE` de esas unidades por
 * triángulo. Medido el 19-dic-2026: `censup`, de `pack_fidget_NG.3mf` (2,36 M de triángulos, 828 parejas que suman
 * 73,8 M), 55 s: 11 s de armar y repartir (4,7 µs por triángulo) y 42 s de parejas y unión (0,57 µs por unidad). Una
 * esfera cruzada por esferas chicas cuesta menos (3,4 y 0,22 µs). Con el caso caro, el tope son unos 10 s.
 */
const MAX_WELDED_WORK = 17_000_000;
const WORK_PER_TRIANGLE = 8;

/**
 * `open`: con bordes; `apart`: ninguna parte puede cruzarse con otra; `check`: hay partes cuyas cajas comparten volumen
 * (hace falta Manifold); `unchecked`: podrían cruzarse y no se comprueba (no se pueden separar o costaría demasiado).
 */
export type PartsVerdict = 'open' | 'apart' | 'check' | 'unchecked';

export interface ClosedParts {
  /** Suma con signo de la malla: la misma fórmula que `computeMeshStats`. */
  sumMm3: number;
  verdict: PartsVerdict;
  /** Solo con `check`: la malla con cada parte en sus propios vértices, como la necesita Manifold. */
  separated?: MeshLike;
}

/** Suma con signo de los tetraedros al origen, en valor absoluto. */
function signedSum(P: ArrayLike<number>, idx: ArrayLike<number>, tris: number): number {
  let total6 = 0;
  for (let t = 0; t < tris; t++) {
    const a = 3 * idx[3 * t], b = 3 * idx[3 * t + 1], c = 3 * idx[3 * t + 2];
    total6 += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2])
      + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return Math.abs(total6 / 6);
}

/**
 * Los triángulos por índice si así la malla no tiene bordes; si no, uniendo vértices en la misma posición (STL sin
 * índices compartidos). Null si tiene bordes o caras incoherentes.
 */
function closedTriangles({ positions, indices }: MeshLike): ArrayLike<number> | null {
  if (indices.length < 12 || indices.length % 3 !== 0) return null;
  if (closedOriented(indices)) return indices;
  const { canon, first } = weldGrid(positions, CLOSURE_WELD_MM);
  const welded = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) welded[i] = first[canon[indices[i]]];
  return closedOriented(welded) ? welded : null;
}

/**
 * Triángulos que suman los pares de partes cuyas cajas comparten volumen (barrido por X, más laxo que `boxesOverlap`:
 * nunca deja fuera un par). Deja de buscar apenas pasa de `stopAt`.
 */
function boxPairTriangles(parts: number[], lo: Float64Array, hi: Float64Array, size: Uint32Array, stopAt: number): number {
  let total = 0;
  parts.sort((p, q) => lo[3 * p] - lo[3 * q]);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    for (let j = i + 1; j < parts.length && lo[3 * parts[j]] < hi[3 * p]; j++) {
      const q = parts[j];
      if (lo[3 * q + 1] < hi[3 * p + 1] && lo[3 * p + 1] < hi[3 * q + 1] && lo[3 * q + 2] < hi[3 * p + 2] && lo[3 * p + 2] < hi[3 * q + 2]) {
        total += size[p] + size[q];
        if (total > stopAt) return total;
      }
    }
  }
  return total;
}

/**
 * `boxPairTriangles` de las partes de volumen positivo: volumen con signo (respecto de su primer vértice: precisión
 * lejos del origen) y caja de cada una. 0: ninguna puede cruzarse con otra.
 */
function crossingWork(P: ArrayLike<number>, T: ArrayLike<number>, partOfTri: Int32Array, count: number, stopAt: number): number {
  const size = new Uint32Array(count);
  const volumes = new Float64Array(count);
  const ref = new Int32Array(count).fill(-1);
  const lo = new Float64Array(3 * count).fill(Infinity), hi = new Float64Array(3 * count).fill(-Infinity);
  for (let t = 0; t < partOfTri.length; t++) {
    const s = partOfTri[t];
    size[s]++;
    const a = 3 * T[3 * t], b = 3 * T[3 * t + 1], c = 3 * T[3 * t + 2];
    if (ref[s] < 0) ref[s] = a;
    const r = ref[s];
    const ax = P[a] - P[r], ay = P[a + 1] - P[r + 1], az = P[a + 2] - P[r + 2];
    const bx = P[b] - P[r], by = P[b + 1] - P[r + 1], bz = P[b + 2] - P[r + 2];
    const cx = P[c] - P[r], cy = P[c + 1] - P[r + 1], cz = P[c + 2] - P[r + 2];
    volumes[s] += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    for (let k = 0; k < 3; k++) {
      const v = 3 * T[3 * t + k];
      for (let d = 0; d < 3; d++) {
        const x = P[v + d];
        if (x < lo[3 * s + d]) lo[3 * s + d] = x;
        if (x > hi[3 * s + d]) hi[3 * s + d] = x;
      }
    }
  }
  const parts: number[] = [];
  for (let s = 0; s < count; s++) if (volumes[s] > MIN_PART_MM3) parts.push(s);
  return boxPairTriangles(parts, lo, hi, size, stopAt);
}

/** La malla con un vértice por parte donde dos lo compartían (los demás conservan su número). */
function separateParts(P: Float32Array, T: ArrayLike<number>, partOfTri: Int32Array, count: number): MeshLike {
  const vertices = Math.floor(P.length / 3);
  const owner = new Int32Array(vertices).fill(-1);
  const copies = new Map<number, number>();
  const added: number[] = [];
  const indices = Uint32Array.from(T);
  for (let h = 0; h < indices.length; h++) {
    const v = indices[h], part = partOfTri[(h / 3) | 0];
    if (owner[v] < 0) owner[v] = part;
    if (owner[v] === part) continue;
    const key = v * count + part;
    let copy = copies.get(key);
    if (copy === undefined) {
      copies.set(key, (copy = vertices + copies.size));
      added.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]);
    }
    indices[h] = copy;
  }
  if (added.length === 0) return { positions: P, indices };
  const positions = new Float32Array(3 * vertices + added.length);
  positions.set(P.subarray(0, 3 * vertices));
  positions.set(added, 3 * vertices);
  return { positions, indices };
}

/** Partes cerradas de la malla y si podrían cruzarse (ver cabecera). Lineal en la malla; no toca Manifold. `maxWork`: solo pruebas. */
export function closedParts(mesh: MeshLike, maxWork = MAX_WELDED_WORK): ClosedParts {
  const tris = Math.floor(mesh.indices.length / 3);
  const sumMm3 = signedSum(mesh.positions, mesh.indices, tris);
  const T = closedTriangles(mesh);
  if (!T) return { sumMm3, verdict: 'open' };
  const parts = partsByEdges(mesh.positions, T);
  if (!parts) return { sumMm3, verdict: 'unchecked' };
  const { count, partOfTri, welded } = parts;
  // En una malla cerrada basta el primer par; en una soldada se suma hasta lo que queda del tope.
  const pairBudget = welded ? Math.max(0, maxWork - WORK_PER_TRIANGLE * tris) : Infinity;
  const work = count < 2 ? 0 : crossingWork(mesh.positions, T, partOfTri, count, welded ? pairBudget : 0);
  if (work === 0) return { sumMm3, verdict: 'apart' };
  if (work > pairBudget) return { sumMm3, verdict: 'unchecked' };
  return { sumMm3, verdict: 'check', separated: separateParts(mesh.positions, T, partOfTri, count) };
}
