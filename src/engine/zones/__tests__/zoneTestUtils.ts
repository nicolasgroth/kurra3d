/**
 * @file src/engine/zones/__tests__/zoneTestUtils.ts
 * @description Ayudas de las pruebas de «Dividir por zonas»: huella de las etiquetas (para el determinismo y deshacer),
 * triángulos de cada zona, vértices de la frontera entre dos zonas con su rango en ejes del usuario, zona del
 * triángulo más cercano a un punto y conexidad de una zona.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData, Vec3 } from '../../../types/kura';
import type { ZonesResult } from '../zoneTypes';
import { toInternal, toUser } from './zoneFixtures';

/** Huella FNV-1a del id de zona de cada triángulo. */
export function labelsHash(result: ZonesResult): string {
  let h = 0x811c9dc5;
  for (const label of result.labels) {
    const id = result.zones[label].id;
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x2c;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

/**
 * Huella FNV-1a de la partición de los triángulos `tris` (en ese orden) sin mirar los ids: cada triángulo vale el
 * orden en que apareció su zona. Dos resultados con las mismas zonas sobre esos triángulos dan la misma huella.
 */
export function partitionHash(labels: Int32Array, tris: Iterable<number>): string {
  const seen = new Map<number, number>();
  let h = 0x811c9dc5;
  for (const t of tris) {
    let k = seen.get(labels[t]);
    if (k === undefined) seen.set(labels[t], (k = seen.size));
    h ^= k + 1;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${seen.size}:${h.toString(16)}`;
}

export function zoneIndex(result: ZonesResult, id: string): number {
  const i = result.zones.findIndex((z) => z.id === id);
  if (i < 0) throw new Error(`no existe la zona ${id}`);
  return i;
}

/** Id de la zona del triángulo cuyo centro está más cerca del punto `user` (ejes del usuario). */
export function zoneAt(mesh: MeshData, result: ZonesResult, user: Vec3): string {
  const p = toInternal(user);
  const { positions: P, indices: I } = mesh;
  let best = -1;
  let bestD = Infinity;
  for (let t = 0; t < I.length / 3; t++) {
    let d = 0;
    for (let k = 0; k < 3; k++) {
      const c = (P[3 * I[3 * t] + k] + P[3 * I[3 * t + 1] + k] + P[3 * I[3 * t + 2] + k]) / 3;
      d += (c - p[k]) ** 2;
    }
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return result.zones[result.labels[best]].id;
}

/** Vértices compartidos por triángulos de las dos zonas y su caja en ejes del usuario. */
export function boundaryBox(mesh: MeshData, result: ZonesResult, a: string, b: string): { count: number; min: Vec3; max: Vec3 } {
  const la = zoneIndex(result, a);
  const lb = zoneIndex(result, b);
  const inA = new Set<number>();
  const inB = new Set<number>();
  const { positions: P, indices: I } = mesh;
  for (let t = 0; t < result.labels.length; t++) {
    const set = result.labels[t] === la ? inA : result.labels[t] === lb ? inB : null;
    if (set) for (let k = 0; k < 3; k++) set.add(I[3 * t + k]);
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let count = 0;
  for (const v of inA) {
    if (!inB.has(v)) continue;
    count++;
    const u = toUser([P[3 * v], P[3 * v + 1], P[3 * v + 2]]);
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], u[k]);
      max[k] = Math.max(max[k], u[k]);
    }
  }
  return { count, min, max };
}

/** Cantidad de componentes conexas (por aristas compartidas) de la zona `label`. */
export function zoneComponents(mesh: MeshData, labels: Int32Array, label: number): number {
  const I = mesh.indices;
  const V = mesh.positions.length / 3;
  // Unión y búsqueda sobre los triángulos; la arista (a, b) con a < b se guarda como a · V + b (entero exacto).
  const parent = new Int32Array(labels.length);
  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  const edgeOwner = new Map<number, number>();
  let components = 0;
  for (let t = 0; t < labels.length; t++) {
    if (labels[t] !== label) continue;
    parent[t] = t;
    components++;
    for (let e = 0; e < 3; e++) {
      const a = I[3 * t + e], b = I[3 * t + ((e + 1) % 3)];
      const key = a < b ? a * V + b : b * V + a;
      const owner = edgeOwner.get(key);
      if (owner === undefined) {
        edgeOwner.set(key, t);
        continue;
      }
      const ra = find(t), rb = find(owner);
      if (ra !== rb) {
        parent[ra] = rb;
        components--;
      }
    }
  }
  return components;
}
