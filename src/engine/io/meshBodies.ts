/**
 * @file src/engine/io/meshBodies.ts
 * @description Cuenta los cuerpos sueltos de una malla indexada. Un casco es un componente conexo por vértices
 * compartidos (unión-búsqueda en arreglos tipados); un cuerpo es un casco que no es cavidad de otro. Cavidad: un casco
 * cerrado, orientado hacia adentro (volumen con signo negativo) y contenido en un casco de volumen positivo (la misma
 * regla que usan Dividir y «Separar cuerpos», `../shellNesting.ts`). Un casco invertido suelto o abierto sigue contando:
 * no se esconden mallas rotas. Sirve para avisar al importar que un archivo trae varios cuerpos separados en una sola
 * pieza (se calcula en el Worker de importación) y para ofrecer «Separar cuerpos».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { enclosingShells, pointInsideShell, type ShellBox } from '../shellNesting';

/** Tope de triángulos para contar en el hilo principal sin trabar la interfaz (más: no se cuenta). */
export const MAX_BODY_COUNT_TRIANGLES = 3_000_000;

/**
 * Tope de trabajo de la clasificación de cavidades (cajas revisadas + triángulos recorridos por los rayos, ~0,2 s):
 * pasado el tope, las cavidades que faltan cuentan como cuerpos.
 */
export const MAX_CAVITY_WORK = 6_000_000;

type MeshLike = Pick<MeshData, 'positions' | 'indices'>;

interface Shells {
  count: number;
  /** Casco de cada triángulo. */
  shellOfTri: Int32Array;
}

/** Cascos (componentes conexos por vértices compartidos). Dos triángulos van juntos si comparten algún vértice. */
function meshShells(mesh: MeshLike, tris: number): Shells {
  const vertexCount = Math.floor(mesh.positions.length / 3);
  const parent = new Int32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) parent[i] = i;
  const find = (a: number): number => {
    let root = a;
    while (parent[root] !== root) root = parent[root];
    while (parent[a] !== root) {
      const next = parent[a];
      parent[a] = root;
      a = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  const idx = mesh.indices;
  for (let t = 0; t < tris * 3; t += 3) {
    union(idx[t], idx[t + 1]);
    union(idx[t + 1], idx[t + 2]);
  }
  const shellOfRoot = new Int32Array(vertexCount).fill(-1);
  const shellOfTri = new Int32Array(tris);
  let count = 0;
  for (let t = 0; t < tris; t++) {
    const root = find(idx[3 * t]);
    if (shellOfRoot[root] < 0) shellOfRoot[root] = count++;
    shellOfTri[t] = shellOfRoot[root];
  }
  return { count, shellOfTri };
}

/**
 * Número de cascos (componentes conexos) de la malla, cavidades incluidas; null si es demasiado grande. Es lo que
 * miden las pruebas de ahuecado (exterior + cavidad = 2 cascos).
 */
export function countMeshShells(mesh: MeshLike): number | null {
  const tris = Math.floor(mesh.indices.length / 3);
  if (tris === 0) return 0;
  if (tris > MAX_BODY_COUNT_TRIANGLES) return null;
  return meshShells(mesh, tris).count;
}

/** Mezcla de 32 bits de una arista dirigida (dos semillas para dos sumas independientes). */
function edgeHash(a: number, b: number, seed: number): number {
  let h = Math.imul(a ^ seed, 0x9e3779b1) ^ Math.imul(b + seed, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae3d);
  return h ^ (h >>> 13);
}

/**
 * Si los triángulos `T` cierran con orientación coherente: cada arista dirigida (a, b) tiene su opuesta (b, a). Se
 * comprueba en tiempo lineal con dos sumas de hashes de 32 bits, Σ h(a, b) − h(b, a), que dan 0 si cada arista tiene
 * su opuesta; un borde abierto deja un resto (que dos sumas se anulen por azar es del orden de 2⁻⁶⁴).
 */
function closedOriented(T: ArrayLike<number>): boolean {
  let s1 = 0, s2 = 0;
  for (let i = 0; i < T.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = T[i + k], b = T[i + ((k + 1) % 3)];
      s1 = (s1 + edgeHash(a, b, 0x1234567) - edgeHash(b, a, 0x1234567)) | 0;
      s2 = (s2 + edgeHash(a, b, 0x7654321) - edgeHash(b, a, 0x7654321)) | 0;
    }
  }
  return s1 === 0 && s2 === 0;
}

