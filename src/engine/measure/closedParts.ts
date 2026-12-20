/**
 * @file src/engine/measure/closedParts.ts
 * @description Filtro lineal del volumen real (`realVolume.ts`): separa una malla en sus partes cerradas, sin Manifold,
 * y dice si alguna podría cruzarse con otra. Una malla sin bordes puede traer varias partes soldadas entre sí: al
 * importar un STL, dos partes que comparten una cara, una arista o un punto quedan con los mismos vértices, y cada
 * arista común tiene cuatro caras o más. Esa malla no es «cerrada» para las estadísticas (`isMeshClosed`), pero encierra
 * volumen: cada arista dirigida aparece tantas veces como su opuesta (`closedOriented`). Aquí las partes son las caras
 * unidas por aristas, no por vértices; en una arista con más de dos caras cada cara va con la de su mismo cuerpo, por
 * orden en el archivo (cada parte suele venir seguida) o, si así quedan pegadas, por lámina (lo que sigue unido al cortar
 * por esas aristas) o por ángulo (`pairEdgeFan`). Si nada decide, porque ahí mismo se superponen dos cuerpos, la malla es
 * `glued`: no hay cómo repartirla. Una malla con bordes o con caras incoherentes es `open` y no se comprueba. Una parte
 * que se cruza a sí misma sigue siendo una parte: eso no se mide.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { closedOriented } from '../io/meshBodies';
import { pairEdgeFan } from '../repair/edgeFanPairs';
import { buildEdgeTable, CLOSURE_WELD_MM, heFrom, weldGrid } from '../repair/meshTopology';
import { coincidentFaceMm } from '../repair/repairScale';

type MeshLike = Pick<MeshData, 'positions' | 'indices'>;

/** Volumen bajo el que una parte es ruido (como `MIN_BODY_MM3` de Dividir). */
const MIN_PART_MM3 = 1e-6;

/**
 * `open`: con bordes; `apart`: ninguna parte puede cruzarse con otra; `check`: hay partes cuyas cajas comparten volumen
 * (hace falta Manifold); `glued`: partes superpuestas que no se pueden separar.
 */
export type PartsVerdict = 'open' | 'apart' | 'check' | 'glued';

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
 * Parte de cada triángulo (caras unidas por aristas, ver cabecera) y cuántas son; null si alguna quedó pegada a otra.
 * Un triángulo colapsado (dos vértices en el mismo punto) no une nada: queda solo y sin volumen, y Manifold lo ignora.
 */
