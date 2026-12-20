/**
 * @file src/engine/measure/partsByEdges.ts
 * @description Reparte los triángulos de una malla sin bordes en partes cerradas, unidas por aristas y no por vértices.
 * Una arista de dos caras las une. En una arista compartida por dos partes (cuatro caras o más), cada cara va con la de
 * su mismo cuerpo: por orden en el archivo (cada parte suele venir seguida) o, si así quedan pegadas, por lámina (lo que
 * sigue unido al cortar por esas aristas; una lámina nunca es de dos partes) o por ángulo (`pairEdgeFan`). Si nada
 * decide, porque ahí mismo se superponen dos cuerpos, no hay cómo repartirla. Una parte que se toca o se cruza a sí
 * misma sigue siendo una parte.
 * El reparto por orden vale aunque cruce caras de dos cuerpos (A se queda con una cara de B y B con la de A): siempre
 * empareja una cara que recorre la arista en un sentido con una que la recorre en el otro, así que cada parte sigue
 * cerrada; y como son los mismos triángulos, la suma de volúmenes y las veces que el modelo cubre cada punto no
 * cambian. La unión tampoco, mientras ninguna de las partes armadas quede al revés. Límite conocido: con dos cuerpos que
 * comparten todo un contorno y sus láminas intercaladas en el archivo, una puede quedar así, en parte o entera, y salir
 * la suma o una unión errada sin aviso (19-dic-2026, dos láminas no planas; con un cuerpo después del otro sale bien).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { pairEdgeFan } from '../repair/edgeFanPairs';
import { buildEdgeTable, heFrom, type EdgeTable } from '../repair/meshTopology';
import { coincidentFaceMm } from '../repair/repairScale';

/** Parejas de semi-aristas opuestas cuyos triángulos van en la misma parte. */
type Pairs = Array<[number, number]>;

interface Mesh {
  P: ArrayLike<number>;
  T: ArrayLike<number>;
  edges: EdgeTable;
  /** Separación bajo la que dos caras son coincidentes alrededor de una arista. */
  tolMm: number;
}

const triOf = (h: number): number => (h / 3) | 0;
const apexOf = (T: ArrayLike<number>, h: number): number => T[h - (h % 3) + ((h % 3) + 2) % 3];
const facesOf = ({ edges }: Mesh, e: number): number[] => [edges.he0[e], edges.he1[e], ...(edges.extra.get(e) ?? [])];

/** Cada cara con la primera libre del sentido opuesto que cumpla `match`; `rest`, las que no hallaron pareja. */
function pairFaces(m: Mesh, e: number, match: (h: number, g: number) => boolean): { pairs: Pairs; rest: number[] } {
  const isFwd = (h: number): boolean => heFrom(m.T, h) === m.edges.lo[e];
  const faces = facesOf(m, e);
  const back = faces.filter((h) => !isFwd(h));
  const pairs: Pairs = [];
  const rest: number[] = [];
  for (const h of faces.filter(isFwd)) {
    const i = back.findIndex((g) => match(h, g));
    if (i < 0) rest.push(h);
    else pairs.push([h, back.splice(i, 1)[0]]);
  }
  return { pairs, rest: [...rest, ...back] };
}

/** Por orden en el archivo. */
const inOrder = (m: Mesh, e: number): Pairs => pairFaces(m, e, () => true).pairs;

/** Cada cara con una de su misma lámina; null si alguna lámina no entra y sale por la arista. */
function bySheet(m: Mesh, e: number, sheet: Int32Array): Pairs | null {
  const { pairs, rest } = pairFaces(m, e, (h, g) => sheet[triOf(h)] === sheet[triOf(g)]);
  return rest.length === 0 ? pairs : null;
}

/** Por ángulo, tras juntar las caras dobles (el mismo triángulo en los dos sentidos, sin volumen); null si no decide. */
function byAngle(m: Mesh, e: number): Pairs | null {
  const { P, T, edges, tolMm } = m;
  const { pairs, rest } = pairFaces(m, e, (h, g) => apexOf(T, h) === apexOf(T, g));
  if (rest.length === 0) return pairs;
  if (rest.length === 2) return [...pairs, [rest[0], rest[1]]];
  const fan = pairEdgeFan(P, edges.lo[e], edges.hi[e], rest, (h) => heFrom(T, h), (h) => apexOf(T, h), tolMm);
  return fan && [...pairs, ...fan];
}

/** Grupo de cada triángulo al unir las aristas de dos caras y, en las compartidas, las parejas de `pairsOf`. */
function joined({ T, edges }: Mesh, shared: number[], pairsOf: (e: number) => Pairs): Int32Array {
  const parent = new Int32Array(T.length / 3);
  for (let t = 0; t < parent.length; t++) parent[t] = t;
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  const join = (h: number, g: number): void => {
    parent[find(triOf(h))] = find(triOf(g));
  };
  for (let e = 0; e < edges.numEdges; e++) if (edges.count[e] === 2) join(edges.he0[e], edges.he1[e]);
  for (const e of shared) for (const [h, g] of pairsOf(e)) join(h, g);
  for (let t = 0; t < parent.length; t++) parent[t] = find(t);
  return parent;
}

/**
 * Parte de cada triángulo (0 a `count` − 1), o null si dos cuerpos superpuestos no se pueden separar. `T`: triángulos
 * en los que cada arista dirigida aparece tantas veces como su opuesta. `welded`: hay aristas de más de dos caras. Un
 * triángulo colapsado (dos vértices en el mismo punto) queda solo y sin volumen; Manifold lo ignora.
 */
export function partsByEdges(P: ArrayLike<number>, T: ArrayLike<number>): { count: number; partOfTri: Int32Array; welded: boolean } | null {
  const tris = T.length / 3;
  const collapsed = new Uint8Array(tris);
  for (let t = 0; t < tris; t++) {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
    if (a === b || b === c || a === c) collapsed[t] = 1;
  }
  const edges = buildEdgeTable(T, collapsed);
  const shared: number[] = [];
  for (let e = 0; e < edges.numEdges; e++) if (edges.count[e] > 2) shared.push(e);
  const m: Mesh = { P, T, edges, tolMm: shared.length > 0 ? coincidentFaceMm(P) : 0 };

  let group = joined(m, shared, (e) => inOrder(m, e));
  /** Menos partes que parejas de caras: en esa arista dos cuerpos (o uno que se toca a sí mismo) siguen juntos. */
  const isGlued = (e: number): boolean => new Set(facesOf(m, e).map((h) => group[triOf(h)])).size * 2 < edges.count[e];
  if (shared.some(isGlued)) {
    const sheet = joined(m, shared, () => []);
    const undecided: number[] = [];
    group = joined(m, shared, (e) => {
      const pairs = bySheet(m, e, sheet) ?? byAngle(m, e);
      if (!pairs) undecided.push(e);
      return pairs ?? inOrder(m, e);
    });
    if (undecided.some(isGlued)) return null;
  }

  const number = new Int32Array(tris).fill(-1);
  const partOfTri = new Int32Array(tris);
  let count = 0;
  for (let t = 0; t < tris; t++) {
    if (number[group[t]] < 0) number[group[t]] = count++;
    partOfTri[t] = number[group[t]];
  }
  return { count, partOfTri, welded: shared.length > 0 };
}