/**
 * Número de cuerpos sueltos de la malla (≥ 1 si tiene triángulos), o null si es demasiado grande para contarlo aquí.
 * Las cavidades cerradas contenidas en otro casco no cuentan (ver cabecera).
 */
export function countMeshBodies(mesh: MeshLike): number | null {
  const tris = Math.floor(mesh.indices.length / 3);
  if (tris === 0) return 0;
  if (tris > MAX_BODY_COUNT_TRIANGLES) return null;
  const { count, shellOfTri } = meshShells(mesh, tris);
  if (count === 1) return 1;

  // Volumen con signo de cada casco (respecto de su primer vértice, para no perder precisión lejos del origen).
  const P = mesh.positions, idx = mesh.indices;
  const volumes = new Float64Array(count);
  const ref = new Int32Array(count).fill(-1);
  for (let t = 0; t < tris; t++) {
    const s = shellOfTri[t];
    const a = 3 * idx[3 * t], b = 3 * idx[3 * t + 1], c = 3 * idx[3 * t + 2];
    if (ref[s] < 0) ref[s] = a;
    const r = ref[s];
    const ax = P[a] - P[r], ay = P[a + 1] - P[r + 1], az = P[a + 2] - P[r + 2];
    const bx = P[b] - P[r], by = P[b + 1] - P[r + 1], bz = P[b + 2] - P[r + 2];
    const cx = P[c] - P[r], cy = P[c + 1] - P[r + 1], cz = P[c + 2] - P[r + 2];
    volumes[s] += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  if (!volumes.some((v) => v < 0)) return count;

  // Triángulos agrupados por casco y caja de cada uno (solo hace falta si hay cascos invertidos).
  const start = new Int32Array(count + 1);
  for (let t = 0; t < tris; t++) start[shellOfTri[t] + 1]++;
  for (let s = 0; s < count; s++) start[s + 1] += start[s];
  const grouped = new Uint32Array(3 * tris);
  const fill = start.slice(0, count);
  const lo = new Float64Array(3 * count).fill(Infinity), hi = new Float64Array(3 * count).fill(-Infinity);
  for (let t = 0; t < tris; t++) {
    const s = shellOfTri[t];
    const at = 3 * fill[s]++;
    for (let k = 0; k < 3; k++) {
      const v = idx[3 * t + k];
      grouped[at + k] = v;
      for (let d = 0; d < 3; d++) {
        const x = P[3 * v + d];
        if (x < lo[3 * s + d]) lo[3 * s + d] = x;
        if (x > hi[3 * s + d]) hi[3 * s + d] = x;
      }
    }
  }
  const boxes: ShellBox[] = Array.from({ length: count }, (_, s) => ({ min: lo.subarray(3 * s, 3 * s + 3), max: hi.subarray(3 * s, 3 * s + 3) }));
  const trisOf = (s: number) => grouped.subarray(3 * start[s], 3 * start[s + 1]);
  // ¿Cierra? Solo los cascos invertidos, una vez cada uno: lineal en el total de triángulos.
  const closed = new Uint8Array(count);
  for (let s = 0; s < count; s++) if (volumes[s] < 0 && closedOriented(trisOf(s))) closed[s] = 1;
  // Tope de trabajo (cajas revisadas + triángulos recorridos por los rayos): con cientos de cascos chicos dentro de uno
  // grande no se traba; las cavidades que quedan sin revisar cuentan como cuerpos (la cuenta de antes, nunca menos).
  let work = 0;
  const host = enclosingShells({
    volumes,
    boxes,
    pointOf: (s) => P.subarray(ref[s], ref[s] + 3),
    contains: (s, p) => {
      work += start[s + 1] - start[s];
      return pointInsideShell(P, 3, trisOf(s), p);
    },
    canBeCavity: (s) => closed[s] === 1,
    shouldStop: (positives) => (work += positives) > MAX_CAVITY_WORK,
  });
  let bodies = 0;
  for (let s = 0; s < count; s++) if (host[s] === s) bodies++;
  return bodies;
}

const bodyCountCache = new WeakMap<object, number | null>();

/** `countMeshBodies` recordado por malla (las mallas son inmutables: cada edición crea otra). */
export function cachedMeshBodies(mesh: MeshLike): number | null {
  if (bodyCountCache.has(mesh)) return bodyCountCache.get(mesh) ?? null;
  const count = countMeshBodies(mesh);
  bodyCountCache.set(mesh, count);
  return count;
}