function partsByEdges(P: ArrayLike<number>, T: ArrayLike<number>, tris: number): { count: number; partOfTri: Int32Array } | null {
  const collapsed = new Uint8Array(tris);
  for (let t = 0; t < tris; t++) {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
    if (a === b || b === c || a === c) collapsed[t] = 1;
  }
  const edges = buildEdgeTable(T, collapsed);
  const shared: number[] = [];
  for (let e = 0; e < edges.numEdges; e++) if (edges.count[e] > 2) shared.push(e);
  const facesOf = (e: number): number[] => [edges.he0[e], edges.he1[e], ...(edges.extra.get(e) ?? [])];
  const isFwd = (h: number, e: number): boolean => heFrom(T, h) === edges.lo[e];
  const inOrder = (e: number): Array<[number, number]> => {
    const back = facesOf(e).filter((h) => !isFwd(h, e));
    return facesOf(e).filter((h) => isFwd(h, e)).map((h, i) => [h, back[i]]);
  };
  const apex = (h: number): number => T[h - (h % 3) + ((h % 3) + 2) % 3];
  const tolMm = shared.length > 0 ? coincidentFaceMm(P) : 0;
  /** Primero las caras dobles (el mismo triángulo en los dos sentidos: una lámina sin volumen), una con otra. */
  const byAngle = (e: number): Array<[number, number]> | null => {
    const faces = facesOf(e);
    const pairs: Array<[number, number]> = [];
    for (const h of faces.filter((x) => isFwd(x, e))) {
      const g = faces.find((x) => !isFwd(x, e) && apex(x) === apex(h));
      if (g === undefined) continue;
      pairs.push([h, g]);
      faces.splice(faces.indexOf(h), 1);
      faces.splice(faces.indexOf(g), 1);
    }
    if (faces.length === 2) pairs.push([faces[0], faces[1]]);
    if (faces.length <= 2) return pairs;
    const fan = pairEdgeFan(P, edges.lo[e], edges.hi[e], faces, (h) => heFrom(T, h), apex, tolMm);
    return fan && [...pairs, ...fan];
  };

  const parent = new Int32Array(tris);
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  const partOfFace = (h: number): number => find((h / 3) | 0);
  const join = (h: number, g: number): void => void (parent[partOfFace(h)] = partOfFace(g));
  const joinAll = (pairsOf: (e: number) => Array<[number, number]>): void => {
    for (let t = 0; t < tris; t++) parent[t] = t;
    for (let e = 0; e < edges.numEdges; e++) if (edges.count[e] === 2) join(edges.he0[e], edges.he1[e]);
    for (const e of shared) for (const [h, g] of pairsOf(e)) join(h, g);
  };
  /** Menos partes que parejas de caras: en esa arista dos cuerpos (o uno que se toca a sí mismo) siguen juntos. */
  const isGlued = (e: number): boolean => new Set(facesOf(e).map(partOfFace)).size * 2 < edges.count[e];

  joinAll(inOrder);
  if (shared.some(isGlued)) {
    // Cortando por todas las aristas compartidas quedan láminas, y una lámina nunca es de dos partes. Si en la arista
    // cada lámina entra y sale, las caras van con las de su lámina; si no, decide el ángulo.
    joinAll(() => []);
    const sheet = Int32Array.from(parent, (_, t) => find(t));
    const bySheet = (e: number): Array<[number, number]> | null => {
      const back = facesOf(e).filter((h) => !isFwd(h, e));
      const pairs: Array<[number, number]> = [];
      for (const h of facesOf(e)) {
        if (!isFwd(h, e)) continue;
        const i = back.findIndex((g) => sheet[(g / 3) | 0] === sheet[(h / 3) | 0]);
        if (i < 0) return null;
        pairs.push([h, back.splice(i, 1)[0]]);
      }
      return pairs;
    };
    const tangled: number[] = [];
    joinAll((e) => {
      const pairs = bySheet(e) ?? byAngle(e);
      if (!pairs) tangled.push(e);
      return pairs ?? inOrder(e);
    });
    if (tangled.some(isGlued)) return null;
  }
  const partOfRoot = new Int32Array(tris).fill(-1);
  const partOfTri = new Int32Array(tris);
  let count = 0;
  for (let t = 0; t < tris; t++) {
    const root = find(t);
    if (partOfRoot[root] < 0) partOfRoot[root] = count++;
    partOfTri[t] = partOfRoot[root];
  }
  return { count, partOfTri };
}

/** Barrido por X: ¿algún par de cajas comparte volumen? (más laxo que `boxesOverlap`: nunca deja fuera un par). */
function anyBoxesShareVolume(parts: number[], lo: Float64Array, hi: Float64Array): boolean {
  parts.sort((p, q) => lo[3 * p] - lo[3 * q]);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    for (let j = i + 1; j < parts.length && lo[3 * parts[j]] < hi[3 * p]; j++) {
      const q = parts[j];
      if (lo[3 * q + 1] < hi[3 * p + 1] && lo[3 * p + 1] < hi[3 * q + 1] && lo[3 * q + 2] < hi[3 * p + 2] && lo[3 * p + 2] < hi[3 * q + 2]) {
        return true;
      }
    }
  }
  return false;
}

/** Volumen con signo (respecto de su primer vértice: precisión lejos del origen) y caja de cada parte. */
function mayCross(P: ArrayLike<number>, T: ArrayLike<number>, partOfTri: Int32Array, count: number): boolean {
  const volumes = new Float64Array(count);
  const ref = new Int32Array(count).fill(-1);
  const lo = new Float64Array(3 * count).fill(Infinity), hi = new Float64Array(3 * count).fill(-Infinity);
  for (let t = 0; t < partOfTri.length; t++) {
    const s = partOfTri[t];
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
  return anyBoxesShareVolume(parts, lo, hi);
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

/** Partes cerradas de la malla y si podrían cruzarse (ver cabecera). Lineal en la malla; no toca Manifold. */
export function closedParts(mesh: MeshLike): ClosedParts {
  const tris = Math.floor(mesh.indices.length / 3);
  const sumMm3 = signedSum(mesh.positions, mesh.indices, tris);
  const T = closedTriangles(mesh);
  if (!T) return { sumMm3, verdict: 'open' };
  const parts = partsByEdges(mesh.positions, T, tris);
  if (!parts) return { sumMm3, verdict: 'glued' };
  const { count, partOfTri } = parts;
  if (count < 2 || !mayCross(mesh.positions, T, partOfTri, count)) return { sumMm3, verdict: 'apart' };
  return { sumMm3, verdict: 'check', separated: separateParts(mesh.positions, T, partOfTri, count) };
}
